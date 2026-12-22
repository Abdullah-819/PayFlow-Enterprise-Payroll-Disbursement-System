import pytest
from fastapi.testclient import TestClient

from src.db import Base, SessionLocal, engine, get_db, init_db
from src.main import app
from src.seed import seed_if_empty


@pytest.fixture()
def client(monkeypatch):
    from sqlalchemy import create_engine
    from sqlalchemy.orm import sessionmaker
    from sqlalchemy.pool import StaticPool

    eng = create_engine("sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool)
    from src.models import budget, employee, payslip  # noqa: F401
    Base.metadata.create_all(eng)
    Session = sessionmaker(bind=eng, expire_on_commit=False)
    with Session() as db:
        seed_if_empty(db)

    def override():
        db = Session()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override
    yield TestClient(app)  # no `with`: skip lifespan so the real DB is untouched
    app.dependency_overrides.clear()


EMP = {"name": "New Hire", "department": "IT", "designation": "Dev", "basic": 80000, "allowances": 10000}


def test_list_seeded(client):
    r = client.get("/api/employees")
    assert r.status_code == 200 and len(r.json()) == 7
    assert r.json()[0]["name"] == "Ayesha Khan"


def test_crud(client):
    r = client.post("/api/employees", json=EMP)
    assert r.status_code == 201
    eid = r.json()["id"]
    assert r.json()["status"] == "Active"
    assert client.put(f"/api/employees/{eid}", json={**EMP, "basic": 90000}).json()["basic"] == 90000
    assert client.get(f"/api/employees/{eid}").json()["basic"] == 90000
    assert client.delete(f"/api/employees/{eid}").status_code == 204
    assert client.get(f"/api/employees/{eid}").status_code == 404


@pytest.mark.parametrize("patch", [{"basic": -1}, {"name": ""}, {"status": "Fired"}, {"basic": "x"}])
def test_validation(client, patch):
    assert client.post("/api/employees", json={**EMP, **patch}).status_code == 422


def test_preview_only_active(client):
    d = client.get("/api/payroll/preview").json()
    assert d["count"] == 5  # 7 seeded minus On Leave and Terminated
    assert d["totals"]["net"] == sum(r["net"] for r in d["rows"])
    assert d["totals"]["gross"] == sum(r["gross"] for r in d["rows"])


def test_generate_is_idempotent(client):
    r = client.post("/api/payroll/generate?period=2026-12")
    assert r.status_code == 201 and r.json()["created"] == 5
    r = client.post("/api/payroll/generate?period=2026-12")
    assert r.json() == {"period": "2026-12", "created": 0, "skipped": 5}
    assert len(client.get("/api/payslips?period=2026-12").json()) == 5
    assert client.get("/api/payslips?period=2026-11").json() == []
    slip = client.get("/api/payslips").json()[0]
    assert client.get(f"/api/payslips/{slip['id']}").json() == slip


def test_bad_period_and_missing(client):
    assert client.post("/api/payroll/generate?period=2026-13").status_code == 422
    assert client.post("/api/payroll/generate").status_code == 422
    assert client.get("/api/payslips/999").status_code == 404


def test_cannot_delete_employee_with_payslips(client):
    client.post("/api/payroll/generate?period=2026-12")
    assert client.delete("/api/employees/1").status_code == 409
