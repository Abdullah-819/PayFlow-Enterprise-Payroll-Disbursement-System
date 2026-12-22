from datetime import datetime, timezone

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from src.db import Base


def _now():
    return datetime.now(timezone.utc)


class Budget(Base):
    """The company account. A single row (id = 1)."""
    __tablename__ = "budget"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    is_set: Mapped[bool] = mapped_column(Boolean, default=False)
    initial: Mapped[int] = mapped_column(Integer, default=0)
    balance: Mapped[int] = mapped_column(Integer, default=0)


class LedgerEntry(Base):
    """Append-only history of every balance change."""
    __tablename__ = "ledger"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    type: Mapped[str] = mapped_column(String(12))  # initial | deposit | withdraw | payroll
    amount: Mapped[int] = mapped_column(Integer)   # signed
    label: Mapped[str] = mapped_column(String(200))
    balance_after: Mapped[int] = mapped_column(Integer)
    at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)


class PayrollRun(Base):
    __tablename__ = "payroll_runs"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    status: Mapped[str] = mapped_column(String(12), default="running")  # running | finished
    failure_rate: Mapped[float] = mapped_column(Float, default=0.1)
    workers: Mapped[int] = mapped_column(Integer, default=3)
    started_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=_now)
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)


class RunPayment(Base):
    __tablename__ = "run_payments"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    run_id: Mapped[int] = mapped_column(ForeignKey("payroll_runs.id"), index=True)
    employee_id: Mapped[int] = mapped_column(Integer)
    name: Mapped[str] = mapped_column(String(120))
    net: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(10), default="Pending")  # Pending | Paid | Failed
    reason: Mapped[str] = mapped_column(String(120), default="")
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    worker: Mapped[int | None] = mapped_column(Integer, nullable=True)
