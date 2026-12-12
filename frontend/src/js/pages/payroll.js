const PayrollPage = {
  stages: ['Draft', 'Calculated', 'HR Review', 'Finance Approval', 'Disbursed'],
  stage: 0,
  rows: [],
  async render() {
    const emps = await apiOrMock('/employees', MOCK.employees);
    this.rows = emps.filter(e => e.status === 'Active').map(e => ({ ...e, ...calcPayroll(e), pay: 'Pending' }));
    this.stage = 0;
    return `
      ${UI.header('Payroll Run', 'Calculate, approve and disburse this month\'s salaries')}
      ${UI.note('Demo workflow with sample data. Disbursement will be driven by the backend scheduler and thread pool.')}
      <div class="steps" id="steps"></div>
      <div class="card"><div class="toolbar"><button id="next-stage"></button><span class="muted" id="run-msg"></span></div>
      <div class="table-wrap"><table>
        <thead><tr><th>Employee</th><th class="num">Gross</th><th class="num">Tax</th><th class="num">PF</th><th class="num">Net</th><th>Payment</th></tr></thead>
        <tbody id="run-body"></tbody>
      </table></div></div>`;
  },
  mount() {
    const draw = () => {
      document.getElementById('steps').innerHTML = this.stages.map((s, i) =>
        `<div class="step ${i < this.stage ? 'done' : i === this.stage ? 'current' : ''}" data-n="${i + 1}">${UI.esc(s)}</div>`).join('');
      const last = this.stage === this.stages.length - 1;
      const btn = document.getElementById('next-stage');
      btn.textContent = last ? 'Run complete' : 'Advance to ' + this.stages[this.stage + 1];
      btn.disabled = last;
      const calculated = this.stage >= 1;
      document.getElementById('run-body').innerHTML = this.rows.map(r => `
        <tr><td><div class="person">${UI.avatar(r.name)}${UI.esc(r.name)}</div></td>
        <td class="num">${calculated ? UI.money(r.gross) : '-'}</td>
        <td class="num">${calculated ? UI.money(r.tax) : '-'}</td>
        <td class="num">${calculated ? UI.money(r.pf) : '-'}</td>
        <td class="num">${calculated ? UI.money(r.net) : '-'}</td>
        <td>${UI.statusBadge(r.pay)}</td></tr>`).join('');
    };
    document.getElementById('next-stage').addEventListener('click', async () => {
      this.stage++;
      if (this.stage === this.stages.length - 1) {
        document.getElementById('run-msg').textContent = 'Disbursing...';
        for (const r of this.rows) {
          r.pay = 'Processing'; draw();
          await new Promise(res => setTimeout(res, 250));
          r.pay = 'Paid'; draw();
        }
        const total = this.rows.reduce((a, r) => a + r.net, 0);
        document.getElementById('run-msg').textContent = 'Disbursed ' + UI.money(total) + ' to ' + this.rows.length + ' employees';
      }
      draw();
    });
    draw();
  },
};
