const DashboardPage = {
  async render() {
    const emps = await apiOrMock('/employees', MOCK.employees);
    const active = emps.filter(e => e.status === 'Active');
    const calc = active.map(e => ({ e, ...calcPayroll(e) }));
    const sum = k => calc.reduce((a, c) => a + c[k], 0);
    const gross = sum('gross'), net = sum('net'), tax = sum('tax'), pf = sum('pf');

    const byDept = {};
    calc.forEach(c => { byDept[c.e.department] = (byDept[c.e.department] || 0) + c.net; });
    const max = Math.max(...Object.values(byDept), 1);
    const bars = Object.entries(byDept).sort((a, b) => b[1] - a[1]).map(([d, v]) => `
      <div class="bar-row"><span>${UI.esc(d)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${(v / max * 100).toFixed(0)}%"></div></div>
        <span class="v">${UI.money(v)}</span></div>`).join('');

    const statuses = [['Active', '#059669'], ['On Leave', '#f59e0b'], ['Terminated', '#dc2626']];
    let acc = 0;
    const stops = statuses.map(([name, color]) => {
      const n = emps.filter(e => e.status === name).length / emps.length * 100;
      const seg = `${color} ${acc}% ${acc + n}%`; acc += n; return seg;
    }).join(', ');
    const legend = statuses.map(([name, color]) =>
      `<span style="--c:${color}">${name} <b style="color:var(--ink)">${emps.filter(e => e.status === name).length}</b></span>`).join('');

    const top = [...calc].sort((a, b) => b.net - a.net).slice(0, 3).map(c => `
      <div class="rank-row">${UI.avatar(c.e.name)}
        <div class="grow">${UI.esc(c.e.name)}<small>${UI.esc(c.e.designation)}</small></div>
        <span class="amt">${UI.money(c.net)}</span></div>`).join('');

    const pct = v => (v / gross * 100).toFixed(1) + '%';
    return `
      ${UI.header('Dashboard', 'Overview of this month\'s payroll')}
      <div class="bento">
        <div class="card hero c6 r2">
          <div>
            <div class="stat-label">Net disbursement</div>
            <div class="big">${UI.money(net)}</div>
            <div class="stat-sub">to ${active.length} active employees this month</div>
          </div>
          <div>
            <div class="stack"><i style="width:${pct(net)};background:#fff"></i><i style="width:${pct(tax)};background:#fbbf24"></i><i style="width:${pct(pf)};background:#38bdf8"></i></div>
            <div class="legend"><span style="--c:#fff">Net pay ${UI.money(net)}</span><span style="--c:#fbbf24">Tax ${UI.money(tax)}</span><span style="--c:#38bdf8">Provident fund ${UI.money(pf)}</span></div>
          </div>
        </div>
        ${UI.stat('Total employees', emps.length, 'employees', 'indigo', 'across ' + new Set(emps.map(e => e.department)).size + ' departments')}
        ${UI.stat('Active employees', active.length, 'check', 'green', emps.length - active.length + ' not on payroll')}
        ${UI.stat('Gross payroll', UI.money(gross), 'money', 'sky', 'before deductions')}
        ${UI.stat('Total deductions', UI.money(sum('deductions')), 'minus', 'amber', 'tax + provident fund')}
        <div class="card c7 r2 tile-flex"><div class="tile-title"><h2>Net payroll by department</h2></div><div class="bars">${bars}</div></div>
        <div class="card c5"><div class="tile-title"><h2>Workforce status</h2></div>
          <div class="donut-wrap"><div class="donut" data-center="${emps.length}" style="background:conic-gradient(${stops})"></div><div class="legend">${legend}</div></div></div>
        <div class="card c5"><div class="tile-title"><h2>Top earners</h2></div><div class="rank">${top}</div></div>
      </div>`;
  },
};
