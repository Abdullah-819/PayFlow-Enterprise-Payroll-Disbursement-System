from sqlalchemy import Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from src.db import Base

STATUSES = ("Active", "On Leave", "Terminated")


class Employee(Base):
    __tablename__ = "employees"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(String(120))
    department: Mapped[str] = mapped_column(String(80))
    designation: Mapped[str] = mapped_column(String(80))
    basic: Mapped[int] = mapped_column(Integer)
    allowances: Mapped[int] = mapped_column(Integer, default=0)
    status: Mapped[str] = mapped_column(String(20), default="Active")
