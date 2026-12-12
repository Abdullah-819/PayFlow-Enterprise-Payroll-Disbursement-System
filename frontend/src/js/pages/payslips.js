const PayslipsPage = {
  employees: [],
  async render() {
    this.employees = await apiOrMock('/employees', MOCK.employees);
    const opts = this.employees.filter(e => e.status !== 'Terminated')
      .map(e => `<option value="${e.id}">${UI.esc(e.name)}</option>`).join('');
    return `
      <h1>Payslips</h1>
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
        <h2>Payslip - ${new Date().toLocaleString('en', { month: 'long', year: 'numeric' })}</h2>
        <p class="muted">${UI.esc(e.name)} &middot; ${UI.esc(e.designation)} &middot; ${UI.esc(e.department)}</p>
        ${row('Basic salary', e.basic)}${row('Allowances', e.allowances)}${row('Gross pay', c.gross, 'total')}
        ${row('Income tax', c.tax)}${row('Provident fund', c.pf)}${row('Net pay', c.net, 'total')}`;
    };
    document.getElementById('slip-emp').addEventListener('change', draw);
    document.getElementById('slip-print').addEventListener('click', () => window.print());
    draw();
  },
};
