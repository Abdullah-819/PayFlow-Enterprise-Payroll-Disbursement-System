const PayrollPage = {
  stages: [
    { name: 'Draft', icon: 'payslips', sub: 'Run created', action: '' },
    { name: 'Calculated', icon: 'calc', sub: 'Gross to net', action: 'Run calculation' },
    { name: 'HR Review', icon: 'eye', sub: 'Verification', action: 'Submit to HR review' },
    { name: 'Finance Approval', icon: 'shield', sub: 'Funds check', action: 'Request finance approval' },
    { name: 'Disbursed', icon: 'send', sub: 'Bank transfers', action: 'Disburse payments' },
  ],
  token: 0,

  async render() {
    const emps = await apiOrMock('/employees', MOCK.employees);
    this.token++;
    this.rows = emps.filter(e => e.status === 'Active').map(e => ({ ...e, ...calcPayroll(e), pay: 'Pending' }));
    this.completed = 1; // stages 0..completed-1 are done
    this.busy = false;
    this.disb = false;
    this.paidCount = 0;
    this.paidAmount = 0;
    const tile = (id, label, icon, tint) => `<div class="card stat"><div class="stat-icon ${tint}">${UI.icon(icon)}</div>
      <div><div class="stat-label">${label}</div><div class="stat-value" id="${id}">&mdash;</div></div></div>`;
    return `
      ${UI.header('Payroll Run', 'Calculate, approve and disburse this month\'s salaries')}
      <div class="card pipeline-card">
        <div class="pl-head"><h2>Payroll pipeline</h2><span class="muted" id="pl-state"></span></div>
        <div class="pipeline">
          <div class="pl-track"><div class="pl-fill" id="pl-fill"></div></div>
          ${this.stages.map((s, i) => `
            <div class="pl-node" id="pl-n${i}">
              <div class="pl-dot"><span class="pl-ring"></span>${UI.icon(s.icon)}<span class="pl-check">${UI.icon('check')}</span></div>
              <div class="pl-name">${s.name}</div><div class="pl-sub" id="pl-s${i}">${s.sub}</div>
            </div>`).join('')}
        </div>
        <div class="overall">
          <div class="overall-top"><span>Overall progress</span><b id="ov-pct">0%</b></div>
          <div class="progress"><div class="progress-bar" id="ov-bar"></div></div>
        </div>
      </div>
      <div class="grid">
        ${tile('t-gross', 'Gross payroll', 'money', 'sky')}
        ${tile('t-ded', 'Total deductions', 'minus', 'amber')}
        ${tile('t-net', 'Net payable', 'send', 'indigo')}
        ${tile('t-paid', 'Disbursed so far', 'check', 'green')}
      </div>
      <div class="split">
        <div class="card">
          <div class="run-actions">
            <button id="adv"></button>
            <button id="reset" class="secondary">${UI.icon('reset').replace('<svg', '<svg width="15" height="15" style="vertical-align:-2px;margin-right:.35rem;stroke:currentColor"')}New run</button>
            <span class="msg" id="run-msg"></span>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Employee</th><th class="num">Gross</th><th class="num">Tax</th><th class="num">PF</th><th class="num">Net</th><th>Payment</th></tr></thead>
            <tbody>${this.rows.map((r, i) => `
              <tr id="r${i}"><td><div class="person">${UI.avatar(r.name)}${UI.esc(r.name)}</div></td>
              <td class="num" id="g${i}">&mdash;</td><td class="num" id="x${i}">&mdash;</td><td class="num" id="f${i}">&mdash;</td><td class="num" id="n${i}">&mdash;</td>
              <td><span id="pb${i}">${UI.statusBadge('Pending')}</span><div class="mini"><div class="mini-bar" id="rb${i}"></div></div></td></tr>`).join('')}
            </tbody>
          </table></div>
        </div>
        <div class="card"><h2>Activity timeline</h2><div class="timeline" id="timeline"></div></div>
      </div>`;
  },

  // ---------- helpers ----------
  $(id) { return document.getElementById(id); },
  wait(ms) {
    const t = this.token;
    return new Promise(r => setTimeout(() => r(t === this.token && !!this.$('pl-fill')), ms));
  },
  tween(id, from, to, ms = 800, fmt = UI.money) {
    const el = this.$(id);
    if (!el) return;
    let t0 = null, done = false;
    const step = now => {
      if (done) return;
      if (t0 === null) t0 = now;
      const p = Math.max(0, Math.min(1, (now - t0) / ms));
      el.textContent = fmt(Math.round(from + (to - from) * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { done = true; if (el.isConnected) el.textContent = fmt(to); }, ms + 80); // guarantees the final value
  },
  log(text, kind = 'info') {
    const box = this.$('timeline');
    if (!box) return;
    const el = document.createElement('div');
    el.className = 'tl-item ' + kind;
    el.innerHTML = `<span class="tl-dot"></span><div><div class="tl-text">${UI.esc(text)}</div><div class="tl-time">${new Date().toLocaleTimeString('en-GB')}</div></div>`;
    box.prepend(el);
  },
  setPay(i, status) {
    const el = this.$('pb' + i);
    if (!el) return;
    this.rows[i].pay = status;
    el.innerHTML = UI.statusBadge(status);
    el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
  },
  setBar(i, pct) { const b = this.$('rb' + i); if (b) b.style.width = pct + '%'; },

  draw() {
    if (!this.$('pl-fill')) return;
    this.stages.forEach((s, i) => {
      const n = this.$('pl-n' + i);
      const done = i < this.completed;
      const working = this.busy && i === this.completed;
      n.className = 'pl-node' + (done ? ' done' : '') + (working ? ' working' : '') + (!this.busy && i === this.completed ? ' next' : '');
      this.$('pl-s' + i).textContent = done ? 'Completed' : working ? 'In progress...' : s.sub;
    });
    const reach = this.busy ? this.completed : this.completed - 1;
    this.$('pl-fill').style.width = (Math.min(reach, 4) / 4 * 100) + '%';
    const frac = this.disb ? this.paidCount / this.rows.length : 0;
    const pct = Math.round(Math.min(4, (this.completed - 1) + frac) / 4 * 100);
    this.$('ov-pct').textContent = pct + '%';
    this.$('ov-bar').style.width = pct + '%';
    this.$('ov-bar').classList.toggle('busy', this.busy);
    const finished = this.completed >= 5;
    const btn = this.$('adv');
    btn.disabled = this.busy || finished;
    btn.innerHTML = this.busy ? '<span class="btn-spin"></span>Working...' : finished ? 'Run complete' : this.stages[this.completed].action;
    this.$('pl-state').textContent = this.busy ? 'Processing: ' + this.stages[this.completed].name
      : finished ? 'All payments disbursed' : 'Next step: ' + this.stages[this.completed].name;
  },

  // ---------- stage actions ----------
  async runCalculation() {
    this.log(`Calculation started for ${this.rows.length} employees`);
    for (let i = 0; i < this.rows.length; i++) {
      if (!await this.wait(300)) return false;
      const r = this.rows[i];
      this.tween('g' + i, 0, r.gross, 600); this.tween('x' + i, 0, r.tax, 600);
      this.tween('f' + i, 0, r.pf, 600); this.tween('n' + i, 0, r.net, 600);
      const tr = this.$('r' + i); tr.classList.remove('flash'); void tr.offsetWidth; tr.classList.add('flash');
      this.log(`Calculated payslip for ${r.name}`);
    }
    const sum = k => this.rows.reduce((a, r) => a + r[k], 0);
    this.tween('t-gross', 0, sum('gross'), 1000); this.tween('t-ded', 0, sum('deductions'), 1000);
    this.tween('t-net', 0, sum('net'), 1000); this.$('t-paid').textContent = UI.money(0);
    this.log('Calculation complete', 'ok');
    return true;
  },
  async runReview(startMsg, doneMsg) {
    this.log(startMsg);
    if (!await this.wait(1500)) return false;
    this.log(doneMsg, 'ok');
    return true;
  },
  async runDisbursement() {
    this.disb = true;
    this.log('Disbursement started', 'warn');
    for (let i = 0; i < this.rows.length; i++) {
      const r = this.rows[i];
      this.setPay(i, 'Processing');
      for (let p = 0; p <= 100; p += 10) {
        this.setBar(i, p);
        if (!await this.wait(70)) return false;
      }
      this.setPay(i, 'Paid');
      this.paidCount++; this.paidAmount += r.net;
      this.tween('t-paid', this.paidAmount - r.net, this.paidAmount, 500);
      this.log(`Paid ${UI.money(r.net)} to ${r.name}`, 'ok');
      this.draw();
    }
    this.log('All payments disbursed', 'ok');
    return true;
  },

  async advance() {
    if (this.busy || this.completed >= 5) return;
    const t = this.token;
    const idx = this.completed;
    this.busy = true;
    this.draw();
    let ok = true;
    if (idx === 1) ok = await this.runCalculation();
    else if (idx === 2) ok = await this.runReview('Payroll sent to HR for review', 'HR approved the payroll');
    else if (idx === 3) ok = await this.runReview('Finance verifying available funds', 'Finance approved the payroll');
    else if (idx === 4) ok = await this.runDisbursement();
    if (!ok || t !== this.token) return;
    this.completed++;
    this.busy = false;
    this.draw();
    this.$('run-msg').textContent = this.completed >= 5
      ? `Disbursed ${UI.money(this.paidAmount)} to ${this.rows.length} employees`
      : '';
  },

  mount() {
    this.$('adv').addEventListener('click', () => this.advance());
    this.$('reset').addEventListener('click', () => renderRoute());
    this.log(`Payroll run created for ${this.rows.length} active employees`);
    this.draw();
  },
};
