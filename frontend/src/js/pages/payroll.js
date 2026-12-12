const PayrollPage = {
  stages: [
    { name: 'Draft', icon: 'payslips', sub: 'Run created', action: '' },
    { name: 'Calculated', icon: 'calc', sub: 'Gross to net', action: 'Run calculation' },
    { name: 'HR Review', icon: 'eye', sub: 'Verification', action: 'Submit to HR review' },
    { name: 'Finance Approval', icon: 'shield', sub: 'Funds check', action: 'Request finance approval' },
    { name: 'Disbursed', icon: 'send', sub: 'Bank transfers', action: 'Disburse payments' },
  ],
  token: 0,
  WORKERS: 3,

  async render() {
    const emps = await apiOrMock('/employees', MOCK.employees);
    this.token++;
    this.rows = emps.filter(e => e.status === 'Active').map(e => ({ ...e, ...calcPayroll(e), pay: 'Pending' }));
    this.completed = 1; // stages 0..completed-1 are done
    this.busy = false;
    this.disb = false;
    this.paidCount = 0;
    this.paidAmount = 0;
    this.startBalance = Budget.balance(); // the real company budget, not a demo number
    this.balance = this.startBalance;
    this.queue = [];
    this.locked = false;
    return `
      ${UI.header('Payroll Run', 'Calculate, approve and disburse this month\'s salaries')}
      ${Budget.isSet() ? '' : '<div class="note warn">' + UI.icon('info') + '<span>The company budget is not set, so salaries have nothing to be paid from.<a href="#/budget">Set the budget</a></span></div>'}
      <div class="bento">
      <div class="card pipeline-card c12">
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
      ${UI.stat('Gross payroll', '\u2014', 'money', 'sky', 'before deductions', 'c3', 't-gross')}
      ${UI.stat('Total deductions', '\u2014', 'minus', 'amber', 'tax + provident fund', 'c3', 't-ded')}
      ${UI.stat('Net payable', '\u2014', 'send', 'indigo', 'to be disbursed', 'c3', 't-net')}
      ${UI.stat('Disbursed so far', '\u2014', 'check', 'green', 'paid by the worker pool', 'c3', 't-paid')}
      <div class="card pool c8" id="pool">
        <div class="pool-head">
          <h2>Worker pool <span class="muted" style="font-weight:400">&middot; ${this.WORKERS} threads processing payments in parallel</span></h2>
          <div class="pool-meta">
            <span class="lock-chip free" id="lock-chip">${UI.icon('lock')}<span id="lock-text">Mutex: free</span></span>
            <span class="muted">Queue: <b id="q-count" style="color:var(--ink)">${this.rows.length}</b></span>
          </div>
        </div>
        <div class="lanes">
          ${Array.from({ length: this.WORKERS }, (_, w) => `
            <div class="lane idle" id="ln${w}">
              <div class="lane-top"><b>Worker ${w + 1}</b><span class="lane-task" id="lt${w}">Idle</span></div>
              <div class="progress thin"><div class="progress-bar" id="lb${w}"></div></div>
            </div>`).join('')}
        </div>
        <div class="balance">
          <div class="overall-top"><span>Company account balance (shared resource)</span><b id="bal">${UI.money(this.startBalance)}</b></div>
          <div class="progress"><div class="progress-bar bal-bar" id="bal-bar" style="width:100%"></div></div>
        </div>
      </div>
      <div class="card tl-tile c4 r2"><div class="tile-title"><h2>Activity timeline</h2></div><div class="timeline" id="timeline"></div></div>
        <div class="card c8">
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
    const noBudget = !Budget.isSet();
    btn.disabled = this.busy || finished || noBudget;
    btn.innerHTML = this.busy ? '<span class="btn-spin"></span>Working...' : finished ? 'Run complete' : noBudget ? 'Set budget first' : this.stages[this.completed].action;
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
  setLane(w, text, state) {
    const l = this.$('ln' + w);
    if (!l) return;
    l.className = 'lane ' + state;
    this.$('lt' + w).textContent = text;
  },
  setLaneBar(w, pct) { const b = this.$('lb' + w); if (b) b.style.width = pct + '%'; },
  setLock(w) {
    const chip = this.$('lock-chip');
    if (!chip) return;
    chip.className = 'lock-chip ' + (w === null ? 'free' : 'held');
    this.$('lock-text').textContent = w === null ? 'Mutex: free' : 'Mutex: held by Worker ' + (w + 1);
  },
  setQueue() { const q = this.$('q-count'); if (q) q.textContent = this.queue.length; },

  // One worker thread: take a job, "process" it, then enter the critical section to update the shared balance.
  async worker(w) {
    while (this.queue.length) {
      const i = this.queue.shift();
      this.setQueue();
      const r = this.rows[i];
      this.setLane(w, r.name, 'active');
      this.setPay(i, 'Processing');
      const steps = Math.round((900 + Math.random() * 900) / 60);
      for (let s = 1; s <= steps; s++) {
        const pct = s / steps * 100;
        this.setBar(i, pct); this.setLaneBar(w, pct);
        if (!await this.wait(60)) return false;
      }
      // ---- critical section: only one worker may update the balance at a time ----
      if (this.locked) {
        this.setLane(w, r.name + ' - waiting for lock', 'waiting');
        this.log(`Worker ${w + 1} blocked: balance mutex is held`, 'warn');
        while (this.locked) { if (!await this.wait(40)) return false; }
      }
      this.locked = true;
      this.setLock(w);
      this.setLane(w, r.name + ' - updating balance', 'locked');
      if (!await this.wait(450)) return false;
      const before = this.balance;
      Budget.pay(r.name, r.net); // real deduction: recorded in the Budget ledger and shown on the Dashboard
      this.balance = Budget.balance();
      this.tween('bal', before, this.balance, 400);
      this.$('bal-bar').style.width = (this.startBalance ? Math.max(0, this.balance / this.startBalance * 100) : 0) + '%';
      this.locked = false;
      this.setLock(null);
      // ---- end critical section ----
      this.setPay(i, 'Paid');
      this.paidCount++; this.paidAmount += r.net;
      this.tween('t-paid', this.paidAmount - r.net, this.paidAmount, 500);
      this.log(`Worker ${w + 1} paid ${UI.money(r.net)} to ${r.name}`, 'ok');
      this.draw();
    }
    this.setLane(w, 'Idle', 'idle');
    this.setLaneBar(w, 0);
    return true;
  },
  // Finance approval checks the real budget. Returns null when the run must stop for lack of funds.
  async runFinance() {
    this.log('Finance verifying available funds');
    if (!await this.wait(1500)) return false;
    const need = this.rows.reduce((a, r) => a + r.net, 0);
    const have = Budget.balance();
    if (have < need) {
      this.log(`Insufficient funds: balance ${UI.money(have)} is below the ${UI.money(need)} payroll. Add funds in Budget.`, 'warn');
      return null;
    }
    this.log(`Funds verified: ${UI.money(have)} covers ${UI.money(need)}. Finance approved`, 'ok');
    return true;
  },
  async runDisbursement() {
    this.disb = true;
    this.queue = this.rows.map((_, i) => i);
    this.$('pool').classList.add('live');
    this.log(`Disbursement started: ${this.WORKERS} workers, ${this.queue.length} jobs queued`, 'warn');
    const res = await Promise.all(Array.from({ length: this.WORKERS }, (_, w) => this.worker(w)));
    if (res.some(r => !r)) return false;
    this.log('All payments disbursed', 'ok');
    this.celebrate();
    return true;
  },
  celebrate() {
    const wrap = document.createElement('div');
    wrap.className = 'confetti-wrap';
    const colors = ['#9400D3', '#ED80E9', '#D3D3FF', '#D8BFD8', '#C040DE', '#6a1fc2'];
    for (let i = 0; i < 70; i++) {
      const c = document.createElement('i');
      c.style.left = Math.random() * 100 + '%';
      c.style.background = colors[i % colors.length];
      c.style.animationDelay = Math.random() * 0.6 + 's';
      c.style.animationDuration = 1.8 + Math.random() * 1.4 + 's';
      c.style.transform = 'rotate(' + Math.random() * 360 + 'deg)';
      wrap.appendChild(c);
    }
    document.body.appendChild(wrap);
    setTimeout(() => wrap.remove(), 4000);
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
    else if (idx === 3) ok = await this.runFinance();
    else if (idx === 4) ok = await this.runDisbursement();
    if (t !== this.token) return;
    if (ok === null) { // blocked (e.g. insufficient funds): stay on this step so it can be retried
      this.busy = false;
      this.draw();
      this.$('run-msg').textContent = 'Blocked: not enough budget. Add funds, then start a new run.';
      return;
    }
    if (!ok) return;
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
