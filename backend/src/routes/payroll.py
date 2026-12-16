import re

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, ConfigDict
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.db import get_db
from src.models.employee import Employee
from src.models.payslip import Payslip
from src.services.payroll import calculate

router = APIRouter(prefix="/api", tags=["payroll"])
PERIOD = re.compile(r"^\d{4}-(0[1-9]|1[0-2])$")


class PayslipOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    employee_id: int
    period: str
    basic: int
    allowances: int
    gross: int
    tax: int
    pf: int
    deductions: int
    net: int
    status: str


def _period(p: str) -> str:
    if not PERIOD.match(p):
        raise HTTPException(422, "period must be YYYY-MM")
    return p


@router.get("/payroll/preview")
def preview(db: Session = Depends(get_db)):
    """Salary breakdown for every active employee plus company totals."""
    rows, totals = [], dict(gross=0, tax=0, pf=0, deductions=0, net=0)
    for e in db.scalars(select(Employee).where(Employee.status == "Active").order_by(Employee.id)):
        b = calculate(e.basic, e.allowances)
        rows.append({"employee_id": e.id, "name": e.name, **b.__dict__})
        for k in totals:
            totals[k] += getattr(b, k)
    return {"count": len(rows), "totals": totals, "rows": rows}


@router.post("/payroll/generate", status_code=201)
def generate(period: str = Query(...), db: Session = Depends(get_db)):
    """Create payslips for all active employees. Idempotent per period."""
    period = _period(period)
    done = set(db.scalars(select(Payslip.employee_id).where(Payslip.period == period)))
    created = []
    for e in db.scalars(select(Employee).where(Employee.status == "Active").order_by(Employee.id)):
        if e.id in done:
            continue
        slip = Payslip(employee_id=e.id, period=period, **calculate(e.basic, e.allowances).__dict__)
        db.add(slip)
        created.append(slip)
    db.commit()
    return {"period": period, "created": len(created), "skipped": len(done)}


@router.get("/payslips", response_model=list[PayslipOut])
def list_payslips(period: str | None = None, employee_id: int | None = None,
                  db: Session = Depends(get_db)):
    q = select(Payslip).order_by(Payslip.period.desc(), Payslip.employee_id)
    if period:
        q = q.where(Payslip.period == _period(period))
    if employee_id:
        q = q.where(Payslip.employee_id == employee_id)
    return db.scalars(q).all()


@router.get("/payslips/{slip_id}", response_model=PayslipOut)
def get_payslip(slip_id: int, db: Session = Depends(get_db)):
    slip = db.get(Payslip, slip_id)
    if slip is None:
        raise HTTPException(404, "Payslip not found")
    return slip
