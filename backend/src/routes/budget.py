from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, ConfigDict, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.db import get_db
from src.models.budget import LedgerEntry
from src.services import ledger

router = APIRouter(prefix="/api", tags=["budget"])


class Amount(BaseModel):
    amount: int = Field(gt=0)
    note: str = Field(default="", max_length=200)


class EntryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)
    id: int
    type: str
    amount: int
    label: str
    balance_after: int
    at: datetime


def state(db: Session, limit: int = 500) -> dict:
    b = ledger.get_budget(db)
    entries = db.scalars(select(LedgerEntry).order_by(LedgerEntry.id.desc()).limit(limit)).all()
    return {"set": b.is_set, "initial": b.initial, "balance": b.balance,
            "ledger": [EntryOut.model_validate(e).model_dump(mode="json") for e in entries]}


def _do(db: Session, fn, *args):
    try:
        fn(db, *args)
    except ledger.BudgetError as e:
        raise HTTPException(400, str(e))
    return state(db)


@router.get("/budget")
def get_budget(db: Session = Depends(get_db)):
    return state(db)


@router.post("/budget", status_code=201)
def set_budget(body: Amount, db: Session = Depends(get_db)):
    return _do(db, ledger.set_initial, body.amount)


@router.post("/budget/deposit")
def deposit(body: Amount, db: Session = Depends(get_db)):
    return _do(db, ledger.deposit, body.amount, body.note)


@router.post("/budget/withdraw")
def withdraw(body: Amount, db: Session = Depends(get_db)):
    return _do(db, ledger.withdraw, body.amount, body.note)


@router.delete("/budget")
def reset_budget(db: Session = Depends(get_db)):
    ledger.reset(db)
    return state(db)


@router.get("/sync/race-demo")
def race_demo(use_lock: bool = True, threads: int = 4, per_thread: int = 200):
    """Run a real multi-threaded race on a shared counter, with or without a mutex."""
    if not (1 <= threads <= 16 and 1 <= per_thread <= 1000):
        raise HTTPException(422, "threads 1-16, per_thread 1-1000")
    return ledger.race_demo(threads, per_thread, use_lock)
