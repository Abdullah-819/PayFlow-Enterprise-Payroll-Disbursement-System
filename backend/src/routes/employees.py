from typing import Literal

from fastapi import APIRouter, Depends, HTTPException, Response
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.db import get_db
from src.models.employee import Employee

router = APIRouter(prefix="/api/employees", tags=["employees"])

Status = Literal["Active", "On Leave", "Terminated"]


class EmployeeIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    department: str = Field(min_length=1, max_length=80)
    designation: str = Field(min_length=1, max_length=80)
    basic: int = Field(ge=0, le=10_000_000)
    allowances: int = Field(default=0, ge=0, le=10_000_000)
    status: Status = "Active"


class EmployeeOut(EmployeeIn):
    model_config = ConfigDict(from_attributes=True)
    id: int


def _get(db: Session, emp_id: int) -> Employee:
    emp = db.get(Employee, emp_id)
    if emp is None:
        raise HTTPException(404, "Employee not found")
    return emp


@router.get("", response_model=list[EmployeeOut])
def list_employees(db: Session = Depends(get_db)):
    return db.scalars(select(Employee).order_by(Employee.id)).all()


@router.post("", response_model=EmployeeOut, status_code=201)
def create_employee(body: EmployeeIn, db: Session = Depends(get_db)):
    emp = Employee(**body.model_dump())
    db.add(emp)
    db.commit()
    return emp


@router.get("/{emp_id}", response_model=EmployeeOut)
def get_employee(emp_id: int, db: Session = Depends(get_db)):
    return _get(db, emp_id)


@router.put("/{emp_id}", response_model=EmployeeOut)
def update_employee(emp_id: int, body: EmployeeIn, db: Session = Depends(get_db)):
    emp = _get(db, emp_id)
    for k, v in body.model_dump().items():
        setattr(emp, k, v)
    db.commit()
    return emp


@router.delete("/{emp_id}", status_code=204)
def delete_employee(emp_id: int, db: Session = Depends(get_db)):
    from src.models.payslip import Payslip

    emp = _get(db, emp_id)
    if db.scalar(select(Payslip.id).where(Payslip.employee_id == emp_id).limit(1)):
        raise HTTPException(409, "Employee has payslips; mark as Terminated instead")
    db.delete(emp)
    db.commit()
    return Response(status_code=204)
