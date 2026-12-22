"""Endpoints that expose real operating-system behaviour: kernel stats from /proc and worker processes."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from src.db import get_db
from src.linux import ipc, procfs
from src.models.employee import Employee
from src.services import ledger
from src.services.payroll import calculate

router = APIRouter(prefix="/api/linux", tags=["linux"])


@router.get("/stats")
def stats():
    """CPU (total and per core), memory, load average, scheduler settings and context switches of this server."""
    return procfs.snapshot()


@router.get("/threads")
def threads():
    """The server's real kernel threads (TIDs) and what each is doing right now."""
    if not procfs.is_linux():
        return {"available": False, "threads": []}
    return {"available": True, "pid": procfs.os.getpid(), "threads": procfs.threads_of_self()}


@router.get("/process-race")
def process_race(use_lock: bool = True, processes: int = 4, per_process: int = 300):
    """Separate OS processes increment a shared-memory counter, with or without a semaphore as mutex."""
    if not (1 <= processes <= 8 and 1 <= per_process <= 2000):
        raise HTTPException(422, "processes 1-8, per_process 1-2000")
    return ipc.process_race(processes, per_process, use_lock)


@router.post("/disburse")
def disburse(workers: int = 3, db: Session = Depends(get_db)):
    """Pay every active employee using worker *processes* that share the company balance through shared memory.
    This is a dry run on a copy of the balance: the real budget and ledger are not touched."""
    if not 1 <= workers <= 8:
        raise HTTPException(422, "workers 1-8")
    emps = list(db.scalars(select(Employee).where(Employee.status == "Active").order_by(Employee.id)))
    pays = [(e.id, calculate(e.basic, e.allowances).net) for e in emps]
    if not pays:
        raise HTTPException(400, "No active employees to pay")
    balance = max(ledger.get_budget(db).balance, sum(n for _, n in pays))
    return ipc.disburse(pays, balance, workers)
