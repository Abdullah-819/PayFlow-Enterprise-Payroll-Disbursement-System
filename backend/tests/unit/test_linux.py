import sys

import pytest

from src.linux import ipc, procfs

STAT1 = "cpu  100 0 50 800 50 0 0 0\ncpu0 60 0 20 400 20 0 0 0\ncpu1 40 0 30 400 30 0 0 0\nintr 1\n"
STAT2 = "cpu  200 0 100 850 50 0 0 0\ncpu0 110 0 60 420 20 0 0 0\ncpu1 90 0 40 430 30 0 0 0\n"


def test_cpu_percent_from_two_samples():
    a, b = procfs.parse_cpu_times(STAT1), procfs.parse_cpu_times(STAT2)
    assert a["cpu"] == (150, 1000)  # busy = everything except idle + iowait
    pct = procfs.cpu_percent(a, b)
    assert pct["cpu"] == 75.0 and set(pct) == {"cpu", "cpu0", "cpu1"}
    assert procfs.cpu_percent(a, a)["cpu"] == 0.0  # no time elapsed


def test_meminfo_loadavg_status_uptime():
    m = procfs.parse_meminfo("MemTotal: 1000 kB\nMemAvailable: 250 kB\nSwapTotal: 10 kB\nSwapFree: 4 kB\n")
    assert m["total"] == 1024000 and m["percent"] == 75.0 and m["swap_total"] == 10240
    assert procfs.parse_loadavg("0.5 0.4 0.3 2/345 9999\n") == {"load1": .5, "load5": .4, "load15": .3, "running": 2, "tasks": 345, "last_pid": 9999}
    st = procfs.parse_status("Name:\tpython\nState:\tS (sleeping)\nPid:\t42\nPPid:\t1\nThreads:\t7\nVmRSS:\t2048 kB\n"
                             "voluntary_ctxt_switches:\t10\nnonvoluntary_ctxt_switches:\t3\n")
    assert (st["pid"], st["ppid"], st["threads"], st["rss"], st["state"], st["voluntary_ctxt"], st["involuntary_ctxt"]) == (42, 1, 7, 2048 * 1024, "S", 10, 3)
    assert procfs.parse_uptime("1234.56 99.0") == 1234.56


def test_snapshot_degrades_gracefully():
    snap = procfs.snapshot()
    assert snap["pid"] and snap["cpus"]
    assert snap["available"] is procfs.is_linux() or "note" in snap


@pytest.mark.skipif(sys.platform != "linux", reason="reads the real /proc")
def test_live_proc_on_linux():
    s = procfs.snapshot()
    assert s["available"] and 0 <= s["cpu"] <= 100 and s["memory"]["total"] > 0 and s["process"]["threads"] >= 1
    assert any(t["tid"] == s["pid"] for t in procfs.threads_of_self())


def test_process_race_with_semaphore_is_exact():
    r = ipc.process_race(procs=3, per=150, use_lock=True)
    assert r["correct"] and r["lost_updates"] == 0
    assert len(set(r["pids"])) == 3 and r["parent_pid"] not in r["pids"]  # really separate processes


def test_process_race_without_lock_loses_updates():
    r = ipc.process_race(procs=4, per=300, use_lock=False)
    assert r["lost_updates"] > 0 and r["actual"] < r["expected"]


def test_disburse_with_worker_processes():
    pays = [(i, 1000 + i) for i in range(1, 21)]
    r = ipc.disburse(pays, balance=1_000_000, workers=3)
    assert r["balance_exact"] and r["paid"] == 20 and r["failed"] == 0 and r["end_balance"] == 1_000_000 - sum(n for _, n in pays)
    assert len({w["pid"] for w in r["workers"]}) == 3 and sum(w["paid"] for w in r["workers"]) == 20


def test_disburse_runs_out_of_funds():
    r = ipc.disburse([(i, 400) for i in range(10)], balance=1000, workers=2)
    assert r["paid"] == 2 and r["failed"] == 8 and r["end_balance"] == 200
