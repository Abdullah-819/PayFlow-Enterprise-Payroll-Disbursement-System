const DashboardPage = {
  async render() {
    const emps = await apiOrMock('/employees', MOCK.employees);
    const active = emps.filter(e => e.status === 'Active');
    const totals = active.map(calcPayroll);
    const sum = k => totals.reduce((a, t) => a + t[k], 0);
    const byDept = {};
    active.forEach(e => { byDept[e.department] = (byDept[e.department] || 0) + calcPayroll(e).net; });
    const max = Math.max(...Object.values(byDept), 1);
    const bars = Object.entries(byDept).map(([d, v]) => `
      <tr><td>${UI.esc(d)}</td>
      <td style="width:60%"><div style="background:var(--accent);height:14px;border-radius:4px;width:${(v / max * 100).toFixed(0)}%"></div></td>
      <td class="num">${UI.money(v)}</td></tr>`).join('');
    return `
      <h1>Dashboard</h1>
      <div class="grid">
        ${UI.stat('Total employees', emps.length)}
        ${UI.stat('Active employees', active.length)}
        ${UI.stat('Gross payroll', UI.money(sum('gross')))}
        ${UI.stat('Total deductions', UI.money(sum('deductions')))}
        ${UI.stat('Net disbursement', UI.money(sum('net')))}
      </div>
      <div class="card"><h2>Net payroll by department</h2><table><tbody>${bars}</tbody></table></div>`;
  },
};
