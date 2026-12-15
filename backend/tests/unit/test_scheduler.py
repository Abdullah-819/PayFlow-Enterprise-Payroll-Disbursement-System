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


# ---------------------------------------------------------------- preemptive + Round Robin

def test_round_robin_sample_quantum_2():
    r = simulate("RR", SAMPLE, quantum=2)
    assert slices(r) == [
        ("P1", 0, 2), ("P2", 2, 4), ("P3", 4, 6), ("P1", 6, 8), ("P4", 8, 10), ("P5", 10, 12),
        ("P2", 12, 13), ("P3", 13, 15), ("P1", 15, 17), ("P5", 17, 19), ("P3", 19, 23),
    ]
    assert waits(r) == [11, 9, 13, 5, 11]
    assert r.quantum == 2


def test_round_robin_quantum_larger_than_bursts_is_fcfs():
    assert slices(simulate("RR", SAMPLE, quantum=100)) == slices(simulate("FCFS", SAMPLE))


def test_round_robin_new_arrival_queues_before_preempted_job():
    # A is preempted at t=2 exactly when B arrives; B must run next, then A.
    r = simulate("RR", [Job("A", 0, 4), Job("B", 2, 2)], quantum=2)
    assert [s[0] for s in slices(r)] == ["A", "B", "A"]


def test_round_robin_rejects_bad_quantum():
    with pytest.raises(ValueError, match="quantum"):
        simulate("RR", SAMPLE, quantum=0)


def test_srtf_textbook_example():
    jobs = [Job("P1", 0, 8), Job("P2", 1, 4), Job("P3", 2, 9), Job("P4", 3, 5)]
    r = simulate("SRTF", jobs)
    assert slices(r) == [("P1", 0, 1), ("P2", 1, 5), ("P4", 5, 10), ("P1", 10, 17), ("P3", 17, 26)]
    assert r.avg_waiting == 6.5


def test_priority_preemptive_vs_non_preemptive():
    jobs = [Job("P1", 0, 5, priority=3), Job("P2", 1, 3, priority=1)]
    pre = simulate("PRIORITY_P", jobs)
    assert slices(pre) == [("P1", 0, 1), ("P2", 1, 4), ("P1", 4, 8)]
    assert waits(pre) == [3, 0]
    non = simulate("PRIORITY", jobs)
    assert slices(non) == [("P1", 0, 5), ("P2", 5, 8)]
    assert waits(non) == [0, 4]


def test_preemptive_idle_gap_between_jobs():
    r = simulate("SRTF", [Job("A", 0, 2), Job("B", 10, 3)])
    assert slices(r) == [("A", 0, 2), (IDLE, 2, 10), ("B", 10, 13)]


@pytest.mark.parametrize("algo", ["FCFS", "SJF", "PRIORITY", "SRTF", "PRIORITY_P", "RR"])
def test_schedule_invariants_on_random_workloads(algo):
    """Whatever the algorithm, the schedule must be physically valid."""
    import random

    rng = random.Random(1234)
    for _ in range(200):
        n = rng.randint(1, 8)
        jobs = [Job(f"J{i}", rng.randint(0, 12), rng.randint(1, 9), rng.randint(0, 5)) for i in range(n)]
        r = simulate(algo, jobs, quantum=rng.randint(1, 4))

        # contiguous from t=0, no overlap, no zero-length slices
        t = 0
        for s in r.timeline:
            assert s.start == t and s.end > s.start
            t = s.end
        assert r.total_time == t

        by_id = {j.id: j for j in jobs}
        ran = {j.id: 0 for j in jobs}
        for s in r.timeline:
            if s.job_id == IDLE:
                continue
            assert s.start >= by_id[s.job_id].arrival  # never runs before it arrives
            ran[s.job_id] += s.end - s.start
        assert ran == {j.id: j.burst for j in jobs}  # every job gets exactly its burst
        assert sum(ran.values()) == sum(j.burst for j in jobs)

        for m in r.jobs:
            assert m.waiting >= 0 and m.response >= 0 and m.response <= m.waiting
            assert m.completion >= m.arrival + m.burst


def test_max_waiting_is_the_worst_single_wait():
    assert simulate("FCFS", SAMPLE).max_waiting == 15
    assert simulate("RR", SAMPLE, quantum=2).max_waiting == 13
    for algo in ("FCFS", "SJF", "SRTF", "PRIORITY", "PRIORITY_P", "RR"):
        r = simulate(algo, SAMPLE, quantum=3)
        assert r.max_waiting == max(m.waiting for m in r.jobs)


def test_convoy_effect_visible_in_max_waiting():
    # One long job arrives first; many short jobs arrive right after it.
    jobs = [Job("LONG", 0, 50)] + [Job(f"S{i}", i, 2) for i in range(1, 40)]
    fcfs, srtf = simulate("FCFS", jobs), simulate("SRTF", jobs)
    assert fcfs.max_waiting == 87 and srtf.max_waiting == 78  # short jobs queue behind LONG under FCFS
    assert srtf.avg_waiting < fcfs.avg_waiting
