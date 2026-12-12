const DashboardPage = {
  async render() {
    const emps = await apiOrMock('/employees', MOCK.employees);
    const active = emps.filter(e => e.status === 'Active');
    const totals = active.map(calcPayroll);
    const sum = k => totals.reduce((a, t) => a + t[k], 0);
    const byDept = {};
    active.forEach(e => { byDept[e.department] = (byDept[e.department] || 0) + calcPayroll(e).net; });
    const max = Math.max(...Object.values(byDept), 1);
    const bars = Object.entries(byDept).sort((a, b) => b[1] - a[1]).map(([d, v]) => `
      <div class="bar-row"><span>${UI.esc(d)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${(v / max * 100).toFixed(0)}%"></div></div>
        <span class="v">${UI.money(v)}</span></div>`).join('');
    return `
      ${UI.header('Dashboard', 'Overview of this month\'s payroll')}
      <div class="grid">
        ${UI.stat('Total employees', emps.length, 'employees', 'indigo')}
        ${UI.stat('Active employees', active.length, 'check', 'green')}
        ${UI.stat('Gross payroll', UI.money(sum('gross')), 'money', 'sky')}
        ${UI.stat('Total deductions', UI.money(sum('deductions')), 'minus', 'amber')}
        ${UI.stat('Net disbursement', UI.money(sum('net')), 'send', 'rose')}
      </div>
      <div class="card"><h2>Net payroll by department</h2><div class="bars">${bars}</div></div>`;
  },
};
