const PayslipsPage = {
  employees: [],
  async render() {
    this.employees = await apiOrMock('/employees', MOCK.employees);
    const opts = this.employees.filter(e => e.status !== 'Terminated')
      .map(e => `<option value="${e.id}">${UI.esc(e.name)}</option>`).join('');
    return `
      ${UI.header('Payslips', 'View and print an employee payslip')}
      <div class="bento">
        <div class="card payslip c7 r3" id="slip"></div>
        <div class="card c5 tile-flex">
          <div class="tile-title"><h2>Select employee</h2></div>
          <div class="toolbar" style="margin:0">
            <select id="slip-emp" style="flex:1;min-width:0">${opts}</select>
            <button id="slip-print" class="secondary">Print</button>
          </div>
          <p class="stat-sub" style="margin:.9rem 0 0" id="slip-meta"></p>
        </div>
        <div class="card hero c5" id="slip-hero"></div>
        <div class="card c5 tile-flex"><div class="tile-title"><h2>Where the money goes</h2></div><div id="slip-donut"></div></div>
      </div>`;
  },
  mount() {
    const draw = () => {
      const e = this.employees.find(x => x.id === Number(document.getElementById('slip-emp').value));
      if (!e) return;
      const c = calcPayroll(e);
      const month = new Date().toLocaleString('en', { month: 'long', year: 'numeric' });
      const row = (l, v, cls = '') => `<div class="row ${cls}"><span>${l}</span><span>${UI.money(v)}</span></div>`;
      document.getElementById('slip').innerHTML = `
        <div class="payslip-head"><h2>${UI.esc(e.name)}</h2>
          <p>${UI.esc(e.designation)} &middot; ${UI.esc(e.department)} &middot; ${month}</p></div>
        <div class="payslip-body">
          <div class="sect">Earnings</div>
          ${row('Basic salary', e.basic)}${row('Allowances', e.allowances)}${row('Gross pay', c.gross, 'total')}
          <div class="sect">Deductions</div>
          ${row('Income tax', c.tax)}${row('Provident fund', c.pf)}${row('Total deductions', c.deductions, 'total')}
          ${row('Net pay', c.net, 'total net')}
        </div>`;
      document.getElementById('slip-meta').textContent = `${e.designation}, ${e.department}. Status: ${e.status}.`;
      const takeHome = (c.net / c.gross * 100).toFixed(1);
      document.getElementById('slip-hero').innerHTML = `
        <div><div class="stat-label">Net take-home pay</div><div class="big">${UI.money(c.net)}</div>
        <div class="stat-sub">${takeHome}% of gross pay for ${month}</div></div>
        <div><div class="stack"><i style="width:${takeHome}%;background:var(--hero-a)"></i></div>
        <div class="legend"><span style="--c:var(--hero-a)">Take-home ${takeHome}%</span><span style="--c:var(--hero-b)">Deducted ${(100 - takeHome).toFixed(1)}%</span></div></div>`;
      const parts = [['Net pay', c.net, '#0FA4AF'], ['Income tax', c.tax, '#964734'], ['Provident fund', c.pf, '#a5a5f5']];
      let acc = 0;
      const stops = parts.map(([, v, col]) => { const n = v / c.gross * 100; const s = `${col} ${acc}% ${acc + n}%`; acc += n; return s; }).join(', ');
      document.getElementById('slip-donut').innerHTML = `
        <div class="donut-wrap"><div class="donut" data-center="${Math.round(takeHome)}%" style="background:conic-gradient(${stops})"></div>
        <div class="legend">${parts.map(([l, v, col]) => `<span style="--c:${col}">${l} <b style="color:var(--ink)">${UI.money(v)}</b></span>`).join('')}</div></div>`;
    };
    document.getElementById('slip-emp').addEventListener('change', draw);
    document.getElementById('slip-print').addEventListener('click', () => window.print());
    draw();
  },
};
