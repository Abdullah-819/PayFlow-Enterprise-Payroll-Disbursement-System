import pytest

from src.scheduler.algorithms import simulate
from src.scheduler.models import IDLE, Job

# The same sample jobs the frontend OS Lab uses.
SAMPLE = [
    Job("P1", arrival=0, burst=6, priority=3, name="Engineering batch"),
    Job("P2", arrival=1, burst=3, priority=1, name="Finance batch"),
    Job("P3", arrival=2, burst=8, priority=4, name="HR batch"),
    Job("P4", arrival=3, burst=2, priority=0, name="Executive salaries"),
    Job("P5", arrival=4, burst=4, priority=2, name="Bonus payments"),
]


def slices(result):
    return [(s.job_id, s.start, s.end) for s in result.timeline]


def waits(result):
    return [m.waiting for m in result.jobs]


def test_fcfs_sample():
    r = simulate("FCFS", SAMPLE)
    assert slices(r) == [("P1", 0, 6), ("P2", 6, 9), ("P3", 9, 17), ("P4", 17, 19), ("P5", 19, 23)]
    assert waits(r) == [0, 5, 7, 14, 15]
    assert r.avg_waiting == 8.2 and r.avg_turnaround == 12.8 and r.total_time == 23


def test_sjf_sample():
    r = simulate("SJF", SAMPLE)
    assert slices(r) == [("P1", 0, 6), ("P4", 6, 8), ("P2", 8, 11), ("P5", 11, 15), ("P3", 15, 23)]
    assert waits(r) == [0, 7, 13, 3, 7]


def test_priority_sample_lower_number_wins():
    r = simulate("PRIORITY", SAMPLE)
    # after P1, P4 (priority 0) beats P2 (1), P5 (2) and P3 (4)
    assert [s[0] for s in slices(r)] == ["P1", "P4", "P2", "P5", "P3"]


def test_idle_gap_when_first_job_arrives_late():
    r = simulate("FCFS", [Job("A", arrival=5, burst=3)])
    assert slices(r) == [(IDLE, 0, 5), ("A", 5, 8)]
    assert r.cpu_utilization == 37.5
    assert r.jobs[0].waiting == 0 and r.jobs[0].response == 0


def test_ties_broken_by_arrival_then_input_order():
    jobs = [Job("B", 0, 4), Job("A", 0, 4), Job("C", 1, 4)]
    r = simulate("SJF", jobs)
    assert [s[0] for s in slices(r)] == ["B", "A", "C"]


def test_metrics_relationships():
    r = simulate("FCFS", SAMPLE)
    for m in r.jobs:
        assert m.turnaround == m.completion - m.arrival
        assert m.waiting == m.turnaround - m.burst
        assert m.response == m.first_start - m.arrival


def test_context_switches_and_throughput():
    r = simulate("FCFS", SAMPLE)
    assert r.context_switches == 4
    assert r.throughput == round(5 / 23, 2)


@pytest.mark.parametrize("bad", [
    dict(id="", arrival=0, burst=1),
    dict(id="X", arrival=-1, burst=1),
    dict(id="X", arrival=0, burst=0),
])
def test_job_validation(bad):
    with pytest.raises(ValueError):
        Job(**bad)


def test_simulate_validation():
    with pytest.raises(ValueError, match="unknown algorithm"):
        simulate("NOPE", SAMPLE)
    with pytest.raises(ValueError, match="at least one"):
        simulate("FCFS", [])
    with pytest.raises(ValueError, match="unique"):
        simulate("FCFS", [Job("A", 0, 1), Job("A", 1, 1)])
