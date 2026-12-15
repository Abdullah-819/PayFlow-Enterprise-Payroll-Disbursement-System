import pytest
from fastapi.testclient import TestClient

from src.main import app

client = TestClient(app)


def sample():
    return client.get("/api/scheduler/sample").json()


def test_list_algorithms():
    r = client.get("/api/scheduler/algorithms")
    assert r.status_code == 200
    keys = [a["key"] for a in r.json()]
    assert keys == ["FCFS", "SJF", "PRIORITY", "SRTF", "PRIORITY_P", "RR"]
    assert {a["key"]: a["preemptive"] for a in r.json()}["RR"] is True


def test_sample_jobs():
    jobs = sample()
    assert len(jobs) == 5 and jobs[0]["id"] == "P1"


def test_simulate_fcfs_matches_known_result():
    r = client.post("/api/scheduler/simulate", json={"algorithm": "FCFS", "jobs": sample()})
    assert r.status_code == 200
    body = r.json()
    assert [(s["job_id"], s["start"], s["end"]) for s in body["timeline"]][:2] == [("P1", 0, 6), ("P2", 6, 9)]
    assert body["avg_waiting"] == 8.2 and body["total_time"] == 23 and body["quantum"] is None


def test_simulate_round_robin_uses_quantum():
    r = client.post("/api/scheduler/simulate", json={"algorithm": "RR", "quantum": 2, "jobs": sample()})
    body = r.json()
    assert body["quantum"] == 2
    assert [j["waiting"] for j in body["jobs"]] == [11, 9, 13, 5, 11]


def test_compare_lists_every_algorithm_and_best():
    r = client.post("/api/scheduler/compare", json={"jobs": sample(), "quantum": 2})
    assert r.status_code == 200
    body = r.json()
    assert [x["algorithm"] for x in body["results"]] == ["FCFS", "SJF", "PRIORITY", "SRTF", "PRIORITY_P", "RR"]
    assert body["best"]["avg_waiting"] == "SRTF"  # SRTF is provably optimal for average waiting time
    assert set(body["best"]) == {"avg_waiting", "avg_turnaround", "avg_response", "max_waiting"}


@pytest.mark.parametrize("payload", [
    {"algorithm": "BOGUS", "jobs": [{"id": "A", "arrival": 0, "burst": 1}]},          # unknown algorithm
    {"algorithm": "FCFS", "jobs": []},                                                 # no jobs
    {"algorithm": "FCFS", "jobs": [{"id": "A", "arrival": 0, "burst": 0}]},            # burst must be >= 1
    {"algorithm": "FCFS", "jobs": [{"id": "A", "arrival": -1, "burst": 1}]},           # arrival must be >= 0
    {"algorithm": "FCFS", "jobs": [{"id": "A", "arrival": 0, "burst": 1},
                                   {"id": "A", "arrival": 1, "burst": 1}]},            # duplicate ids
    {"algorithm": "RR", "quantum": 0, "jobs": [{"id": "A", "arrival": 0, "burst": 1}]},  # bad quantum
    {"algorithm": "RR", "quantum": 1, "jobs": [{"id": f"J{i}", "arrival": 0, "burst": 10000} for i in range(20)]},  # too big
])
def test_invalid_requests_are_rejected(payload):
    assert client.post("/api/scheduler/simulate", json=payload).status_code == 422


def test_health_still_works():
    assert client.get("/api/health").json()["status"] == "ok"


def big_workload(n, seed=7):
    import random

    rng = random.Random(seed)
    return [{"id": f"J{i:03d}", "arrival": rng.randint(0, n * 7), "burst": rng.randint(1, 30), "priority": rng.randint(0, 9)}
            for i in range(n)]


def test_large_workload_of_200_jobs():
    jobs = big_workload(200)
    r = client.post("/api/scheduler/compare", json={"jobs": jobs, "quantum": 4})
    assert r.status_code == 200
    body = r.json()
    assert len(body["results"]) == 6
    total_burst = sum(j["burst"] for j in jobs)
    for res in body["results"]:
        assert len(res["jobs"]) == 200
        assert res["total_time"] >= total_burst  # the CPU can never finish before all the work is done
    assert body["best"]["avg_waiting"] == "SRTF"


def test_more_than_500_jobs_rejected():
    r = client.post("/api/scheduler/simulate", json={"algorithm": "FCFS", "jobs": big_workload(501)})
    assert r.status_code == 422
