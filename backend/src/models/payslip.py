from sqlalchemy import ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from src.db import Base


class Payslip(Base):
    __tablename__ = "payslips"
    __table_args__ = (UniqueConstraint("employee_id", "period"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    employee_id: Mapped[int] = mapped_column(ForeignKey("employees.id"))
    period: Mapped[str] = mapped_column(String(7))  # YYYY-MM
    basic: Mapped[int] = mapped_column(Integer)
    allowances: Mapped[int] = mapped_column(Integer)
    gross: Mapped[int] = mapped_column(Integer)
    tax: Mapped[int] = mapped_column(Integer)
    pf: Mapped[int] = mapped_column(Integer)
    deductions: Mapped[int] = mapped_column(Integer)
    net: Mapped[int] = mapped_column(Integer)
    status: Mapped[str] = mapped_column(String(20), default="Generated")
