"""Real operating-system processes and inter-process communication.

Everything here uses the OS primitives behind Python's multiprocessing:
  * fork/spawn   - each worker is a separate process with its own PID and address space
  * shared memory - the company balance lives in a shared-memory segment (POSIX shm on Linux)
  * semaphore     - a counting semaphore initialised to 1 is the mutex around that balance
  * pipe / queue  - the calculation process sends jobs to the disbursement workers
On Linux each worker also sets its own nice value and CPU affinity, and reports what the kernel accepted.
"""
import multiprocessing as mp
import os
import struct
import time
from multiprocessing import shared_memory

FMT = "q"  # signed 64-bit balance


def _ctx():
    # fork is cheap on Linux; other systems only offer spawn. Both are real processes.
    return mp.get_context("fork" if "fork" in mp.get_all_start_methods() else "spawn")


def _tune(worker: int, cpus: int) -> dict:
    """Linux-only knobs; each is optional and failure is reported rather than raised."""
    res = {"nice": None, "cpu": None}
    try:
        res["nice"] = os.nice(worker)  # later workers are slightly lower priority
    except (AttributeError, OSError):
        pass
    try:
        cpu = worker % cpus
        os.sched_setaffinity(0, {cpu})  # pin to one core
        res["cpu"] = cpu
    except (AttributeError, OSError):
        pass
    return res


# ------------------------------------------------------------------ race demo across processes
def _bump(name, sem, n, use_lock, ret):
    shm = shared_memory.SharedMemory(name=name)
    for _ in range(n):
        if use_lock:
            with sem:
                v = struct.unpack_from(FMT, shm.buf)[0]
                struct.pack_into(FMT, shm.buf, 0, v + 1)
        else:
            v = struct.unpack_from(FMT, shm.buf)[0]
            time.sleep(0.00005)  # let another process run between the read and the write
            struct.pack_into(FMT, shm.buf, 0, v + 1)
    ret.put(os.getpid())
    shm.close()


def process_race(procs: int = 4, per: int = 300, use_lock: bool = True) -> dict:
    ctx = _ctx()
    shm = shared_memory.SharedMemory(create=True, size=8)
    struct.pack_into(FMT, shm.buf, 0, 0)
    sem, ret = ctx.Semaphore(1), ctx.Queue()
    ps = [ctx.Process(target=_bump, args=(shm.name, sem, per, use_lock, ret)) for _ in range(procs)]
    t0 = time.perf_counter()
    try:
        for p in ps:
            p.start()
        pids = [ret.get(timeout=60) for _ in ps]
        for p in ps:
            p.join()
        actual = struct.unpack_from(FMT, shm.buf)[0]
    finally:
        shm.close()
        shm.unlink()
    expected = procs * per
    return {"use_lock": use_lock, "processes": procs, "pids": sorted(pids), "parent_pid": os.getpid(),
            "expected": expected, "actual": actual, "lost_updates": expected - actual,
            "correct": actual == expected, "ms": round((time.perf_counter() - t0) * 1000),
            "start_method": ctx.get_start_method()}


# ------------------------------------------------------------------ payroll disbursement with worker processes
def _worker(w, name, sem, jobs, results, cpus):
    tune = _tune(w, cpus)
    shm = shared_memory.SharedMemory(name=name)
    done = 0
    while True:
        job = jobs.get()
        if job is None:
            break
        emp, net = job
        time.sleep(0.01)  # the bank call
        with sem:  # critical section on the shared balance
            bal = struct.unpack_from(FMT, shm.buf)[0]
            if bal >= net:
                struct.pack_into(FMT, shm.buf, 0, bal - net)
                results.put((emp, "Paid", net, w, os.getpid()))
                done += 1
            else:
                results.put((emp, "Failed", net, w, os.getpid()))
    results.put(("done", w, os.getpid(), done, tune))
    shm.close()


def disburse(payments: list[tuple[int, int]], balance: int, workers: int = 3) -> dict:
    """Pay (employee_id, net) pairs using separate worker processes that share one balance."""
    ctx = _ctx()
    shm = shared_memory.SharedMemory(create=True, size=8)
    struct.pack_into(FMT, shm.buf, 0, balance)
    sem, jobs, results = ctx.Semaphore(1), ctx.Queue(), ctx.Queue()
    cpus = os.cpu_count() or 1
    ps = [ctx.Process(target=_worker, args=(w, shm.name, sem, jobs, results, cpus)) for w in range(workers)]
    t0 = time.perf_counter()
    try:
        for p in ps:
            p.start()
        for pay in payments:       # the "calculation" side feeds the queue (a pipe between processes)
            jobs.put(pay)
        for _ in ps:
            jobs.put(None)
        paid = failed = paid_sum = 0
        per_worker, tunes, finished = {}, {}, 0
        while finished < workers:
            r = results.get(timeout=120)
            if r[0] == "done":
                finished += 1
                tunes[r[1]] = {"pid": r[2], "paid": r[3], **r[4]}
                continue
            emp, status, net, w, pid = r
            per_worker[w] = per_worker.get(w, 0) + 1
            if status == "Paid":
                paid, paid_sum = paid + 1, paid_sum + net
            else:
                failed += 1
        for p in ps:
            p.join()
        final = struct.unpack_from(FMT, shm.buf)[0]
    finally:
        shm.close()
        shm.unlink()
    total = sum(n for _, n in payments)
    return {"parent_pid": os.getpid(), "workers": [tunes[w] for w in sorted(tunes)], "start_balance": balance, "end_balance": final,
            "paid": paid, "failed": failed, "total": total, "paid_amount": paid_sum, "balance_exact": final == balance - paid_sum,
            "ms": round((time.perf_counter() - t0) * 1000), "start_method": ctx.get_start_method()}
