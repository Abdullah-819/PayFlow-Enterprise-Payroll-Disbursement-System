const PayslipsPage = {
  employees: [],
  async render() {
    this.employees = await apiOrMock('/employees', MOCK.employees);
    const opts = this.employees.filter(e => e.status !== 'Terminated')
      .map(e => `<option value="${e.id}">${UI.esc(e.name)}</option>`).join('');
    return `
      ${UI.header('Payslips', 'View and print an employee payslip')}
      <div class="toolbar">
        <select id="slip-emp">${opts}</select>
        <button id="slip-print" class="secondary">Print</button>
      </div>
      <div class="card payslip" id="slip"></div>`;
  },
  mount() {
    const draw = () => {
      const e = this.employees.find(x => x.id === Number(document.getElementById('slip-emp').value));
      if (!e) return;
      const c = calcPayroll(e);
      const row = (l, v, cls = '') => `<div class="row ${cls}"><span>${l}</span><span>${UI.money(v)}</span></div>`;
      document.getElementById('slip').innerHTML = `
        <div class="payslip-head"><h2>${UI.esc(e.name)}</h2>
          <p>${UI.esc(e.designation)} &middot; ${UI.esc(e.department)} &middot; ${new Date().toLocaleString('en', { month: 'long', year: 'numeric' })}</p></div>
        <div class="payslip-body">
          <div class="sect">Earnings</div>
          ${row('Basic salary', e.basic)}${row('Allowances', e.allowances)}${row('Gross pay', c.gross, 'total')}
          <div class="sect">Deductions</div>
          ${row('Income tax', c.tax)}${row('Provident fund', c.pf)}${row('Total deductions', c.deductions, 'total')}
          ${row('Net pay', c.net, 'total net')}
        </div>`;
    };
    document.getElementById('slip-emp').addEventListener('change', draw);
    document.getElementById('slip-print').addEventListener('click', () => window.print());
    draw();
  },
};
