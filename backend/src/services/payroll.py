"""Salary, tax and deduction calculation (pure functions, no I/O)."""
from dataclasses import dataclass

PF_RATE = 0.05  # provident fund, on basic salary
# (upper bound of gross, rate, fixed amount added) - simplified monthly slabs.
SLABS = ((100_000, 0.0, 0), (200_000, 0.15, 0), (float("inf"), 0.20, 15_000))
LOWER = {100_000: 0, 200_000: 100_000, float("inf"): 200_000}


@dataclass(frozen=True)
class Breakdown:
    basic: int
    allowances: int
    gross: int
    tax: int
    pf: int
    deductions: int
    net: int


def calc_tax(gross: int) -> int:
    for upper, rate, fixed in SLABS:
        if gross <= upper:
            return round((gross - LOWER[upper]) * rate + fixed) if rate else 0
    return 0


def calculate(basic: int, allowances: int) -> Breakdown:
    gross = basic + allowances
    tax = calc_tax(gross)
    pf = round(basic * PF_RATE)
    deductions = tax + pf
    return Breakdown(basic, allowances, gross, tax, pf, deductions, gross - deductions)
