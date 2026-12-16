// Pipeline: a living data-flow diagram of the whole payroll system (sources -> processing -> outputs).
// A small discrete-time simulation moves employee records through the stages; every node reports
// who processes the data, which algorithm is used, and how long it takes.
const PipelinePage = {
  W: 1200, H: 690, CAP: 8,
  cfg: { n: 24, algo: 'RR', quantum: 500, speed: 2, fail: 0.1 },
  ALGOS: { FCFS: 'FCFS', SJF: 'SJF', PRIORITY: 'Priority', RR: 'Round Robin' },
  COLORS: ['#22d3ee', '#a78bfa', '#f472b6', '#fbbf24', '#34d399'],
  SRC_Y: [88, 192, 296, 400, 504],
  SRC: [
    { t: 'HR Employee Records', s: 'employees table', i: 'employees' },
    { t: 'Attendance & Leave', s: 'active / on leave', i: 'clock' },
    { t: 'Salary Structure', s: 'basic + allowances', i: 'money' },
    { t: 'Tax Slabs & PF Rules', s: 'configuration', i: 'calc' },
    { t: 'Bank Accounts', s: 'IBAN / beneficiary', i: 'wallet' },
  ],
  OUT: [
    { t: 'Payslips', s: 'one per employee', i: 'payslips' },
    { t: 'Bank Transfers', s: 'salary disbursed', i: 'send' },
    { t: 'Budget Ledger', s: 'balance updated', i: 'wallet' },
    { t: 'Run Results', s: 'dashboard & reports', i: 'report' },
    { t: 'Retry Queue', s: 'failed transfers', i: 'reset' },
  ],
  INFO: {
    src0: { from: 'employees table (SQLite via SQLAlchemy)', who: 'FastAPI route GET /api/employees', algo: 'Primary-key index scan', os: 'Disk read served through the OS page cache', to: 'Data Ingestion' },
    src1: { from: 'status column: Active, On Leave, Terminated', who: 'Payroll service', algo: 'Predicate filter (status = Active)', os: 'In-memory filter, no I/O', to: 'Data Ingestion' },
    src2: { from: 'basic salary and allowances per employee', who: 'Payroll service', algo: 'Row lookup', os: 'Shared read-only data: no lock needed', to: 'Data Ingestion' },
    src3: { from: 'tax slab and provident fund configuration', who: 'Salary calculator', algo: 'Piecewise slab table', os: 'Shared read-only data: no lock needed', to: 'Data Ingestion' },
    src4: { from: 'beneficiary IBAN stored per employee', who: 'Payment gateway client', algo: 'IBAN format and checksum check', os: 'Network I/O: the thread blocks until the bank replies', to: 'Data Ingestion' },
    ingest: { from: 'The five data sources', who: 'Producer threads', algo: 'Bounded buffer (producer-consumer) with 8 slots', os: 'Semaphores: producers block when the buffer is full', to: 'Extract' },
    extract: { from: 'Ingestion buffer', who: 'ETL worker (2 in parallel)', algo: 'Validation rules: status, IBAN format, required fields', os: 'I/O-bound step: the process waits for data', to: 'Transform' },
    transform: { from: 'Extract', who: 'ETL worker (2 in parallel)', algo: 'Tax slab lookup, 5% provident fund, gross to net', os: 'CPU-bound burst', to: 'Load' },
    load: { from: 'Transform', who: 'Loader (one at a time)', algo: 'Write-ahead log, then commit', os: 'Journaling: the write is atomic and recoverable', to: 'Scheduler and Payslips' },
    sched: { from: 'Load', who: 'Dispatcher', algo: '', os: 'CPU scheduling: ready queue, dispatcher, context switch', to: 'Worker threads' },
    worker: { from: 'Scheduler (ready queue)', who: 'Worker thread (pool of 3)', algo: 'Thread pool pulling from the ready queue', os: 'Multithreading: three payments run in parallel', to: 'Mutex, or Retry Queue on failure' },
    mutex: { from: 'Worker threads', who: 'Whichever worker holds the lock', algo: 'Mutual exclusion lock', os: 'Critical section: only one thread may update the shared balance, which prevents a race condition', to: 'Bank, Ledger and Results' },
    out0: { from: 'Load stage', who: 'Payslip generator', algo: 'Template render per employee', os: 'File output through the buffered I/O layer' },
    out1: { from: 'Mutex (after the balance update)', who: 'Bank gateway', algo: 'One API call per payment', os: 'Network I/O' },
    out2: { from: 'Mutex', who: 'Budget module', algo: 'Append-only ledger entry', os: 'Journaling: entries are never edited, only appended' },
    out3: { from: 'Mutex', who: 'Results page', algo: 'Aggregation of every payment', os: 'Shared memory read by the UI thread' },
    out4: { from: 'Workers (failed transfers)', who: 'Retry handler', algo: 'Dead-letter queue, retried later', os: 'Error recovery without touching the shared balance' },
  },

  // ------------------------------------------------------------------ geometry
  geometry() {
    const g = {};
    this.SRC_Y.forEach((y, i) => { g['src' + i] = { x: 20, y, w: 200, h: 72 }; g['out' + i] = { x: 980, y, w: 200, h: 72 }; });
    g.ingest = { x: 270, y: 250, w: 130, h: 170 };
    g.extract = { x: 460, y: 100, w: 140, h: 120 }; g.transform = { x: 620, y: 100, w: 140, h: 120 }; g.load = { x: 780, y: 100, w: 140, h: 120 };
    g.sched = { x: 460, y: 400, w: 140, h: 170 };
    [392, 468, 544].forEach((y, k) => { g['w' + k] = { x: 640, y, w: 150, h: 58 }; });
    g.mutex = { x: 820, y: 450, w: 110, h: 112 };
    Object.values(g).forEach(n => { n.cx = n.x + n.w / 2; n.cy = n.y + n.h / 2; });
    return g;
  },
  paths() {
    const G = this.G, P = {};
    const L = (n, dy = 0) => [n.x, n.cy + dy], R = (n, dy = 0) => [n.x + n.w, n.cy + dy];
    const bez = (a, b, k = .5) => { const dx = (b[0] - a[0]) * k; return `M${a[0]} ${a[1]} C${a[0] + dx} ${a[1]} ${b[0] - dx} ${b[1]} ${b[0]} ${b[1]}`; };
    const F = this.F = [872, 618];
    for (let i = 0; i < 5; i++) P['s' + i] = bez(R(G['src' + i]), [G.ingest.x, G.ingest.y + 22 + i * 31]);
    P.in_ex = bez(R(G.ingest), L(G.extract));
    P.ex_tr = bez(R(G.extract), L(G.transform)); P.tr_ld = bez(R(G.transform), L(G.load));
    P.ld_sc = `M${G.load.cx} ${G.load.y + G.load.h} C${G.load.cx} 310 ${G.sched.cx} 330 ${G.sched.cx} ${G.sched.y}`;
    for (let k = 0; k < 3; k++) {
      const w = G['w' + k];
      P['sc_w' + k] = bez(R(G.sched, -35 + k * 35), L(w));
      P['w_mx' + k] = bez(R(w), L(G.mutex, -28 + k * 28));
      P['w_f' + k] = `M${w.x + w.w} ${w.cy + 10} C${w.x + w.w + 25} ${w.cy + 80} ${F[0] - 60} ${F[1]} ${F[0]} ${F[1]}`;
    }
    P.ld_o0 = bez(R(G.load), L(G.out0));
    P.mx_o1 = bez(R(G.mutex, -30), L(G.out1)); P.mx_o2 = bez(R(G.mutex), L(G.out2)); P.mx_o3 = bez(R(G.mutex, 30), L(G.out3));
    P.f_o4 = bez(F, L(G.out4));
    return P;
  },

  // ------------------------------------------------------------------ markup
  node(id, icon, title, sub, extra = '', badge = true) {
    const g = this.G[id];
    return `<g class="pn" id="pn-${id}" data-node="${id}" tabindex="0" role="button" aria-label="${title}">
      <rect class="pn-bg" x="${g.x}" y="${g.y}" width="${g.w}" height="${g.h}" rx="14"/>
      <g transform="translate(${g.x + 12},${g.y + 10})" class="pn-ic">${UI.icon(icon).replace('<svg', '<svg width="22" height="22"')}</g>
      <text class="pn-t" x="${g.x + 42}" y="${g.y + 26}">${title}</text>
      <text class="pn-s" x="${g.x + 12}" y="${g.y + 50}">${sub}</text>
      ${badge ? `<circle class="pn-badge" cx="${g.x + g.w - 14}" cy="${g.y + 14}" r="10"/><text class="pn-bt" id="bq-${id}" x="${g.x + g.w - 14}" y="${g.y + 18}">0</text>` : ''}
      ${extra}</g>`;
  },
  svg() {
    const G = this.G, P = this.P;
    const heads = [[20, '1. DATA SOURCES'], [270, '2. PIPELINE & PROCESSING'], [980, '3. OUTPUTS & SERVING']];
    const isFail = id => id.startsWith('w_f') || id === 'f_o4';
    const flows = Object.entries(P).map(([id, d]) => `<path class="pf-base${isFail(id) ? ' fail' : ''}" d="${d}"/><path class="pf-flow${isFail(id) ? ' fail' : ''}" id="pp-${id}" d="${d}"/>`).join('');
    const srcs = this.SRC.map((s, i) => { const g = G['src' + i]; return this.node('src' + i, s.i, s.t, s.s, `<text class="pn-c" id="oc-src${i}" x="${g.x + g.w - 12}" y="${g.y + 56}">0</text>`, false); }).join('');
    const outs = this.OUT.map((o, i) => { const g = G['out' + i]; return this.node('out' + i, o.i, o.t, o.s, `<text class="pn-c big" id="oc-out${i}" x="${g.x + g.w - 12}" y="${g.y + 58}">0</text>`, false); }).join('');
    const ing = G.ingest, sc = G.sched;
    const ingSlots = Array.from({ length: this.CAP }, (_, k) => `<rect class="slot" id="is${k}" x="${ing.x + 14 + (k % 4) * 27}" y="${ing.y + 78 + Math.floor(k / 4) * 22}" width="22" height="16" rx="4"/>`).join('');
    const scSlots = Array.from({ length: 12 }, (_, k) => `<rect class="slot" id="rs${k}" x="${sc.x + 12 + (k % 4) * 30}" y="${sc.y + 98 + Math.floor(k / 4) * 20}" width="24" height="14" rx="4"/>`).join('');
    const workers = [0, 1, 2].map(k => {
      const w = G['w' + k];
      return this.node('w' + k, 'oslab', 'Worker ' + (k + 1), '', `<text class="pn-s" id="wj-${k}" x="${w.x + 12}" y="${w.y + 50}">idle</text><rect class="wbar-bg" x="${w.x + 70}" y="${w.y + 43}" width="68" height="6" rx="3"/><rect class="wbar" id="wp-${k}" x="${w.x + 70}" y="${w.y + 43}" width="0" height="6" rx="3"/>`);
    }).join('');
    const etl = [['extract', 'eye', 'Extract', 'validate'], ['transform', 'calc', 'Transform', 'gross to net'], ['load', 'shield', 'Load', 'write + commit']]
      .map(([id, ic, t, s]) => this.node(id, ic, t, s, `<text class="pn-m" id="am-${id}" x="${G[id].x + 12}" y="${G[id].y + G[id].h - 12}"></text><text class="pn-s" id="bz-${id}" x="${G[id].x + 12}" y="${G[id].y + 74}"></text>`)).join('');
    const mx = G.mutex;
    return `<svg id="pp-svg" viewBox="8 10 1184 666" role="img" aria-label="Animated payroll data flow">
      <defs>
        <linearGradient id="ppGrad" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${this.W}" y2="0"><stop offset="0" stop-color="#22d3ee"/><stop offset=".5" stop-color="#a78bfa"/><stop offset="1" stop-color="#f472b6"/></linearGradient>
        <filter id="ppGlow" x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation="3" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
      </defs>
      <line class="pp-div" x1="250" y1="40" x2="250" y2="670"/><line class="pp-div" x1="955" y1="40" x2="955" y2="670"/>
      ${heads.map(([x, t]) => `<text class="pp-head" x="${x}" y="30">${t}</text>`).join('')}
      <rect class="pp-box" x="440" y="56" width="500" height="240" rx="18"/><text class="pp-boxt" x="460" y="82">ETL PROCESS</text>
      <text class="pp-boxs" x="920" y="82" text-anchor="end">extract &middot; transform &middot; load</text>
      <rect class="pp-box" x="440" y="326" width="500" height="330" rx="18"/><text class="pp-boxt" x="460" y="352">DATA PROCESSING &amp; DISPATCH</text>
      <text class="pp-boxs" id="pp-algo-tag" x="920" y="352" text-anchor="end"></text>
      <g class="pp-flows">${flows}</g>
      ${srcs}
      ${this.node('ingest', 'send', 'Ingestion', 'bounded buffer', ingSlots + `<text class="pn-m" id="am-ingest" x="${ing.x + 12}" y="${ing.y + ing.h - 12}"></text><text class="pn-s" id="ib-ingest" x="${ing.x + 12}" y="${ing.y + 66}">buffer 0 / ${this.CAP}</text>`)}
      ${etl}
      ${this.node('sched', 'oslab', 'Scheduler', 'ready queue', scSlots + `<text class="pn-alg" id="alg-label" x="${sc.x + 12}" y="${sc.y + 84}"></text><text class="pn-m" id="am-sched" x="${sc.x + 12}" y="${sc.y + sc.h - 12}"></text>`)}
      ${workers}
      ${this.node('mutex', 'lock', 'Mutex', 'balance lock', `<text class="pn-lock" id="mx-st" x="${mx.x + 12}" y="${mx.y + 72}">FREE</text><text class="pn-m" id="mx-bal" x="${mx.x + 12}" y="${mx.y + 94}"></text>`)}
      <g class="fail-hub"><circle cx="${this.F[0]}" cy="${this.F[1]}" r="10"/><path d="M${this.F[0] - 4} ${this.F[1] - 4} l8 8 M${this.F[0] + 4} ${this.F[1] - 4} l-8 8"/></g>
      ${outs}
      <g id="pp-parts" filter="url(#ppGlow)"></g>
    </svg>`;
  },

  async render() {
    const emps = await apiOrMock('/employees', MOCK.employees);
    this.emps = emps.filter(e => e.status === 'Active').map(e => ({ ...e, ...calcPayroll(e) }));
    this.G = this.geometry(); this.P = this.paths();
    const c = this.cfg;
    const opts = (list, cur) => list.map(([v, l]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${l}</option>`).join('');
    return `
      <div class="pipe-page">
      <div class="run-bar">
        <div class="rb-title"><h1>Pipeline</h1><p>How data arrives, who processes it, which algorithm is used and how long it takes</p></div>
        <div class="rb-controls">
          <label class="fail-pick">Employees <select id="pp-n">${opts([[12, '12'], [24, '24'], [48, '48'], [96, '96']], c.n)}</select></label>
          <label class="fail-pick">Scheduler <select id="pp-algo">${opts(Object.entries(this.ALGOS), c.algo)}</select></label>
          <label class="fail-pick" id="pp-q-wrap">Quantum <select id="pp-q">${opts([[250, '250 ms'], [500, '500 ms'], [1000, '1000 ms']], c.quantum)}</select></label>
          <label class="fail-pick">Failures <select id="pp-fail">${opts([[0, 'None'], [0.1, '10%'], [0.25, '25%']], c.fail)}</select></label>
          <label class="fail-pick">Speed <select id="pp-speed">${opts([[1, '1x'], [2, '2x'], [5, '5x'], [10, '10x']], c.speed)}</select></label>
          <button id="pp-reset" class="secondary">${UI.icon('reset').replace('<svg', '<svg width="15" height="15" style="vertical-align:-2px;margin-right:.35rem;stroke:currentColor"')}Restart</button>
          <button id="pp-play" class="adv-btn"></button>
        </div>
      </div>
      <div class="pp-main">
        <div class="pipe-stage" id="pp-stage">${this.svg()}
          <div class="pp-done" id="pp-done" hidden></div></div>
        <div class="pp-side">
          <div class="pp-stats" id="pp-stats"></div>
          <div class="card pp-detail" id="pp-detail"></div>
        </div>
      </div>
      </div>`;
  },

  // ------------------------------------------------------------------ simulation
  $(id) { return document.getElementById(id); },
  reset(keepRunning = true) {
    const c = this.cfg, list = [];
    const maxNet = Math.max(...this.emps.map(e => e.net));
    const prioOf = { Finance: 1, HR: 2, Operations: 3, Engineering: 4, Sales: 4, Support: 5 };
    for (let i = 0; i < c.n; i++) {
      const e = this.emps[i % this.emps.length];
      const burst = Math.round(500 + e.net / maxNet * 1500);
      list.push({ id: i, name: e.name, ini: e.name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase(), net: e.net, burst, rem: burst,
        prio: prioOf[e.department] || 5, color: this.COLORS[i % this.COLORS.length], status: 'new', wait: 0, spawnAt: 0, finish: 0, first: null });
    }
    this.parts.forEach(p => p.el.remove()); this.parts = [];
    this.jobs = list; this.sim = 0; this.spawned = 0; this.spawnTimer = 9999; this.blocked = false; this.inflight = 0;
    this.q = { ingest: [], extract: [], transform: [], load: [], ready: [], mutex: [] };
    this.srv = { ingest: [], extract: [], transform: [], load: [], mutex: [] };
    this.cap = { ingest: 1, extract: 2, transform: 2, load: 1, mutex: 1 };
    this.dur = { ingest: 160, extract: 240, transform: 320, load: 120, mutex: 260 };
    this.wk = Array.from({ length: 3 }, () => ({ job: null, left: 0, total: 1, slice: 0, reserved: false, busyMs: 0, done: 0 }));
    this.st = {};
    ['ingest', 'extract', 'transform', 'load', 'ready', 'mutex'].forEach(s => { this.st[s] = { out: 0, tsum: 0, n: 0, busy: 0, maxq: 0 }; });
    this.out = [0, 0, 0, 0, 0]; this.srcCount = [0, 0, 0, 0, 0];
    this.dispatches = 0; this.preempts = 0; this.finished = false; this.failed = 0; this.paidDone = 0; this.holder = null;
    // visual only: this never touches the real company budget
    this.balance = (typeof Budget !== 'undefined' && Budget.isSet()) ? Budget.balance() : 10000000;
    this.running = keepRunning; this.lastAmb = 0;
    const d = this.$('pp-done'); if (d) d.hidden = true;
  },

  addPart(path, dur, o = {}) {
    const layer = this.$('pp-parts'), pts = this.pts[path];
    if (!layer || !pts) return;
    const ns = 'http://www.w3.org/2000/svg';
    let el;
    if (o.job) {
      el = document.createElementNS(ns, 'g'); el.setAttribute('class', 'pp-job');
      el.innerHTML = `<circle r="11" fill="${o.job.color}"/><text y="3.5" text-anchor="middle">${o.job.ini}</text>`;
    } else {
      el = document.createElementNS(ns, 'circle');
      el.setAttribute('r', o.r || 3.6); el.setAttribute('fill', o.color || '#fff');
      if (o.amb) el.setAttribute('opacity', '.5');
    }
    el.setAttribute('transform', `translate(${pts[0][0]} ${pts[0][1]})`);
    layer.appendChild(el);
    this.parts.push({ pts, dur, age: 0, dir: o.dir || 1, el, done: o.done, amb: !!o.amb });
  },
  moveParts(dt, real) {
    for (let i = this.parts.length - 1; i >= 0; i--) {
      const p = this.parts[i];
      p.age += p.amb ? real : dt;
      const k = Math.min(1, p.age / p.dur), t = p.dir > 0 ? k : 1 - k;
      const f = t * (p.pts.length - 1), a = Math.floor(f), b = Math.min(p.pts.length - 1, a + 1), r = f - a;
      const x = p.pts[a][0] + (p.pts[b][0] - p.pts[a][0]) * r, y = p.pts[a][1] + (p.pts[b][1] - p.pts[a][1]) * r;
      p.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
      if (k >= 1) { p.el.remove(); this.parts.splice(i, 1); if (p.done) p.done(); }
    }
  },

  enqueue(stage, job) {
    job.qAt = this.sim;
    this.q[stage].push(job);
    this.st[stage].maxq = Math.max(this.st[stage].maxq, this.q[stage].length);
    if (stage === 'ready') job.readyAt = this.sim;
  },
  travel(path, job, next, dur = 430) { this.addPart(path, dur, { job, done: () => this.enqueue(next, job) }); },

  spawn() {
    const job = this.jobs[this.spawned++];
    job.spawnAt = this.sim; job.status = 'ingesting';
    this.inflight++;
    let left = 5;
    for (let i = 0; i < 5; i++) {
      this.addPart('s' + i, 650 + i * 40, { color: this.COLORS[i], done: () => {
        this.srcCount[i]++;
        if (--left === 0) { this.inflight--; this.enqueue('ingest', job); }
      } });
    }
  },
  pick() {
    const r = this.q.ready, a = this.cfg.algo;
    let best = 0;
    for (let i = 1; i < r.length; i++) {
      if (a === 'SJF' && r[i].rem < r[best].rem) best = i;
      else if (a === 'PRIORITY' && r[i].prio < r[best].prio) best = i;
    }
    return r.splice(best, 1)[0];
  },

  step(dt) {
    const c = this.cfg, flow = { ingest: ['in_ex', 'extract'], extract: ['ex_tr', 'transform'], transform: ['tr_ld', 'load'] };
    // producers: the semaphore blocks them when the buffer is full
    this.spawnTimer += dt;
    if (this.spawned < this.jobs.length && this.spawnTimer >= 200) {
      if (this.q.ingest.length + this.inflight < this.CAP) { this.spawn(); this.spawnTimer = 0; this.blocked = false; } else this.blocked = true;
    } else if (this.spawned >= this.jobs.length) this.blocked = false;
    // ETL stages, loader and the mutex
    ['ingest', 'extract', 'transform', 'load', 'mutex'].forEach(s => {
      const list = this.srv[s], stat = this.st[s];
      for (let i = list.length - 1; i >= 0; i--) {
        const it = list[i];
        it.left -= dt; stat.busy += dt;
        if (it.left > 0) continue;
        list.splice(i, 1);
        const job = it.job;
        stat.out++; stat.tsum += this.sim - job.qAt; stat.n++;
        if (flow[s]) this.travel(flow[s][0], job, flow[s][1]);
        else if (s === 'load') {
          this.addPart('ld_o0', 480, { color: '#22d3ee', done: () => { this.out[0]++; } });
          this.travel('ld_sc', job, 'ready', 520);
        } else this.finishJob(job);
      }
      while (list.length < this.cap[s] && this.q[s].length) {
        const job = this.q[s].shift();
        list.push({ job, left: this.dur[s] });
        if (s === 'mutex') { this.balance -= job.net; this.holder = job; }
      }
    });
    // scheduler -> workers
    this.wk.forEach((w, k) => {
      if (w.job) {
        w.left -= dt; w.busyMs += dt;
        if (w.left <= 0) this.sliceDone(w, k);
      } else if (!w.reserved && this.q.ready.length) {
        const job = this.pick();
        w.reserved = true;
        const waited = this.sim - job.readyAt;
        job.wait += waited;
        if (job.first === null) job.first = this.sim - job.spawnAt;
        this.dispatches++; this.st.ready.out++; this.st.ready.tsum += waited; this.st.ready.n++;
        this.addPart('sc_w' + k, 260, { job, done: () => {
          w.reserved = false; w.job = job; job.status = 'running';
          w.slice = c.algo === 'RR' ? Math.min(job.rem, c.quantum) : job.rem;
          w.left = w.total = w.slice;
        } });
      }
    });
    if (!this.finished && this.jobs.every(j => j.status === 'done' || j.status === 'failed')) { this.finished = true; this.running = false; this.showDone(); }
  },
  sliceDone(w, k) {
    const job = w.job;
    job.rem -= w.slice; w.job = null;
    if (job.rem > 0) { // Round Robin: preempted, back to the ready queue
      this.preempts++; job.status = 'ready';
      this.addPart('sc_w' + k, 260, { job, dir: -1, done: () => this.enqueue('ready', job) });
      return;
    }
    w.done++;
    if (Math.random() < this.cfg.fail) {
      job.status = 'failed'; job.finish = this.sim; this.failed++;
      this.addPart('w_f' + k, 420, { job, done: () => this.addPart('f_o4', 380, { color: '#f87171', r: 5, done: () => { this.out[4]++; } }) });
    } else this.travel('w_mx' + k, job, 'mutex', 300);
  },
  finishJob(job) {
    this.holder = null; job.status = 'paying';
    this.addPart('mx_o2', 420, { color: '#fbbf24', done: () => { this.out[2]++; } });
    this.addPart('mx_o3', 420, { color: '#34d399', done: () => { this.out[3]++; } });
    this.addPart('mx_o1', 450, { job, done: () => { this.out[1]++; job.status = 'done'; job.finish = this.sim; this.paidDone++; } });
  },
  showDone() {
    const d = this.$('pp-done');
    if (!d) return;
    const m = this.metrics();
    d.innerHTML = `<h3>Run complete in ${(this.sim / 1000).toFixed(1)} s</h3><p>${this.paidDone} paid, ${this.failed} failed &middot; avg wait ${m.wait} ms &middot; avg turnaround ${m.turn} ms &middot; ${this.ALGOS[this.cfg.algo]}</p><button id="pp-again">Run again</button>`;
    d.hidden = false; PayFX.restart(d, 'swap');
    this.$('pp-again').addEventListener('click', () => this.restart());
  },
  restart() { this.reset(true); this.paintAll(); },
  metrics() {
    const fin = this.jobs.filter(j => j.status === 'done' || j.status === 'failed');
    const avg = f => fin.length ? Math.round(fin.reduce((a, j) => a + f(j), 0) / fin.length) : 0;
    const busy = this.wk.reduce((a, w) => a + w.busyMs, 0);
    return { wait: avg(j => j.wait), turn: avg(j => j.finish - j.spawnAt), util: this.sim ? Math.round(busy / (3 * this.sim) * 100) : 0,
      thr: this.sim ? (fin.length / (this.sim / 1000)).toFixed(2) : '0.00' };
  },

  // ------------------------------------------------------------------ painting
  setT(id, txt) { const e = this.$(id); if (e && e.textContent !== String(txt)) e.textContent = txt; },
  setCls(id, cls, on) { const e = this.$(id); if (e) e.classList.toggle(cls, !!on); },
  avg(s) { const x = this.st[s]; return x.n ? Math.round(x.tsum / x.n) + ' ms avg' : ''; },
  paintAll() {
    const c = this.cfg, m = this.metrics(), n = this.jobs.length;
    this.setT('bq-ingest', this.q.ingest.length);
    for (let k = 0; k < this.CAP; k++) this.setCls('is' + k, 'on', k < this.q.ingest.length);
    this.setT('ib-ingest', `buffer ${this.q.ingest.length} / ${this.CAP}`);
    this.setT('am-ingest', this.avg('ingest'));
    this.setCls('pn-ingest', 'busy', this.srv.ingest.length);
    ['extract', 'transform', 'load'].forEach(s => {
      this.setT('am-' + s, this.avg(s));
      this.setCls('pn-' + s, 'busy', this.srv[s].length);
      this.setT('bq-' + s, this.q[s].length);
      this.setT('bz-' + s, this.srv[s].length ? 'working: ' + this.srv[s].map(i => i.job.ini).join(', ') : 'idle');
    });
    this.setT('bq-sched', this.q.ready.length);
    for (let k = 0; k < 12; k++) {
      const r = this.q.ready[k], e = this.$('rs' + k);
      if (!e) continue;
      e.classList.toggle('on', !!r);
      if (r) e.style.fill = r.color; else e.style.removeProperty('fill');
    }
    this.setT('alg-label', c.algo === 'RR' ? 'RR \u00b7 q ' + c.quantum + ' ms' : this.ALGOS[c.algo]);
    this.setT('am-sched', this.dispatches + ' dispatches');
    this.setT('pp-algo-tag', 'scheduler: ' + this.ALGOS[c.algo]);
    this.setCls('pn-sched', 'busy', this.q.ready.length);
    this.wk.forEach((w, k) => {
      this.setT('wj-' + k, w.job ? w.job.name.split(' ')[0] + ' ' + w.job.ini : 'idle');
      const bar = this.$('wp-' + k);
      if (bar) bar.setAttribute('width', w.job ? (68 * (1 - w.left / w.total)).toFixed(1) : 0);
      this.setCls('pn-w' + k, 'busy', w.job); this.setT('bq-w' + k, w.done);
    });
    this.setT('bq-mutex', this.q.mutex.length);
    this.setT('mx-st', this.holder ? 'HELD ' + this.holder.ini : 'FREE');
    this.setCls('pn-mutex', 'busy', this.holder); this.setCls('pn-mutex', 'wait', this.q.mutex.length);
    this.setT('mx-bal', 'Rs ' + Math.round(this.balance).toLocaleString('en-PK'));
    for (let i = 0; i < 5; i++) {
      this.setT('oc-src' + i, this.srcCount[i]); this.setT('oc-out' + i, this.out[i]);
      this.setCls('pn-src' + i, 'blocked', this.blocked);
    }
    const play = this.$('pp-play');
    if (play) { const t = this.finished ? 'Finished' : this.running ? 'Pause' : 'Resume'; if (play.textContent !== t) play.textContent = t; play.disabled = this.finished; }
    const q = this.$('pp-q-wrap'); if (q) q.style.display = c.algo === 'RR' ? '' : 'none';
    const st = this.$('pp-stats');
    if (st) {
      const tiles = [['Elapsed', (this.sim / 1000).toFixed(1) + ' s'], ['Paid', this.paidDone + '/' + n], ['Failed', this.failed],
        ['Avg wait', m.wait + ' ms'], ['Turnaround', m.turn + ' ms'], ['Throughput', m.thr + '/s'], ['Utilisation', m.util + '%'],
        ['Dispatches', this.dispatches], ['Preempted', this.preempts]];
      const html = tiles.map(([k, v]) => `<div class="pps"><span>${k}</span><b>${v}</b></div>`).join('');
      if (st.dataset.h !== html) { st.dataset.h = html; st.innerHTML = html; }
    }
    this.paintDetail();
  },
  paintDetail() {
    const box = this.$('pp-detail');
    if (!box) return;
    const id = this.sel, isW = /^w\d$/.test(id);
    const info = Object.assign({}, this.INFO[isW ? 'worker' : id]);
    if (id === 'sched') {
      info.algo = { FCFS: 'First-Come First-Served: the job that has waited longest runs first',
        SJF: 'Shortest Job First: the job with the least remaining burst runs first',
        PRIORITY: 'Priority: the lowest priority number (set by department) runs first',
        RR: `Round Robin: each job runs for a ${this.cfg.quantum} ms slice, then goes to the back of the queue` }[this.cfg.algo];
    }
    const title = id.startsWith('src') ? this.SRC[+id[3]].t : id.startsWith('out') ? this.OUT[+id[3]].t
      : isW ? 'Worker thread ' + (+id[1] + 1) : { ingest: 'Data Ingestion', extract: 'Extract', transform: 'Transform', load: 'Load', sched: 'Scheduler', mutex: 'Mutex and company balance' }[id];
    let live = [];
    const stg = this.st[id];
    if (stg && id !== 'sched' && id !== 'mutex') live = [['Processed', stg.out], ['Waiting now', this.q[id].length], ['Avg time here', stg.n ? Math.round(stg.tsum / stg.n) + ' ms' : '-'], ['Busy', this.sim ? Math.round(stg.busy / this.sim * 100) + '%' : '0%']];
    if (id === 'sched') live = [['Ready now', this.q.ready.length], ['Dispatches', this.dispatches], ['Preemptions', this.preempts], ['Avg wait', this.metrics().wait + ' ms']];
    if (isW) { const w = this.wk[+id[1]]; live = [['Payments done', w.done], ['Busy', this.sim ? Math.round(w.busyMs / this.sim * 100) + '%' : '0%'], ['Now running', w.job ? w.job.name : 'idle']]; }
    if (id === 'mutex') live = [['Acquired', this.st.mutex.out], ['Waiting for lock', this.q.mutex.length], ['Peak queue', this.st.mutex.maxq], ['Balance', 'Rs ' + Math.round(this.balance).toLocaleString('en-PK')]];
    if (id.startsWith('src')) live = [['Records read', this.srcCount[+id[3]]], ['Producer', this.blocked ? 'BLOCKED: buffer full' : 'running']];
    if (id.startsWith('out')) live = [['Received', this.out[+id[3]]]];
    const row = (k, v) => v ? `<div class="ppd-row"><span>${k}</span><p>${v}</p></div>` : '';
    const html = `<div class="ppd-head"><h3>${title}</h3><span class="muted">Click any node in the diagram to inspect it</span></div>
      <div class="ppd-grid"><div class="ppd-info">${row('Data arrives from', info.from)}${row('Processed by', info.who)}${row('Algorithm used', info.algo)}${row('OS concept', info.os)}${row('Sends data to', info.to)}</div>
      <div class="ppd-live">${live.map(([k, v]) => `<div class="pld-m"><span>${k}</span><b>${UI.esc(String(v))}</b></div>`).join('')}</div></div>`;
    if (box.dataset.h !== html) { box.dataset.h = html; box.innerHTML = html; }
  },

  tick() {
    if (!this.$('pp-svg')) return clearInterval(this._tick);
    const now = performance.now(), real = Math.min(80, now - this.last);
    this.last = now;
    const dt = this.running ? real * this.cfg.speed : 0;
    if (dt) { this.sim += dt; this.step(dt); }
    this.moveParts(dt, real);
    if (now - this.lastAmb > 650) { // keep the diagram alive: faint ambient data when idle or paused
      this.lastAmb = now;
      if (!this.running) { const i = Math.floor(Math.random() * 5); this.addPart('s' + i, 1100, { color: this.COLORS[i], amb: true, r: 2.6 }); }
    }
    if (now - (this.lastPaint || 0) > 90) { this.lastPaint = now; this.paintAll(); }
  },

  mount() {
    this.pts = {}; this.parts = []; this.sel = this.sel || 'sched';
    Object.keys(this.P).forEach(id => {
      const el = this.$('pp-' + id), len = el.getTotalLength(), a = [];
      for (let i = 0; i <= 80; i++) { const p = el.getPointAtLength(len * i / 80); a.push([p.x, p.y]); }
      this.pts[id] = a;
    });
    this.reset(true);
    const bind = (id, key, num = true) => this.$(id).addEventListener('change', e => {
      this.cfg[key] = num ? Number(e.target.value) : e.target.value;
      if (key !== 'speed') this.restart();
    });
    bind('pp-n', 'n'); bind('pp-algo', 'algo', false); bind('pp-q', 'quantum'); bind('pp-fail', 'fail'); bind('pp-speed', 'speed');
    this.$('pp-play').addEventListener('click', () => { if (!this.finished) { this.running = !this.running; this.paintAll(); } });
    this.$('pp-reset').addEventListener('click', () => this.restart());
    const pick = nd => {
      if (!nd) return;
      this.sel = nd.dataset.node;
      document.querySelectorAll('.pn.sel').forEach(x => x.classList.remove('sel'));
      nd.classList.add('sel'); this.paintDetail();
    };
    const svg = this.$('pp-svg');
    svg.addEventListener('click', ev => pick(ev.target.closest('.pn')));
    svg.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); pick(ev.target.closest('.pn')); } });
    this.$('pn-' + this.sel).classList.add('sel');
    this.last = performance.now();
    clearInterval(this._tick);
    this._tick = setInterval(() => this.tick(), 33);
    this.paintAll();
  },
};
