"""Seed the database with realistic demo employees.

Run from the backend folder:
    .\\venv\\Scripts\\python.exe database\\seeds\\seed_employees.py              # top up to 120 employees
    .\\venv\\Scripts\\python.exe database\\seeds\\seed_employees.py --count 200
    .\\venv\\Scripts\\python.exe database\\seeds\\seed_employees.py --reset      # wipe employees and payslips first

The same --seed always generates the same people.
"""
import argparse
import random
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2]))

from sqlalchemy import delete, func, select  # noqa: E402

from src.db import SessionLocal, init_db  # noqa: E402
from src.models.employee import Employee  # noqa: E402
from src.models.payslip import Payslip  # noqa: E402

FIRST = ["Ayesha", "Bilal", "Hira", "Usman", "Sana", "Hamza", "Zainab", "Ali", "Fatima", "Omar", "Maryam",
         "Hassan", "Noor", "Imran", "Sadia", "Kamran", "Rabia", "Farhan", "Iqra", "Taimoor", "Mehwish",
         "Danish", "Amna", "Shahid", "Laiba", "Junaid", "Komal", "Asad", "Nimra", "Waqas", "Saba", "Rizwan",
         "Anam", "Faisal", "Hina", "Talha", "Mahnoor", "Adeel", "Sidra", "Zeeshan"]
LAST = ["Khan", "Ahmed", "Malik", "Tariq", "Iqbal", "Raza", "Ali", "Hussain", "Sheikh", "Butt", "Chaudhry",
        "Siddiqui", "Qureshi", "Mirza", "Javed", "Rehman", "Nawaz", "Farooq", "Aslam", "Baig"]

# department -> [(designation, basic_min, basic_max)]
ROLES = {
    "Engineering": [("Junior Developer", 70_000, 100_000), ("Developer", 100_000, 140_000),
                    ("Senior Developer", 150_000, 220_000), ("QA Engineer", 80_000, 120_000),
                    ("Engineering Manager", 220_000, 320_000)],
    "Finance": [("Accounts Clerk", 55_000, 80_000), ("Accountant", 90_000, 130_000),
                ("Financial Analyst", 100_000, 150_000), ("Finance Manager", 180_000, 260_000)],
    "HR": [("HR Executive", 60_000, 90_000), ("Recruiter", 70_000, 110_000), ("HR Manager", 140_000, 200_000)],
    "Operations": [("Coordinator", 60_000, 95_000), ("Operations Analyst", 90_000, 130_000),
                   ("Operations Manager", 160_000, 240_000)],
    "Sales": [("Sales Executive", 60_000, 100_000), ("Account Manager", 100_000, 160_000),
              ("Sales Manager", 170_000, 250_000)],
    "Support": [("Support Agent", 45_000, 70_000), ("Senior Support Agent", 70_000, 100_000),
                ("Support Lead", 100_000, 150_000)],
}
DEPT_WEIGHTS = {"Engineering": 30, "Finance": 14, "HR": 8, "Operations": 18, "Sales": 16, "Support": 14}


def make_employee(rng: random.Random, used: set[str]) -> Employee:
    while True:
        name = f"{rng.choice(FIRST)} {rng.choice(LAST)}"
        if name not in used:
            used.add(name)
            break
    dept = rng.choices(list(DEPT_WEIGHTS), weights=DEPT_WEIGHTS.values())[0]
    designation, lo, hi = rng.choice(ROLES[dept])
    basic = round(rng.randint(lo, hi), -3)
    allowances = round(basic * rng.uniform(0.10, 0.30), -3)
    status = rng.choices(["Active", "On Leave", "Terminated"], weights=[86, 9, 5])[0]
    return Employee(name=name, department=dept, designation=designation,
                    basic=basic, allowances=int(allowances), status=status)


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--count", type=int, default=120, help="total employees wanted (default 120)")
    ap.add_argument("--seed", type=int, default=2026, help="random seed (default 2026)")
    ap.add_argument("--reset", action="store_true", help="delete all employees and payslips first")
    args = ap.parse_args()
    if not 1 <= args.count <= 5000:
        ap.error("--count must be between 1 and 5000")

    init_db()
    with SessionLocal() as db:
        if args.reset:
            db.execute(delete(Payslip))
            db.execute(delete(Employee))
            db.commit()
        existing = db.scalar(select(func.count(Employee.id)))
        missing = args.count - existing
        if missing <= 0:
            print(f"Already {existing} employees, nothing to add.")
            return
        used = set(db.scalars(select(Employee.name)))
        rng = random.Random(args.seed)
        db.add_all(make_employee(rng, used) for _ in range(missing))
        db.commit()
        total = db.scalar(select(func.count(Employee.id)))
        by_status = dict(db.execute(select(Employee.status, func.count()).group_by(Employee.status)).all())
        print(f"Added {missing} employees, {total} total. By status: {by_status}")


if __name__ == "__main__":
    main()
