"""CPU scheduling algorithms.

Each algorithm only decides *who runs when* and returns a list of Segments.
`simulate()` then turns those segments into per-job and overall metrics, so every
algorithm is measured in exactly the same way.

Tie-breaking is deterministic: earlier arrival first, then the order the jobs were given.
"""
from collections.abc import Callable

from src.scheduler.models import IDLE, Job, JobMetrics, ScheduleResult, Segment

# key -> (display name, preemptive, description)
ALGORITHMS: dict[str, tuple[str, bool, str]] = {}


def _register(key: str, name: str, preemptive: bool, description: str):
    ALGORITHMS[key] = (name, preemptive, description)


_register("FCFS", "First Come First Served", False, "Runs jobs in the order they arrive.")
_register("SJF", "Shortest Job First", False, "Picks the ready job with the smallest burst time. Not preemptive.")
_register("PRIORITY", "Priority (non-preemptive)", False, "Picks the ready job with the highest priority (lowest number).")


def _order_index(jobs: list[Job]) -> dict[str, int]:
    return {j.id: i for i, j in enumerate(jobs)}


def _non_preemptive(jobs: list[Job], key: Callable[[Job], int]) -> list[Segment]:
    """Whenever the CPU is free, run the ready job with the smallest `key` to completion."""
    order = _order_index(jobs)
    pending = list(jobs)
    timeline: list[Segment] = []
    t = 0
    while pending:
        ready = [j for j in pending if j.arrival <= t]
        if not ready:  # CPU idles until the next job shows up
            nxt = min(j.arrival for j in pending)
            timeline.append(Segment(IDLE, t, nxt))
            t = nxt
            continue
        job = min(ready, key=lambda j: (key(j), j.arrival, order[j.id]))
        timeline.append(Segment(job.id, t, t + job.burst))
        t += job.burst
        pending.remove(job)
    return timeline


def fcfs(jobs: list[Job]) -> list[Segment]:
    return _non_preemptive(jobs, key=lambda j: j.arrival)


def sjf(jobs: list[Job]) -> list[Segment]:
    return _non_preemptive(jobs, key=lambda j: j.burst)


def priority(jobs: list[Job]) -> list[Segment]:
    return _non_preemptive(jobs, key=lambda j: j.priority)


# ---------------------------------------------------------------- metrics

def _merge(timeline: list[Segment]) -> list[Segment]:
    """Join back-to-back slices of the same job so the Gantt chart stays readable."""
    merged: list[Segment] = []
    for seg in timeline:
        if merged and merged[-1].job_id == seg.job_id and merged[-1].end == seg.start:
            merged[-1].end = seg.end
        else:
            merged.append(Segment(seg.job_id, seg.start, seg.end))
    return merged


def _round(x: float) -> float:
    return round(x, 2)


def build_result(algorithm: str, jobs: list[Job], timeline: list[Segment], quantum: int | None = None) -> ScheduleResult:
    timeline = _merge(timeline)
    first: dict[str, int] = {}
    done: dict[str, int] = {}
    for seg in timeline:
        if seg.job_id == IDLE:
            continue
        first.setdefault(seg.job_id, seg.start)
        done[seg.job_id] = seg.end

    metrics: list[JobMetrics] = []
    for j in jobs:
        turnaround = done[j.id] - j.arrival
        metrics.append(JobMetrics(
            job_id=j.id, name=j.name, arrival=j.arrival, burst=j.burst, priority=j.priority,
            first_start=first[j.id], completion=done[j.id],
            waiting=turnaround - j.burst, turnaround=turnaround, response=first[j.id] - j.arrival,
        ))

    n = len(jobs)
    total = timeline[-1].end if timeline else 0
    busy = sum(s.end - s.start for s in timeline if s.job_id != IDLE)
    running = [s.job_id for s in timeline if s.job_id != IDLE]
    switches = sum(1 for a, b in zip(running, running[1:]) if a != b)
    return ScheduleResult(
        algorithm=algorithm, quantum=quantum, timeline=timeline, jobs=metrics,
        avg_waiting=_round(sum(m.waiting for m in metrics) / n),
        avg_turnaround=_round(sum(m.turnaround for m in metrics) / n),
        avg_response=_round(sum(m.response for m in metrics) / n),
        total_time=total,
        cpu_utilization=_round(busy / total * 100) if total else 0.0,
        throughput=_round(n / total) if total else 0.0,
        context_switches=switches,
    )


_RUNNERS: dict[str, Callable[..., list[Segment]]] = {"FCFS": fcfs, "SJF": sjf, "PRIORITY": priority}


def simulate(algorithm: str, jobs: list[Job], quantum: int = 2) -> ScheduleResult:
    """Run `algorithm` over `jobs` and return the timeline plus all metrics."""
    algorithm = algorithm.upper()
    if algorithm not in _RUNNERS:
        raise ValueError(f"unknown algorithm '{algorithm}'. Choose from: {', '.join(_RUNNERS)}")
    if not jobs:
        raise ValueError("at least one job is required")
    if len({j.id for j in jobs}) != len(jobs):
        raise ValueError("job ids must be unique")
    if algorithm == "RR" and quantum < 1:
        raise ValueError("quantum must be >= 1")
    timeline = _RUNNERS[algorithm](jobs, quantum) if algorithm == "RR" else _RUNNERS[algorithm](jobs)
    return build_result(algorithm, jobs, timeline, quantum if algorithm == "RR" else None)
