"""Company budget and the payroll disbursement critical section.

`balance_lock` is a real `threading.Lock`. FastAPI runs sync endpoints on a thread pool, so concurrent
payment requests from the three workers genuinely overlap. Only one thread at a time may read the
balance, check the funds and write the new balance; that is the critical section.
"""
import random
import threading
import time

from sqlalchemy.orm import Session

from src.models.budget import Budget, LedgerEntry, PayrollRun, RunPayment

balance_lock = threading.Lock()

REASONS = [
    "Invalid bank account number", "Bank gateway timeout", "Beneficiary account frozen",
    "IBAN checksum mismatch", "Daily transfer limit exceeded", "Beneficiary account closed",
]
MAX_AMOUNT = 1_000_000_000_000


class BudgetError(ValueError):
    pass


def get_budget(db: Session) -> Budget:
    b = db.get(Budget, 1)
    if b is None:
        b = Budget(id=1, is_set=False, initial=0, balance=0)
        db.add(b)
        db.commit()
    return b


def _check_amount(amount: int) -> None:
    if amount <= 0:
        raise BudgetError("Enter an amount greater than zero.")
    if amount > MAX_AMOUNT:
        raise BudgetError("That amount is too large.")


def _record(db: Session, b: Budget, kind: str, amount: int, label: str) -> LedgerEntry:
    b.balance += amount
    entry = LedgerEntry(type=kind, amount=amount, label=label, balance_after=b.balance)
    db.add(entry)
    db.commit()
    return entry


def set_initial(db: Session, amount: int) -> Budget:
    with balance_lock:
        b = get_budget(db)
        if b.is_set:
            raise BudgetError("The budget is already set.")
        _check_amount(amount)
        b.is_set, b.initial = True, amount
        _record(db, b, "initial", amount, "Initial company budget")
        return b


def deposit(db: Session, amount: int, note: str = "") -> Budget:
    with balance_lock:
        b = get_budget(db)
        if not b.is_set:
            raise BudgetError("Budget is not set.")
        _check_amount(amount)
        _record(db, b, "deposit", amount, note or "Funds added")
        return b


def withdraw(db: Session, amount: int, note: str = "") -> Budget:
    with balance_lock:
        b = get_budget(db)
        if not b.is_set:
            raise BudgetError("Budget is not set.")
        _check_amount(amount)
        if amount > b.balance:
            raise BudgetError("Not enough balance for this deduction.")
        _record(db, b, "withdraw", -amount, note or "Manual deduction")
        return b


def reset(db: Session) -> None:
    with balance_lock:
        db.query(LedgerEntry).delete()
        b = get_budget(db)
        b.is_set, b.initial, b.balance = False, 0, 0
        db.commit()


def pay(db: Session, run: PayrollRun, payment: RunPayment, worker: int | None, rng=random) -> RunPayment:
    """Pay one employee. The bank may reject the transfer (no money moves); otherwise the shared balance is
    debited inside the critical section. Safe to call concurrently and idempotent for paid employees."""
    if payment.status == "Paid":
        return payment
    retrying = payment.attempts > 0
    payment.attempts += 1
    payment.worker = worker
    if rng.random() < (run.failure_rate / 3 if retrying else run.failure_rate):  # bank-side rejection
        payment.status, payment.reason = "Failed", rng.choice(REASONS)
        db.commit()
        return payment
    with balance_lock:                                  # ---- critical section ----
        b = get_budget(db)
        db.refresh(b)
        if not b.is_set or b.balance < payment.net:
            payment.status, payment.reason = "Failed", "Insufficient funds"
        else:
            _record(db, b, "payroll", -payment.net, "Salary: " + payment.name)
            payment.status, payment.reason = "Paid", ""
        db.commit()                                     # ---- end critical section ----
    return payment


def race_demo(threads: int = 4, per_thread: int = 200, use_lock: bool = True) -> dict:
    """Teaching demo: several threads add Rs 1 to a shared balance. With the lock the result is exact; without it
    the read-modify-write steps interleave and updates are lost (a race condition)."""
    state = {"balance": 0}
    lock = threading.Lock()

    def bump():
        for _ in range(per_thread):
            if use_lock:
                with lock:
                    v = state["balance"]
                    time.sleep(0)
                    state["balance"] = v + 1
            else:
                v = state["balance"]
                time.sleep(0.0002)  # another thread runs between the read and the write
                state["balance"] = v + 1

    ts = [threading.Thread(target=bump) for _ in range(threads)]
    start = time.perf_counter()
    for t in ts:
        t.start()
    for t in ts:
        t.join()
    expected = threads * per_thread
    return {"use_lock": use_lock, "threads": threads, "expected": expected, "actual": state["balance"],
            "lost_updates": expected - state["balance"], "correct": state["balance"] == expected,
            "ms": round((time.perf_counter() - start) * 1000)}
