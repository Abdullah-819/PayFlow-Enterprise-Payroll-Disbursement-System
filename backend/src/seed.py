from sqlalchemy import select

from src.models.employee import Employee

SEED = [
    ("Ayesha Khan", "Engineering", "Senior Developer", 180000, 40000, "Active"),
    ("Bilal Ahmed", "Finance", "Accountant", 120000, 25000, "Active"),
    ("Hira Malik", "HR", "HR Manager", 150000, 30000, "Active"),
    ("Usman Tariq", "Engineering", "Developer", 110000, 20000, "On Leave"),
    ("Sana Iqbal", "Operations", "Coordinator", 90000, 15000, "Active"),
    ("Hamza Raza", "Finance", "Analyst", 100000, 18000, "Active"),
    ("Zainab Ali", "Engineering", "QA Engineer", 95000, 16000, "Terminated"),
]


def seed_if_empty(db) -> int:
    if db.scalar(select(Employee.id).limit(1)):
        return 0
    for n, d, g, b, a, s in SEED:
        db.add(Employee(name=n, department=d, designation=g, basic=b, allowances=a, status=s))
    db.commit()
    return len(SEED)
