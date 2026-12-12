const DashboardPage = {
  // Hero tile: the company's actual account balance, driven by the Budget store.
  balanceHero(netPerRun) {
    if (!Budget.isSet()) {
      return `<div class="card hero c6 r2">
        <div><div class="stat-label">Company account balance</div><div class="big">Not set</div>
        <div class="stat-sub">Set your company budget to track salary payments against the real balance.</div></div>
        <div><a class="hero-btn" href="#/budget">Set company budget</a></div></div>`;
    }
    const s = Budget.state(), t = Budget.totals();
    const remain = Math.max(0, Math.min(100, t.funded ? s.balance / t.funded * 100 : 0));
    const runs = netPerRun ? (s.balance / netPerRun).toFixed(1) : '-';
    return `<div class="card hero c6 r2">
      <div>
        <div class="hero-top"><span class="stat-label">Company account balance</span><a class="hero-link" href="#/budget">Manage budget</a></div>
        <div class="big">${UI.money(s.balance)}</div>
        <div class="stat-sub">covers ${runs} payroll runs of ${UI.money(netPerRun)}</div>
      </div>
      <div>
        <div class="stack"><i style="width:${remain}%;background:var(--hero-a)"></i><i style="width:${100 - remain}%;background:var(--hero-b)"></i></div>
        <div class="legend"><span style="--c:var(--hero-a)">Available ${UI.money(s.balance)}</span><span style="--c:var(--hero-b)">Deducted ${UI.money(t.deducted)}</span><span style="--c:var(--hero-c)">Funded ${UI.money(t.funded)}</span></div>
      </div>
    </div>`;
  },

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

    return `
      ${UI.header('Dashboard', 'Overview of this month\'s payroll')}
      <div class="bento">
        ${this.balanceHero(net)}
        ${UI.stat('Net disbursement', UI.money(net), 'send', 'orchid', 'tax ' + UI.money(tax) + ' + PF ' + UI.money(pf) + ' withheld')}
        ${UI.stat('Active employees', active.length, 'check', 'green', emps.length + ' total, ' + (emps.length - active.length) + ' not on payroll')}
        ${UI.stat('Gross payroll', UI.money(gross), 'money', 'sky', 'before deductions')}
        ${UI.stat('Total deductions', UI.money(sum('deductions')), 'minus', 'amber', 'tax + provident fund')}
        <div class="card c7 r2 tile-flex"><div class="tile-title"><h2>Net payroll by department</h2></div><div class="bars">${bars}</div></div>
        <div class="card c5"><div class="tile-title"><h2>Workforce status</h2></div>
          <div class="donut-wrap"><div class="donut" data-center="${emps.length}" style="background:conic-gradient(${stops})"></div><div class="legend">${legend}</div></div></div>
        <div class="card c5"><div class="tile-title"><h2>Top earners</h2></div><div class="rank">${top}</div></div>
      </div>`;
  },
};
