const PayrollPage = {
  stages: [
    { name: 'Draft', icon: 'payslips', sub: 'Run created', action: '', os: 'NEW',
      desc: 'The payroll run is created for every active employee and waits to be admitted to the ready queue.',
      osDesc: 'Process creation: the job exists but has not been scheduled yet.' },
    { name: 'Calculated', icon: 'calc', sub: 'Gross to net', action: 'Run calculation', os: 'READY / RUNNING',
      desc: 'Gross pay, tax slabs and provident fund are calculated for each payslip to arrive at the net salary.',
      osDesc: 'A CPU-bound burst: the scheduler gives it processor time to compute every payslip.' },
    { name: 'HR Review', icon: 'eye', sub: 'Verification', action: 'Submit to HR review', os: 'WAITING',
      desc: 'HR verifies the calculated payslips before any money can move.',
      osDesc: 'Blocked on human I/O: the run cannot continue until HR responds.' },
    { name: 'Finance Approval', icon: 'shield', sub: 'Funds check', action: 'Request finance approval', os: 'WAITING',
      desc: 'Finance checks that the company account can cover the whole net payroll.',
      osDesc: 'Resource allocation check: proceed only if the request leaves the account in a safe state.' },
    { name: 'Disbursed', icon: 'send', sub: 'Bank transfers', action: 'Disburse payments', os: 'RUNNING',
      desc: 'Worker threads send the bank transfers in parallel. Failed transfers can be retried.',
      osDesc: 'Parallel worker threads; the shared balance is a critical section guarded by a mutex.' },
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
    if (this.failRate === undefined) this.failRate = 0.2; // chance that a bank transfer fails (kept between runs)
    this.failed = [];        // row indexes whose payment failed and still need a retry
    this.healing = new Set(); // rows being retried after a failure
    this.retrying = false;
    this.combo = 0; this.bestCombo = 0;
    this.calcDone = 0;
    this.sel = null; // stage pinned by the user; null follows the current stage
    this.stageInfo = [{ start: Date.now(), end: Date.now() }];
    this._detailHtml = '';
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
        <div class="pipeline" id="pl-pipe">
          <div class="pl-track"><div class="pl-fill" id="pl-fill"><i class="pk"></i><i class="pk"></i><i class="pk"></i></div></div>
          ${this.stages.map((s, i) => `
            <div class="pl-node" id="pl-n${i}" role="button" tabindex="0" data-stage="${i}" aria-label="${s.name}: show details">
              <div class="pl-dot"><span class="pl-ring"></span>
                <span class="pl-arcwrap"><svg viewBox="0 0 72 72"><circle class="arc-bg" cx="36" cy="36" r="33"/><circle class="arc-fg" id="pl-a${i}" cx="36" cy="36" r="33" pathLength="100" stroke-dasharray="0 100"/></svg></span>
                ${UI.icon(s.icon)}<span class="pl-check">${UI.icon('check')}</span></div>
              <div class="pl-name">${s.name}</div><div class="pl-sub" id="pl-s${i}">${s.sub}</div>
            </div>`).join('')}
        </div>
        <div class="pl-detail" id="pl-detail" aria-live="polite"></div>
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
        <div class="hud" id="hud">
          <div class="sr-ring" title="Success rate"><svg viewBox="0 0 36 36"><circle class="dn-bg" cx="18" cy="18" r="15.9155"/><circle class="dn-fg" id="dn-fg" cx="18" cy="18" r="15.9155" stroke-dasharray="0 100"/></svg><b id="dn-pct">&ndash;</b></div>
          <div class="hud-item ok"><span>Hits</span><b id="hud-hit">0</b></div>
          <div class="hud-item bad"><span>Misses</span><b id="hud-miss">0</b></div>
          <div class="hud-item combo"><span>Combo</span><b id="hud-combo">0</b></div>
          <div class="hud-item"><span>Best combo</span><b id="hud-best">0</b></div>
          <span class="combo-banner" id="combo-banner"></span>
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
            <button id="retry" class="retry-btn" hidden></button>
            <label class="fail-pick" title="Chance that each bank transfer fails (simulation)">Failure rate
              <select id="fail-rate">${[[0, 'None'], [0.1, 'Low 10%'], [0.2, 'Medium 20%'], [0.35, 'High 35%']].map(([v, l]) => `<option value="${v}" ${v === this.failRate ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
            <button id="snd" class="chip-btn" type="button"></button>
            <span class="msg" id="run-msg"></span>
          </div>
          <div class="table-wrap pay-scroll" id="pay-scroll"><table>
            <thead><tr><th>Employee</th><th class="num">Gross</th><th class="num">Tax</th><th class="num">PF</th><th class="num">Net</th><th>Payment</th></tr></thead>
            <tbody>${this.rows.map((r, i) => `
              <tr id="r${i}"><td><div class="person">${UI.avatar(r.name)}<div>${UI.esc(r.name)}<div class="row-err" id="re${i}"></div></div></div></td>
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
      const partial = done && i === 4 && this.failed.length > 0;
      n.className = 'pl-node' + (done ? ' done' : '') + (partial ? ' partial' : '') + (working ? ' working' : '') + (!this.busy && i === this.completed ? ' next' : '');
      this.$('pl-s' + i).textContent = partial ? this.failed.length + ' payment' + (this.failed.length > 1 ? 's' : '') + ' failed' : done ? 'Completed' : working ? 'In progress...' : s.sub;
    });
    const reach = this.busy ? this.completed : this.completed - 1;
    this.$('pl-fill').style.width = (Math.min(reach, 4) / 4 * 100) + '%';
    const frac = this.disb ? (this.paidCount + this.failed.length) / this.rows.length : 0;
    const pct = Math.round(Math.min(4, (this.completed - 1) + frac) / 4 * 100);
    this.$('ov-pct').textContent = pct + '%';
    this.$('ov-bar').style.width = pct + '%';
    this.$('ov-bar').classList.toggle('busy', this.busy);
    const finished = this.completed >= 5;
    const btn = this.$('adv');
    const noBudget = !Budget.isSet();
    btn.disabled = this.busy || finished || noBudget;
    btn.innerHTML = this.busy ? '<span class="btn-spin"></span>Working...' : finished ? (this.failed.length ? 'Run finished with failures' : 'Run complete') : noBudget ? 'Set budget first' : this.stages[this.completed].action;
    this.$('pl-state').textContent = this.busy ? 'Processing: ' + (this.stages[this.completed] ? this.stages[this.completed].name : 'retrying failed payments')
      : finished ? (this.failed.length ? this.failed.length + ' payment(s) failed. Retry them below' : 'All payments disbursed') : 'Next step: ' + this.stages[this.completed].name;

    this.$('pl-pipe').classList.toggle('busy', this.busy);
    this.paintArcs();
    this.paintDetail();
    const retry = this.$('retry');
    retry.hidden = !(finished && this.failed.length && !this.busy);
    retry.innerHTML = UI.icon('reset').replace('<svg', '<svg width="15" height="15" style="vertical-align:-2px;margin-right:.4rem;stroke:currentColor"') + 'Retry failed (' + this.failed.length + ')';
    this.$('fail-rate').disabled = this.disb;
    this.updateHud();
  },

  // ---------- interactive pipeline ----------
  current() { return this.busy && this.completed < 5 ? this.completed : Math.min(this.completed, 4); },
  stageProgress(i) {
    const n = this.rows.length || 1;
    if (i === 1) return this.calcDone / n;
    if (i === 4) return (this.paidCount + this.failed.length) / n;
    const st = this.stageInfo[i];
    return st && st.start ? Math.min(1, (Date.now() - st.start) / 1500) : 0;
  },
  paintArcs() {
    this.stages.forEach((_, i) => {
      const a = this.$('pl-a' + i);
      if (!a) return;
      const working = this.busy && i === this.completed;
      const p = working ? Math.max(3, Math.round(this.stageProgress(i) * 100)) : 0;
      const v = p + ' 100';
      if (a.getAttribute('stroke-dasharray') !== v) a.setAttribute('stroke-dasharray', v);
    });
  },
  fmtDur(ms) { return ms < 1000 ? ms + ' ms' : (ms / 1000).toFixed(1) + ' s'; },
  detailMetrics(i) {
    const n = this.rows.length, sum = k => this.rows.reduce((a, r) => a + r[k], 0);
    const doneStage = i < this.completed, working = this.busy && i === this.completed;
    if (i === 0) return [['Employees in run', n], ['Period', new Date().toLocaleString('en-GB', { month: 'long', year: 'numeric' })]];
    if (i === 1) return doneStage ? [['Gross', UI.money(sum('gross'))], ['Deductions', UI.money(sum('deductions'))], ['Net payable', UI.money(sum('net'))]]
      : [['Payslips calculated', this.calcDone + ' / ' + n]];
    if (i === 2) return [['Payslips to verify', n], ['Result', doneStage ? 'Approved by HR' : working ? 'Reviewing...' : 'Pending']];
    if (i === 3) return [['Net payroll needed', UI.money(sum('net'))], ['Account balance', UI.money(Budget.balance())], ['Result', doneStage ? 'Funds verified' : working ? 'Checking...' : 'Pending']];
    const proc = this.paidCount + this.failed.length;
    return [['Paid', this.paidCount + ' / ' + n], ['Failed', this.failed.length], ['Amount paid', UI.money(this.paidAmount)],
      ['Success rate', proc ? Math.round(this.paidCount / proc * 100) + '%' : '\u2013']];
  },
  paintDetail() {
    const box = this.$('pl-detail');
    if (!box) return;
    const i = this.sel === null ? this.current() : this.sel, s = this.stages[i];
    const partial = i === 4 && this.completed > 4 && this.failed.length > 0;
    const working = this.busy && i === this.completed;
    const done = i < this.completed;
    const [label, kind] = partial ? ['Completed with failures', 'bad'] : done ? ['Completed', 'ok'] : working ? ['In progress', 'info'] : i === this.completed ? ['Up next', 'warn'] : ['Waiting for earlier steps', 'plain'];
    const st = this.stageInfo[i];
    const timing = st && st.start ? `Started ${new Date(st.start).toLocaleTimeString('en-GB')}` + (st.end ? ` &middot; took ${this.fmtDur(st.end - st.start)}` : working ? ' &middot; running...' : '') : 'Not started yet';
    const html = `<div class="pld-main"><div class="pld-ic">${UI.icon(s.icon)}</div><div>
        <div class="pld-title"><h3>Step ${i + 1}: ${s.name}</h3>${UI.badge(label, kind)}</div>
        <p>${s.desc}</p>
        <div class="pld-os"><b>OS: process state ${s.os}</b><span>${s.osDesc}</span></div>
        <div class="pld-time">${timing}</div></div></div>
      <div class="pld-metrics">${this.detailMetrics(i).map(([k, v]) => `<div class="pld-m"><span>${k}</span><b>${UI.esc(String(v))}</b></div>`).join('')}</div>`;
    this.stages.forEach((_, k) => { const nd = this.$('pl-n' + k); if (nd) nd.classList.toggle('sel', k === i); });
    if (html === this._detailHtml) return;
    const changedStage = this._detailStage !== i;
    this._detailHtml = html; this._detailStage = i;
    box.className = 'pl-detail ' + kind;
    box.innerHTML = html;
    if (changedStage) PayFX.restart(box, 'swap');
  },
  stageDone(i) {
    this.stageInfo[i].end = Date.now();
    const node = this.$('pl-n' + i);
    if (!node) return;
    PayFX.restart(node, 'just-done');
    PayFX.burst(node.querySelector('.pl-dot'), ['#34d399', '#D3D3FF', '#ED80E9', '#fbbf24'], 12, 44);
    PayFX.ping('hit');
  },

  // ---------- hit / miss feedback ----------
  avatarOf(i) { const tr = this.$('r' + i); return tr ? tr.querySelector('.av') : null; },
  updateHud() {
    if (!this.$('hud-hit')) return;
    const hits = this.paidCount, miss = this.failed.length, done = hits + miss;
    const set = (id, v) => { const e = this.$(id); if (e && e.textContent !== String(v)) { e.textContent = v; PayFX.restart(e, 'pop'); } };
    set('hud-hit', hits); set('hud-miss', miss); set('hud-combo', this.combo); set('hud-best', this.bestCombo);
    const rate = done ? Math.round(hits / done * 100) : 0;
    const fg = this.$('dn-fg');
    fg.setAttribute('stroke-dasharray', rate + ' 100');
    fg.setAttribute('class', 'dn-fg ' + (!done ? '' : rate >= 85 ? 'good' : rate >= 60 ? 'mid' : 'low'));
    this.$('dn-pct').textContent = done ? rate + '%' : '\u2013';
  },
  banner(text, kind) {
    const b = this.$('combo-banner');
    if (!b) return;
    b.textContent = text; b.className = 'combo-banner ' + kind;
    PayFX.restart(b, 'show');
  },
  reveal(i) { // keep the row being processed in view inside the scrollable table
    const sc = this.$('pay-scroll'), tr = this.$('r' + i);
    if (!sc || !tr) return;
    const top = tr.offsetTop, bot = top + tr.offsetHeight;
    if (top < sc.scrollTop + 50 || bot > sc.scrollTop + sc.clientHeight - 10) sc.scrollTo({ top: Math.max(0, top - sc.clientHeight / 2), behavior: 'smooth' });
  },
  onHit(i, r) {
    const tr = this.$('r' + i), av = this.avatarOf(i);
    const healed = this.healing.delete(i);
    tr.classList.remove('row-miss'); PayFX.restart(tr, 'row-hit');
    this.$('re' + i).textContent = '';
    if (healed) PayFX.heal(av);
    PayFX.hit(av, '+' + UI.money(r.net));
    this.combo++; this.bestCombo = Math.max(this.bestCombo, this.combo);
    if ([5, 10, 25, 50].includes(this.combo)) { this.banner('COMBO x' + this.combo, 'good'); PayFX.ping('combo'); }
    else PayFX.ping('hit', this.combo);
    if (healed) this.log(`Retry succeeded for ${r.name}`, 'ok');
  },
  onMiss(i, r, reason) {
    const tr = this.$('r' + i);
    tr.classList.add('row-miss'); PayFX.restart(tr, 'row-shake');
    this.$('re' + i).textContent = reason;
    PayFX.miss(this.avatarOf(i));
    PayFX.shake(this.$('pool'));
    PayFX.ping('miss');
    PayFX.toast('Payment failed: ' + r.name, reason + '. No funds were deducted.');
    if (this.combo >= 3) this.banner('Combo broken x' + this.combo, 'bad');
    this.combo = 0;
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
      this.calcDone++;
      this.log(`Calculated payslip for ${r.name}`);
      this.paintArcs(); this.paintDetail();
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

  REASONS: ['Invalid bank account number', 'Bank gateway timeout', 'Beneficiary account frozen', 'IBAN checksum mismatch', 'Daily transfer limit exceeded', 'Beneficiary account closed'],

  // One worker thread: take a job, "process" it, then enter the critical section to update the shared balance.
  async worker(w) {
    while (this.queue.length) {
      const i = this.queue.shift();
      this.setQueue();
      const r = this.rows[i];
      this.setLane(w, r.name, 'active');
      this.setPay(i, this.healing.has(i) ? 'Retrying' : 'Processing');
      this.reveal(i);
      const steps = Math.round((900 + Math.random() * 900) / 60);
      for (let s = 1; s <= steps; s++) {
        const pct = s / steps * 100;
        this.setBar(i, pct); this.setLaneBar(w, pct);
        if (!await this.wait(60)) return false;
      }
      // The bank may reject the transfer. That happens before the shared balance is touched, so no lock is needed.
      if (Math.random() < (this.retrying ? this.failRate / 3 : this.failRate)) {
        const reason = this.REASONS[Math.floor(Math.random() * this.REASONS.length)];
        this.setLane(w, r.name + ' - transfer failed', 'failed');
        this.failed.push(i);
        this.setPay(i, 'Failed');
        this.onMiss(i, r, reason);
        this.log(`Worker ${w + 1}: payment to ${r.name} failed (${reason})`, 'bad');
        this.draw();
        if (!await this.wait(750)) return false;
        continue;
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
      this.onHit(i, r);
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
    this.failed = [];
    this.queue = this.rows.map((_, i) => i);
    this.$('pool').classList.add('live');
    this.log(`Disbursement started: ${this.WORKERS} workers, ${this.queue.length} jobs queued`, 'warn');
    const res = await Promise.all(Array.from({ length: this.WORKERS }, (_, w) => this.worker(w)));
    if (res.some(r => !r)) return false;
    this.finishRun();
    return true;
  },
  finishRun() {
    if (this.failed.length) {
      const lost = this.failed.reduce((a, i) => a + this.rows[i].net, 0);
      this.log(`Disbursement finished: ${this.paidCount} paid, ${this.failed.length} failed (${UI.money(lost)} unpaid)`, 'bad');
      this.banner(this.failed.length + ' failed', 'bad');
      PayFX.ping('partial');
    } else {
      this.log('All payments disbursed', 'ok');
      this.banner('Perfect run', 'good');
      PayFX.ping('done');
      this.celebrate();
    }
  },
  summary() {
    const n = this.rows.length, f = this.failed.length;
    return f ? `Disbursed ${UI.money(this.paidAmount)} to ${this.paidCount} of ${n} employees. ${f} failed.`
             : `Disbursed ${UI.money(this.paidAmount)} to ${n} employees`;
  },
  async retryFailed() {
    if (this.busy || !this.failed.length) return;
    const t = this.token;
    this.busy = true; this.retrying = true;
    this.queue = this.failed.slice();
    this.healing = new Set(this.queue);
    this.failed = [];
    this.queue.forEach(i => this.setPay(i, 'Retrying'));
    this.log(`Retrying ${this.queue.length} failed payment${this.queue.length > 1 ? 's' : ''}`, 'warn');
    this.$('run-msg').textContent = '';
    this.draw();
    const res = await Promise.all(Array.from({ length: this.WORKERS }, (_, w) => this.worker(w)));
    if (t !== this.token || res.some(r => !r)) return;
    this.busy = false; this.retrying = false;
    this.finishRun();
    this.draw();
    this.$('run-msg').textContent = this.summary();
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
    this.sel = null;
    this.stageInfo[idx] = { start: Date.now() };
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
    this.stageDone(idx);
    this.draw();
    this.$('run-msg').textContent = this.completed >= 5 ? this.summary() : '';
  },

  mount() {
    this.$('adv').addEventListener('click', () => this.advance());
    const pipe = this.$('pl-pipe');
    const pick = nd => { if (!nd) return; const i = Number(nd.dataset.stage); this.sel = this.sel === i ? null : i; this.paintDetail(); };
    pipe.addEventListener('click', ev => pick(ev.target.closest('.pl-node')));
    pipe.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(ev.target.closest('.pl-node')); } });
    const card = pipe.closest('.pipeline-card');
    card.addEventListener('pointermove', ev => {
      const r = card.getBoundingClientRect();
      card.style.setProperty('--mx', ev.clientX - r.left + 'px'); card.style.setProperty('--my', ev.clientY - r.top + 'px');
    });
    clearInterval(this._tick);
    this._tick = setInterval(() => {
      if (!this.$('pl-pipe')) return clearInterval(this._tick);
      this.paintArcs(); this.paintDetail();
    }, 150);
    this.$('reset').addEventListener('click', () => renderRoute());
    this.$('retry').addEventListener('click', () => this.retryFailed());
    this.$('fail-rate').addEventListener('change', e => { this.failRate = Number(e.target.value); });
    const snd = this.$('snd');
    const paintSnd = () => { snd.textContent = 'Sound: ' + (PayFX.sound ? 'on' : 'off'); };
    snd.addEventListener('click', () => { PayFX.setSound(!PayFX.sound); paintSnd(); PayFX.ping('hit'); });
    paintSnd();
    this.log(`Payroll run created for ${this.rows.length} active employees`);
    this.draw();
  },
};
