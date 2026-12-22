"""Live kernel data read from /proc and the Linux scheduler API.

The parsers take plain text so they can be tested anywhere; `snapshot()` reads the real files and reports
`available: false` on systems without /proc (e.g. Windows) instead of failing.
"""
import os
import platform
import threading
import time
from pathlib import Path

PROC = Path("/proc")
POLICIES = {0: "SCHED_OTHER (CFS/EEVDF)", 1: "SCHED_FIFO", 2: "SCHED_RR", 3: "SCHED_BATCH", 5: "SCHED_IDLE", 6: "SCHED_DEADLINE"}
THREAD_STATES = {"R": "running", "S": "sleeping", "D": "disk wait", "T": "stopped", "t": "traced", "Z": "zombie", "I": "idle"}


def is_linux() -> bool:
    return platform.system() == "Linux" and PROC.exists()


# ------------------------------------------------------------------ pure parsers
def parse_cpu_times(text: str) -> dict[str, tuple[int, int]]:
    """/proc/stat -> {'cpu': (busy, total), 'cpu0': (busy, total), ...} in clock ticks."""
    out = {}
    for line in text.splitlines():
        if not line.startswith("cpu"):
            continue
        parts = line.split()
        v = [int(x) for x in parts[1:9]] + [0] * 8
        user, nice, system, idle, iowait, irq, softirq, steal = v[:8]
        idle_all = idle + iowait
        total = user + nice + system + idle + iowait + irq + softirq + steal
        out[parts[0]] = (total - idle_all, total)
    return out


def cpu_percent(prev: dict, cur: dict) -> dict[str, float]:
    res = {}
    for k, (busy, total) in cur.items():
        pb, pt = prev.get(k, (0, 0))
        dt = total - pt
        res[k] = round(100 * (busy - pb) / dt, 1) if dt > 0 else 0.0
    return res


def parse_meminfo(text: str) -> dict:
    m = {}
    for line in text.splitlines():
        k, _, rest = line.partition(":")
        try:
            m[k] = int(rest.split()[0]) * 1024  # kB -> bytes
        except (ValueError, IndexError):
            continue
    total, avail = m.get("MemTotal", 0), m.get("MemAvailable", m.get("MemFree", 0))
    return {"total": total, "available": avail, "used": total - avail,
            "percent": round(100 * (total - avail) / total, 1) if total else 0.0,
            "swap_total": m.get("SwapTotal", 0), "swap_free": m.get("SwapFree", 0)}


def parse_loadavg(text: str) -> dict:
    p = text.split()
    running, _, total = p[3].partition("/")
    return {"load1": float(p[0]), "load5": float(p[1]), "load15": float(p[2]),
            "running": int(running), "tasks": int(total), "last_pid": int(p[4])}


def parse_status(text: str) -> dict:
    """/proc/<pid>/status -> the fields worth showing."""
    d = {}
    for line in text.splitlines():
        k, _, v = line.partition(":")
        d[k] = v.strip()
    def num(key):
        try:
            return int(d.get(key, "0").split()[0])
        except (ValueError, IndexError):
            return 0
    return {"name": d.get("Name", ""), "state": d.get("State", "").split(" ")[0] or "?", "pid": num("Pid"),
            "ppid": num("PPid"), "threads": num("Threads"), "rss": num("VmRSS") * 1024,
            "voluntary_ctxt": num("voluntary_ctxt_switches"), "involuntary_ctxt": num("nonvoluntary_ctxt_switches")}


def parse_uptime(text: str) -> float:
    return float(text.split()[0])


# ------------------------------------------------------------------ live readers
def _read(path: str) -> str:
    return (PROC / path).read_text()


_last = {"t": 0.0, "cpu": {}, "pct": {}}
_lock = threading.Lock()


def cpu_usage() -> dict[str, float]:
    """Utilisation since the previous call (the first call samples over 100 ms)."""
    with _lock:
        cur = parse_cpu_times(_read("stat"))
        if not _last["cpu"]:
            time.sleep(0.1)
            prev, cur = cur, parse_cpu_times(_read("stat"))
        else:
            prev = _last["cpu"]
        if time.time() - _last["t"] > 0.3 or not _last["pct"]:  # avoid noisy back-to-back readings
            _last["pct"] = cpu_percent(prev, cur)
            _last.update(t=time.time(), cpu=cur)
        return _last["pct"]


def threads_of_self() -> list[dict]:
    """Every kernel thread of this server process: tid, name, state (from /proc/self/task)."""
    out = []
    for t in sorted((PROC / "self" / "task").iterdir(), key=lambda p: int(p.name)):
        try:
            st = parse_status((t / "status").read_text())
            out.append({"tid": int(t.name), "name": st["name"], "state": THREAD_STATES.get(st["state"], st["state"]),
                        "voluntary_ctxt": st["voluntary_ctxt"], "involuntary_ctxt": st["involuntary_ctxt"]})
        except OSError:
            continue  # thread exited while we were looking
    return out


def scheduling_info() -> dict:
    info = {}
    try:
        pol = os.sched_getscheduler(0)
        info["policy"] = POLICIES.get(pol, str(pol))
        info["priority"] = os.sched_getparam(0).sched_priority
        info["affinity"] = sorted(os.sched_getaffinity(0))
        info["nice"] = os.getpriority(os.PRIO_PROCESS, 0)
    except (AttributeError, OSError):
        pass
    return info


def snapshot() -> dict:
    base = {"platform": platform.system(), "kernel": platform.release(), "machine": platform.machine(),
            "cpus": os.cpu_count(), "pid": os.getpid(), "python_threads": threading.active_count()}
    if not is_linux():
        return {**base, "available": False, "note": "Not running on Linux, so /proc is unavailable."}
    try:
        pct = cpu_usage()
        me = parse_status(_read("self/status"))
        up = parse_uptime(_read("uptime"))
        return {**base, "available": True, "uptime_s": round(up), "cpu": pct.get("cpu", 0.0),
                "cores": [v for k, v in sorted(pct.items(), key=lambda kv: int(kv[0][3:]) if kv[0][3:].isdigit() else -1) if k != "cpu"],
                "memory": parse_meminfo(_read("meminfo")), "load": parse_loadavg(_read("loadavg")),
                "process": me, "sched": scheduling_info()}
    except (OSError, ValueError, IndexError) as e:  # a hardened /proc (containers) must not break the page
        return {**base, "available": False, "note": f"/proc could not be read: {e}"}
