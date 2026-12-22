from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.db import get_db
from src.models.budget import PayrollRun, RunPayment
from src.models.employee import Employee
from src.routes.budget import state as budget_state
from src.services import ledger
from src.services.payroll import calculate

router = APIRouter(prefix="/api/runs", tags=["runs"])


class RunIn(BaseModel):
    failure_rate: float = Field(default=0.1, ge=0, le=1)
    workers: int = Field(default=3, ge=1, le=16)


class PayIn(BaseModel):
    worker: int | None = Field(default=None, ge=0, le=15)


class PaymentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    employee_id: int
    name: str
    net: int
    status: str
    reason: str
    attempts: int
    worker: int | None


def _run(db: Session, run_id: int) -> PayrollRun:
    run = db.get(PayrollRun, run_id)
    if run is None:
        raise HTTPException(404, "Run not found")
    return run


def _payments(db: Session, run_id: int) -> list[RunPayment]:
    return list(db.scalars(select(RunPayment).where(RunPayment.run_id == run_id).order_by(RunPayment.id)))


def _summary(db: Session, run: PayrollRun) -> dict:
    pays = _payments(db, run.id)
    paid = [p for p in pays if p.status == "Paid"]
    failed = [p for p in pays if p.status == "Failed"]
    return {"id": run.id, "status": run.status, "failure_rate": run.failure_rate, "workers": run.workers,
            "started_at": run.started_at, "finished_at": run.finished_at, "count": len(pays),
            "paid": len(paid), "failed": len(failed), "pending": len(pays) - len(paid) - len(failed),
            "paid_amount": sum(p.net for p in paid), "unpaid_amount": sum(p.net for p in failed)}


@router.post("", status_code=201)
def create_run(body: RunIn, db: Session = Depends(get_db)):
    """Start a payroll run: one pending payment per active employee, net pay worked out by the server."""
    for old in db.scalars(select(PayrollRun).where(PayrollRun.status == "running")):  # abandoned run: close it
        old.status, old.finished_at = "finished", datetime.now(timezone.utc)
    emps = list(db.scalars(select(Employee).where(Employee.status == "Active").order_by(Employee.id)))
    if not emps:
        raise HTTPException(400, "No active employees to pay")
    need = sum(calculate(e.basic, e.allowances).net for e in emps)
    b = ledger.get_budget(db)
    if not b.is_set or b.balance < need:
        raise HTTPException(400, f"Insufficient funds: balance {b.balance} is below the {need} payroll")
    run = PayrollRun(failure_rate=body.failure_rate, workers=body.workers)
    db.add(run)
    db.flush()
    for e in emps:
        db.add(RunPayment(run_id=run.id, employee_id=e.id, name=e.name, net=calculate(e.basic, e.allowances).net))
    db.commit()
    return {**_summary(db, run), "payments": [PaymentOut.model_validate(p) for p in _payments(db, run.id)]}


@router.get("")
def list_runs(db: Session = Depends(get_db)):
    return [_summary(db, r) for r in db.scalars(select(PayrollRun).order_by(PayrollRun.id.desc()).limit(50))]


@router.get("/{run_id}")
def get_run(run_id: int, db: Session = Depends(get_db)):
    run = _run(db, run_id)
    return {**_summary(db, run), "payments": [PaymentOut.model_validate(p) for p in _payments(db, run.id)]}


@router.post("/{run_id}/pay/{employee_id}")
def pay_employee(run_id: int, employee_id: int, body: PayIn | None = None, db: Session = Depends(get_db)):
    """One worker pays one employee. Runs under the balance mutex; may be called by several workers at once."""
    run = _run(db, run_id)
    if run.status != "running":
        raise HTTPException(409, "Run already finished")
    p = db.scalar(select(RunPayment).where(RunPayment.run_id == run_id, RunPayment.employee_id == employee_id))
    if p is None:
        raise HTTPException(404, "Employee is not part of this run")
    ledger.pay(db, run, p, body.worker if body else None)
    return {"payment": PaymentOut.model_validate(p), "balance": ledger.get_budget(db).balance}


@router.post("/{run_id}/finish")
def finish_run(run_id: int, db: Session = Depends(get_db)):
    run = _run(db, run_id)
    if run.status != "finished":
        run.status, run.finished_at = "finished", datetime.now(timezone.utc)
        db.commit()
    return {**_summary(db, run), "budget": budget_state(db, 50)}
