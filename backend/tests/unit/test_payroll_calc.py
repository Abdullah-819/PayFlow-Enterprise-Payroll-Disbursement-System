import pytest

from src.services.payroll import calculate


@pytest.mark.parametrize("basic,allow,tax,pf,net", [
    (50000, 0, 0, 2500, 47500),                # below first slab
    (100000, 0, 0, 5000, 95000),               # boundary: still tax-free
    (120000, 30000, 7500, 6000, 136500),       # 150k gross -> 15% of 50k
    (180000, 40000, 19000, 9000, 192000),      # 220k gross -> 15k + 20% of 20k
    (100000, 100000, 15000, 5000, 180000),     # 200k boundary
])
def test_breakdown(basic, allow, tax, pf, net):
    b = calculate(basic, allow)
    assert (b.tax, b.pf, b.net) == (tax, pf, net)
    assert b.gross == basic + allow
    assert b.deductions == tax + pf
    assert b.net == b.gross - b.deductions


def test_tax_never_decreases_with_gross():
    taxes = [calculate(g, 0).tax for g in range(0, 400_001, 5_000)]
    assert taxes == sorted(taxes)
