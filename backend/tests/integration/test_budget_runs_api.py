import random
from concurrent.futures import ThreadPoolExecutor

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool

from src.db import Base, get_db
from src.main import app
from src.models import budget, employee, payslip  # noqa: F401
from src.models.budget import PayrollRun, RunPayment
from src.seed import seed_if_empty
from src.services import ledger


def _client(engine):
    Base.metadata.create_all(engine)
    Session = sessionmaker(bind=engine, expire_on_commit=False)
    with Session() as db:
        seed_if_empty(db)

    def override():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override
    return TestClient(app), Session


@pytest.fixture()
def client():
    eng = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    c, _ = _client(eng)
    yield c
    app.dependency_overrides.clear()


def test_budget_lifecycle(client):
    assert client.get("/api/budget").json()["set"] is False
    assert client.post("/api/budget/deposit", json={"amount": 5}).status_code == 400  # not set yet
    r = client.post("/api/budget", json={"amount": 1000})
    assert r.status_code == 201 and r.json()["balance"] == 1000
    assert client.post("/api/budget", json={"amount": 5}).status_code == 400  # one-time setup
    assert client.post("/api/budget/deposit", json={"amount": 500, "note": "top up"}).json()["balance"] == 1500
    assert client.post("/api/budget/withdraw", json={"amount": 200}).json()["balance"] == 1300
    assert client.post("/api/budget/withdraw", json={"amount": 99999}).status_code == 400
    assert client.post("/api/budget/deposit", json={"amount": -1}).status_code == 422
    led = client.get("/api/budget").json()["ledger"]
    assert [e["type"] for e in led] == ["withdraw", "deposit", "initial"] and led[0]["balance_after"] == 1300
    assert client.delete("/api/budget").json()["set"] is False


def test_run_needs_funds(client):
    assert client.post("/api/runs", json={}).status_code == 400
    client.post("/api/budget", json={"amount": 10})
    assert client.post("/api/runs", json={}).status_code == 400


def _funded_run(client, rate=0.0):
    need = client.get("/api/payroll/preview").json()["totals"]["net"]
    client.post("/api/budget", json={"amount": need + 1000})
    run = client.post("/api/runs", json={"failure_rate": rate}).json()
    return run, need


def test_full_run_balance_math(client):
    run, need = _funded_run(client)
    assert run["count"] > 0 and run["pending"] == run["count"]
    for p in run["payments"]:
        r = client.post(f"/api/runs/{run['id']}/pay/{p['employee_id']}", json={"worker": 1}).json()
        assert r["payment"]["status"] == "Paid"
    done = client.post(f"/api/runs/{run['id']}/finish").json()
    assert done["status"] == "finished" and done["paid"] == run["count"] and done["paid_amount"] == need
    assert client.get("/api/budget").json()["balance"] == 1000  # exactly the money that was left over
    assert client.get("/api/runs").json()[0]["id"] == run["id"]


def test_pay_is_idempotent_and_failure_retry(client):
    run, need = _funded_run(client, rate=1.0)  # every first attempt fails
    p = run["payments"][0]
    url = f"/api/runs/{run['id']}/pay/{p['employee_id']}"
    first = client.post(url).json()
    assert first["payment"]["status"] == "Failed" and first["payment"]["reason"]
    assert first["balance"] == need + 1000  # a failed transfer moves no money
    # retries fail at rate/3 = 1/3; keep retrying until it succeeds, then paying again changes nothing
    random.seed(1)
    for _ in range(30):
        r = client.post(url).json()
        if r["payment"]["status"] == "Paid":
            break
    assert r["payment"]["status"] == "Paid"
    bal = r["balance"]
    assert client.post(url).json()["balance"] == bal == need + 1000 - p["net"]


def test_run_errors(client):
    assert client.get("/api/runs/999").status_code == 404
    run, _ = _funded_run(client)
    assert client.post(f"/api/runs/{run['id']}/pay/99999").status_code == 404
    client.post(f"/api/runs/{run['id']}/finish")
    assert client.post(f"/api/runs/{run['id']}/pay/{run['payments'][0]['employee_id']}").status_code == 409


def test_new_run_closes_abandoned_one(client):
    a, _ = _funded_run(client)
    b = client.post("/api/runs", json={}).json()
    assert client.get(f"/api/runs/{a['id']}").json()["status"] == "finished" and b["status"] == "running"


def test_insufficient_funds_midway(client):
    run, _ = _funded_run(client)
    client.post("/api/budget/withdraw", json={"amount": 1000})
    # drain almost everything so later payments cannot be covered
    bal = client.get("/api/budget").json()["balance"]
    client.post("/api/budget/withdraw", json={"amount": bal - run["payments"][0]["net"]})
    client.post(f"/api/runs/{run['id']}/pay/{run['payments'][0]['employee_id']}")
    r = client.post(f"/api/runs/{run['id']}/pay/{run['payments'][1]['employee_id']}").json()
    assert r["payment"]["status"] == "Failed" and r["payment"]["reason"] == "Insufficient funds"
    assert r["balance"] == 0


def test_concurrent_workers_keep_balance_exact(tmp_path):
    """Three real threads pay employees at the same time; the mutex keeps the balance exact."""
    eng = create_engine(f"sqlite:///{tmp_path / 'c.db'}", connect_args={"check_same_thread": False, "timeout": 30})
    client, Session = _client(eng)
    try:
        run, need = _funded_run(client)
        ids = [p["employee_id"] for p in run["payments"]]
        with ThreadPoolExecutor(3) as pool:
            res = list(pool.map(lambda e: client.post(f"/api/runs/{run['id']}/pay/{e}").status_code, ids))
        assert set(res) == {200}
        with Session() as db:
            paid = db.query(RunPayment).filter_by(run_id=run["id"], status="Paid").count()
            b = ledger.get_budget(db)
            assert paid == len(ids) and b.balance == 1000
            assert db.query(PayrollRun).count() == 1
    finally:
        app.dependency_overrides.clear()


def test_race_demo_lock_vs_no_lock(client):
    locked = client.get("/api/sync/race-demo", params={"use_lock": True}).json()
    assert locked["correct"] and locked["lost_updates"] == 0
    racy = client.get("/api/sync/race-demo", params={"use_lock": False}).json()
    assert racy["lost_updates"] > 0 and racy["actual"] < racy["expected"]
    assert client.get("/api/sync/race-demo", params={"threads": 99}).status_code == 422


def test_linux_endpoints(client):
    s = client.get("/api/linux/stats").json()
    assert "available" in s and s["pid"]
    assert "threads" in client.get("/api/linux/threads").json()
    r = client.get("/api/linux/process-race", params={"use_lock": True, "processes": 2, "per_process": 50}).json()
    assert r["correct"]
    d = client.post("/api/linux/disburse", params={"workers": 2}).json()
    assert d["paid"] > 0 and d["failed"] == 0 and len(d["workers"]) == 2
    assert client.get("/api/linux/process-race", params={"processes": 99}).status_code == 422
