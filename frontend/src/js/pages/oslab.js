// OS Lab: visualizes OS concepts.
// The CPU scheduler runs on the Python backend (/api/scheduler/*) when it is online.
// When the backend is offline, the browser-side simulation below is used as a fallback.
const OSLabPage = {
  SAMPLE: [
    { id: 'P1', name: 'Engineering batch', arrival: 0, burst: 6, priority: 3 },
    { id: 'P2', name: 'Finance batch', arrival: 1, burst: 3, priority: 1 },
    { id: 'P3', name: 'HR batch', arrival: 2, burst: 8, priority: 4 },
    { id: 'P4', name: 'Executive salaries', arrival: 3, burst: 2, priority: 0 },
    { id: 'P5', name: 'Bonus payments', arrival: 4, burst: 4, priority: 2 },
  ],
  colors: ['#0FA4AF', '#0FA4AF', '#024950', '#8a5a9e', '#d9489f'],
  jobs: [],
  workload: 'sample',
  seed: 42,
  mode: 'browser', // 'backend' once the Python scheduler answers
  algos: [],
  seq: 0, // guards against out-of-order responses
  BROWSER_ALGOS: [['FCFS', 'First Come First Served'], ['SJF', 'Shortest Job First'], ['RR', 'Round Robin'], ['PRIORITY', 'Priority (non-preemptive)']],

  // Returns { timeline: [{id,start,end}], stats: {id:{wait,turnaround}} }
  simulate(algo, quantum) {
    const jobs = this.jobs.map(j => ({ ...j, left: j.burst }));
    const timeline = [];
    const finish = {};
    let t = 0;
    const push = (id, s, e) => {
      const last = timeline[timeline.length - 1];
      if (last && last.id === id && last.end === s) last.end = e; else timeline.push({ id, start: s, end: e });
    };
    if (algo === 'RR') {
      const queue = [];
      const seen = new Set();
      const admit = () => jobs.filter(j => j.arrival <= t && !seen.has(j.id)).forEach(j => { seen.add(j.id); queue.push(j); });
      admit();
      while (queue.length || seen.size < jobs.length) {
        if (!queue.length) { t = Math.min(...jobs.filter(j => !seen.has(j.id)).map(j => j.arrival)); admit(); continue; }
        const j = queue.shift();
        const run = Math.min(quantum, j.left);
        push(j.id, t, t + run);
        t += run; j.left -= run;
        admit();
        if (j.left > 0) queue.push(j); else finish[j.id] = t;
      }
    } else {
      const pending = [...jobs];
      while (pending.length) {
        let ready = pending.filter(j => j.arrival <= t);
        if (!ready.length) { t = Math.min(...pending.map(j => j.arrival)); ready = pending.filter(j => j.arrival <= t); }
        ready.sort((a, b) =>
          algo === 'SJF' ? a.burst - b.burst || a.arrival - b.arrival :
          algo === 'PRIORITY' ? a.priority - b.priority || a.arrival - b.arrival :
          a.arrival - b.arrival);
        const j = ready[0];
        push(j.id, t, t + j.burst);
        t += j.burst; finish[j.id] = t;
        pending.splice(pending.indexOf(j), 1);
      }
    }
    const stats = {};
    this.jobs.forEach(j => {
      const turnaround = finish[j.id] - j.arrival;
      stats[j.id] = { turnaround, wait: turnaround - j.burst };
    });
    return { timeline, stats, end: t };
  },

  // Browser fallback, normalised to the same shape the backend returns.
  browserRun(algo, quantum) {
    const { timeline, stats, end } = this.simulate(algo, quantum);
    const tl = timeline.map(s => ({ job_id: s.id, start: s.start, end: s.end }));
    const first = {};
    tl.forEach(s => { if (!(s.job_id in first)) first[s.job_id] = s.start; });
    const jobs = this.jobs.map(j => ({
      job_id: j.id, name: j.name, arrival: j.arrival, burst: j.burst, priority: j.priority,
      waiting: stats[j.id].wait, turnaround: stats[j.id].turnaround, response: first[j.id] - j.arrival,
    }));
    const n = jobs.length;
    const avg = k => +(jobs.reduce((a, j) => a + j[k], 0) / n).toFixed(2);
    const busy = tl.reduce((a, s) => a + s.end - s.start, 0);
    let switches = 0;
    for (let i = 1; i < tl.length; i++) if (tl[i].job_id !== tl[i - 1].job_id) switches++;
    return {
      algorithm: algo, timeline: tl, jobs, avg_waiting: avg('waiting'), avg_turnaround: avg('turnaround'), avg_response: avg('response'),
      total_time: end, cpu_utilization: +(busy / end * 100).toFixed(2), throughput: +(n / end).toFixed(2), context_switches: switches,
    };
  },

  payload(extra) {
    return { ...extra, jobs: this.jobs.map(({ id, name, arrival, burst, priority }) => ({ id, name, arrival, burst, priority })) };
  },

  async render() {
    const concepts = [
      ['Synchronization', 'Producer-consumer and readers-writers (the mutex and race demo are live above)', 'c4'],
      ['Deadlock', 'Deadlock demo, detection and Banker\'s algorithm', 'c4'],
      ['Memory management', 'Employee record cache with FIFO / LRU paging, page-fault count', 'c4'],
      ['File system', 'Permissions, journaling for crash recovery, disk scheduling', 'c6'],
      ['IPC', 'Message queue between the calculation and disbursement modules', 'c6'],
    ];
    return `
      ${UI.header('OS Lab', 'Operating system concepts applied to payroll processing')}
      <div class="bento">
        <div class="card c12">
          <div class="tile-title"><h2>CPU Scheduling: payroll jobs <span id="src-badge" class="badge info plain" style="margin-left:.5rem">checking backend...</span></h2>
            <div class="toolbar" style="margin:0">
              <select id="workload" title="Workload size">${Workload.PRESETS.map(p => `<option value="${p.key}">${p.label}</option>`).join('')}</select>
              <label class="muted" id="seed-wrap" style="display:none">Seed <input id="seed" type="number" min="0" value="42" style="width:90px"></label>
              <button id="reshuffle" class="secondary" style="display:none" title="Generate a different random workload">New random set</button>
              <select id="algo"></select>
              <label class="muted">Quantum <input id="quantum" type="number" min="1" value="2" style="width:70px"></label>
            </div>
          </div>
          <div class="gantt" id="gantt"></div>
          <div class="gantt-axis" id="axis"></div>
          <div class="avg-row" id="pills"></div>
        </div>
        <div class="card c8 r3">
          <div class="tile-title"><h2>Jobs</h2></div>
          <div class="table-wrap jobs-scroll"><table>
            <thead id="sched-head"><tr><th class="sortable" data-k="idx">Job</th><th class="sortable" data-k="name">Name</th><th class="sortable num" data-k="arrival">Arrival</th><th class="sortable num" data-k="burst">Burst</th><th class="sortable num" data-k="priority">Priority</th><th class="sortable num" data-k="waiting">Waiting</th><th class="sortable num" data-k="turnaround">Turnaround</th><th class="sortable num" data-k="response">Response</th></tr></thead>
            <tbody id="sched-body"></tbody>
          </table></div>
        </div>
        ${UI.stat('Average waiting time', '-', 'clock', 'amber', 'time units a job waits in the ready queue', 'c4', 'm-wait')}
        ${UI.stat('Average turnaround time', '-', 'send', 'indigo', 'arrival to completion', 'c4', 'm-turn')}
        ${UI.stat('Total time', '-', 'oslab', 'green', 'until the last job finishes', 'c4', 'm-total')}
        <div class="card c12">
          <div class="tile-title"><h2>Compare all algorithms</h2><span class="muted" style="font-size:.85rem">&#9733; = lowest in the column. Small % = how much worse than the best.</span></div>
          <p class="muted" id="cmp-note" style="margin:0;display:none">Start the Python backend to compare every algorithm side by side.</p>
          <div class="table-wrap" id="cmp-wrap"><table>
            <thead><tr><th>Algorithm</th><th class="num">Avg waiting</th><th class="num">Avg turnaround</th><th class="num">Avg response</th><th class="num">Max waiting</th><th class="num">CPU utilisation</th><th class="num">Context switches</th></tr></thead>
            <tbody id="cmp-body"></tbody>
          </table></div>
        </div>
        <div class="card c12" id="linux-card">
          <div class="tile-title"><h2>Linux kernel view <span id="lx-badge" class="badge info plain" style="margin-left:.5rem">checking...</span></h2>
            <div class="toolbar" style="margin:0"><button id="lx-race0" class="secondary">Processes without semaphore</button><button id="lx-race1" class="secondary">Processes with semaphore</button><button id="lx-pay">Pay with worker processes</button></div></div>
          <div class="avg-row" id="lx-stats"><span class="muted">Waiting for the backend...</span></div>
          <div class="lx-cores" id="lx-cores"></div>
          <div class="avg-row" id="lx-out" style="margin-top:.6rem"><span class="muted">Experiments use real OS processes with shared memory and a semaphore as the mutex.</span></div>
        </div>
        <div class="card c12" id="race-card">
          <div class="tile-title"><h2>Mutex and race condition <span class="badge info plain" style="margin-left:.5rem">real Python threads</span></h2>
            <div class="toolbar" style="margin:0"><button id="race-nolock" class="secondary">Run without the mutex</button><button id="race-lock">Run with the mutex</button></div></div>
          <p class="muted" style="margin:0 0 .6rem">Four threads each add Rs 1 to a shared balance 200 times. The correct total is 800. The server runs real threads, so without a lock their read-modify-write steps interleave and updates are lost.</p>
          <div class="avg-row" id="race-out"><span class="muted">Press a button to run the experiment on the backend.</span></div>
        </div>
        ${concepts.map(c => `<div class="card planned-tile ${c[2]}"><div class="tile-title" style="margin-bottom:.5rem"><h2>${UI.esc(c[0])}</h2>${UI.badge('Planned', 'info')}</div><p class="muted" style="margin:0;font-size:.88rem">${UI.esc(c[1])}</p></div>`).join('')}
      </div>`;
  },

  fillSelect() {
    const sel = document.getElementById('algo');
    const keep = sel.value;
    sel.innerHTML = this.algos.map(a => `<option value="${a.key}">${UI.esc(a.key)} - ${UI.esc(a.name)}</option>`).join('');
    sel.value = this.algos.some(a => a.key === keep) ? keep : this.algos[0].key;
  },
  setBadge() {
    const b = document.getElementById('src-badge');
    if (!b) return;
    const online = this.mode === 'backend';
    b.className = 'badge plain ' + (online ? 'ok' : 'warn');
    b.textContent = online ? 'Python backend' : 'Browser preview (backend offline)';
  },
  switchToBrowser() {
    this.mode = 'browser';
    this.algos = this.BROWSER_ALGOS.map(([key, name]) => ({ key, name }));
    this.fillSelect();
    this.setBadge();
    document.getElementById('cmp-note').style.display = '';
    document.getElementById('cmp-wrap').style.display = 'none';
  },

  async draw() {
    const $ = id => document.getElementById(id);
    if (!$('algo')) return;
    const seq = ++this.seq;
    const algo = $('algo').value;
    const quantum = Math.max(1, Number($('quantum').value) || 1);
    let res;
    if (this.mode === 'backend') {
      try {
        res = await apiPost('/scheduler/simulate', this.payload({ algorithm: algo, quantum }));
      } catch {
        this.switchToBrowser();
        return this.draw();
      }
    } else {
      res = this.browserRun(algo, quantum);
    }
    if (seq !== this.seq || !$('gantt')) return; // a newer request or page change superseded this one

    const colorOf = id => this.colorFor(id);
    const dense = res.timeline.length > 40; // too many slices to label: colour only, hover for details
    $('gantt').classList.toggle('dense', dense);
    $('gantt').innerHTML = res.timeline.map(s => s.job_id === 'IDLE'
      ? `<div class="seg idle" style="flex:${s.end - s.start}" title="CPU idle: ${s.start}-${s.end}">${dense ? '' : 'idle'}</div>`
      : `<div class="seg" style="flex:${s.end - s.start};background:${colorOf(s.job_id)}" title="${UI.esc(s.job_id)}: ${s.start}-${s.end}">${dense ? '' : UI.esc(s.job_id)}</div>`).join('');
    if (dense) { // ten evenly spaced time marks instead of one per slice
      $('axis').classList.add('ticks');
      $('axis').innerHTML = Array.from({ length: 11 }, (_, i) => `<span>${Math.round(res.total_time * i / 10)}</span>`).join('');
    } else {
      $('axis').classList.remove('ticks');
      $('axis').innerHTML = res.timeline.map(s => `<span style="flex:${s.end - s.start}">${s.start}</span>`).join('') + `<span>${res.total_time}</span>`;
    }
    this.last = res;
    this.renderRows();
    $('m-wait').textContent = res.avg_waiting.toFixed(2);
    $('m-turn').textContent = res.avg_turnaround.toFixed(2);
    $('m-total').textContent = res.total_time;
    const work = this.jobs.reduce((a, j) => a + j.burst, 0);
    $('pills').innerHTML = [
      ['Jobs', this.jobs.length], ['Total CPU work', work],
      ['Average response time', res.avg_response.toFixed(2)], ['CPU utilisation', res.cpu_utilization.toFixed(1) + '%'],
      ['Throughput', res.throughput + ' jobs/unit'], ['Context switches', res.context_switches],
    ].map(([l, v]) => `<div class="pill">${l}<b>${v}</b></div>`).join('');
  },

  sort: { key: 'idx', dir: 1 },

  // Jobs table, sortable by any column. 'idx' = original (arrival) order.
  renderRows() {
    const body = document.getElementById('sched-body');
    if (!body || !this.last) return;
    const { key, dir } = this.sort;
    const rows = this.last.jobs.map(j => ({ ...j, idx: this.idx[j.job_id] ?? 0 }));
    rows.sort((a, b) => {
      const x = key === 'name' ? a.name.localeCompare(b.name) : a[key] - b[key];
      return (x || a.idx - b.idx) * dir;
    });
    document.querySelectorAll('#sched-head th').forEach(th => {
      th.classList.toggle('asc', th.dataset.k === key && dir === 1);
      th.classList.toggle('desc', th.dataset.k === key && dir === -1);
    });
    body.innerHTML = rows.map(j => `
      <tr><td><span class="chip" style="background:${this.colorFor(j.job_id)}">${UI.esc(j.job_id)}</span></td><td>${UI.esc(j.name)}</td>
      <td class="num">${j.arrival}</td><td class="num">${j.burst}</td><td class="num">${j.priority}</td>
      <td class="num">${j.waiting}</td><td class="num">${j.turnaround}</td><td class="num">${j.response}</td></tr>`).join('');
  },

  async compare() {
    const $ = id => document.getElementById(id);
    if (!$('cmp-body') || this.mode !== 'backend') return;
    const quantum = Math.max(1, Number($('quantum').value) || 1);
    let data;
    try {
      data = await apiPost('/scheduler/compare', this.payload({ quantum }));
    } catch {
      this.switchToBrowser();
      return;
    }
    if (!$('cmp-body')) return;
    const names = Object.fromEntries(this.algos.map(a => [a.key, a.name]));
    const lowest = k => Math.min(...data.results.map(r => r[k]));
    // value, a star if it is the lowest, otherwise how much worse than the lowest (in %)
    const cell = (r, k, fmt = v => v) => {
      const best = r[k] === lowest(k);
      const worse = !best && lowest(k) > 0 ? `<small class="delta">+${Math.round((r[k] / lowest(k) - 1) * 100)}%</small>` : '';
      return `<td class="num ${best ? 'best-cell' : ''}">${fmt(r[k])}${best ? ' &#9733;' : worse}</td>`;
    };
    $('cmp-body').innerHTML = data.results.map(r => `
      <tr><td><b>${UI.esc(r.algorithm)}</b> <span class="muted">${UI.esc(names[r.algorithm] || '')}${r.quantum ? ' (q=' + r.quantum + ')' : ''}</span></td>
      ${cell(r, 'avg_waiting', v => v.toFixed(2))}${cell(r, 'avg_turnaround', v => v.toFixed(2))}${cell(r, 'avg_response', v => v.toFixed(2))}
      ${cell(r, 'max_waiting')}
      <td class="num">${r.cpu_utilization.toFixed(1)}%</td>
      ${cell(r, 'context_switches')}</tr>`).join('');
  },

  // Small sets use the brand palette; big sets spread hues across violet to pink so neighbours stay distinguishable.
  colorFor(id) {
    const i = this.idx[id] ?? 0;
    if (this.jobs.length <= this.colors.length) return this.colors[i];
    return `hsl(${255 + (i * 37) % 85} 62% ${38 + (i * 13) % 26}%)`;
  },

  setWorkload(key) {
    this.workload = key;
    const preset = Workload.PRESETS.find(p => p.key === key);
    this.jobs = key === 'sample' ? this.SAMPLE : Workload.generate(preset.n, this.seed);
    this.idx = Object.fromEntries(this.jobs.map((j, i) => [j.id, i]));
    const random = key !== 'sample';
    document.getElementById('seed-wrap').style.display = random ? '' : 'none';
    document.getElementById('reshuffle').style.display = random ? '' : 'none';
    document.getElementById('seed').value = this.seed;
  },

  async mount() {
    const $ = id => document.getElementById(id);
    this.setWorkload(this.workload);
    this.mode = 'browser';
    this.algos = this.BROWSER_ALGOS.map(([key, name]) => ({ key, name }));
    this.fillSelect();
    try {
      const list = await apiGet('/scheduler/algorithms');
      if (!$('algo')) return;
      this.algos = list.map(a => ({ key: a.key, name: a.name }));
      this.mode = 'backend';
      this.fillSelect();
    } catch { /* stay in browser mode */ }
    if (!$('algo')) return; // navigated away while waiting
    this.setBadge();
    if (this.mode === 'browser') { $('cmp-note').style.display = ''; $('cmp-wrap').style.display = 'none'; }
    $('sched-head').addEventListener('click', e => {
      const th = e.target.closest('th');
      if (!th) return;
      const key = th.dataset.k;
      this.sort = { key, dir: this.sort.key === key ? -this.sort.dir : (key === 'idx' || key === 'name' ? 1 : -1) };
      this.renderRows();
    });
    let timer;
    const refresh = () => { this.draw(); clearTimeout(timer); timer = setTimeout(() => this.compare(), 250); };
    $('workload').addEventListener('change', () => { this.setWorkload($('workload').value); refresh(); });
    $('seed').addEventListener('input', () => { this.seed = Math.max(0, Math.floor(Number($('seed').value) || 0)); this.setWorkload(this.workload); refresh(); });
    $('reshuffle').addEventListener('click', () => { this.seed = Math.floor(Math.random() * 1e6); this.setWorkload(this.workload); refresh(); });
    $('algo').addEventListener('change', () => this.draw());
    $('quantum').addEventListener('input', () => { this.draw(); clearTimeout(timer); timer = setTimeout(() => this.compare(), 250); });
    // ---- Linux kernel view: live /proc data plus real multi-process experiments ----
    const fmtB = b => b > 2 ** 30 ? (b / 2 ** 30).toFixed(1) + ' GB' : Math.round(b / 2 ** 20) + ' MB';
    const lxPoll = async () => {
      if (!$('lx-stats')) return clearInterval(this._lx);
      try {
        const s = await apiGet('/linux/stats');
        const b = $('lx-badge');
        if (!s.available) { b.className = 'badge plain warn'; b.textContent = s.platform + ': /proc not available'; }
        else { b.className = 'badge plain ok'; b.textContent = 'Linux ' + s.kernel; }
        const pill = (k, v) => `<span class="pill">${k}<b>${v}</b></span>`;
        $('lx-stats').innerHTML = s.available
          ? pill('CPU', s.cpu + '%') + pill('Memory', s.memory.percent + '% (' + fmtB(s.memory.used) + ')') + pill('Load', s.load.load1 + ' / ' + s.load.load5 + ' / ' + s.load.load15)
            + pill('Running tasks', s.load.running + ' of ' + s.load.tasks) + pill('Server PID', s.pid) + pill('Threads', s.process.threads)
            + pill('Context switches', s.process.voluntary_ctxt + ' vol / ' + s.process.involuntary_ctxt + ' invol') + pill('Scheduler', (s.sched.policy || '-') + ', nice ' + (s.sched.nice ?? '-'))
          : pill('System', s.platform) + pill('CPUs', s.cpus) + pill('Server PID', s.pid) + `<span class="muted">${UI.esc(s.note || '')} Run the backend on Linux to see live kernel data.</span>`;
        $('lx-cores').innerHTML = (s.cores || []).map((c, i) => `<div class="lx-core" title="CPU ${i}: ${c}%"><i style="height:${Math.max(3, c)}%"></i><span>${i}</span></div>`).join('');
      } catch { $('lx-badge').className = 'badge plain warn'; $('lx-badge').textContent = 'backend offline'; $('lx-stats').innerHTML = '<span class="muted">Start the Python backend to see kernel data.</span>'; }
    };
    clearInterval(this._lx); lxPoll(); this._lx = setInterval(lxPoll, 1500);
    const pillx = (k, v, c) => `<span class="pill"${c ? ` style="color:var(--${c})"` : ''}>${k}<b>${v}</b></span>`;
    const showRace = r => pillx('', r.use_lock ? 'With semaphore' : 'Without semaphore') + pillx('Expected', r.expected) + pillx('Actual', r.actual)
      + pillx('', r.correct ? 'Correct: no updates lost' : r.lost_updates + ' updates lost (race condition)', r.correct ? 'ok' : 'bad') + pillx('PIDs', r.pids.join(', ')) + pillx('Time', r.ms + ' ms');
    const raceBtn = useLock => async () => { $('lx-out').innerHTML = '<span class="muted">Starting 4 processes...</span>';
      try { $('lx-out').innerHTML = showRace(await apiGet('/linux/process-race?use_lock=' + useLock)); } catch { $('lx-out').innerHTML = '<span class="muted">Start the Python backend to run this.</span>'; } };
    $('lx-race0').addEventListener('click', raceBtn(false)); $('lx-race1').addEventListener('click', raceBtn(true));
    $('lx-pay').addEventListener('click', async () => {
      $('lx-out').innerHTML = '<span class="muted">Starting 3 worker processes...</span>';
      try {
        const r = await apiPost('/linux/disburse?workers=3');
        $('lx-out').innerHTML = pillx('Paid', r.paid + ' of ' + (r.paid + r.failed), r.failed ? 'bad' : 'ok') + pillx('Balance', r.balance_exact ? 'exact' : 'MISMATCH', r.balance_exact ? 'ok' : 'bad')
          + r.workers.map(w => pillx('Worker pid ' + w.pid, 'paid ' + w.paid + (w.cpu != null ? ', core ' + w.cpu : '') + (w.nice != null ? ', nice ' + w.nice : ''))).join('') + pillx('Time', r.ms + ' ms');
      } catch { $('lx-out').innerHTML = '<span class="muted">Start the Python backend to run this.</span>'; }
    });
    const race = async useLock => {
      const out = $('race-out'); out.innerHTML = '<span class="muted">Running 4 real threads...</span>';
      try {
        const r = await apiGet('/sync/race-demo?use_lock=' + useLock);
        out.innerHTML = `<span class="pill">${r.use_lock ? 'With mutex' : 'Without mutex'}</span><span class="pill">Expected ${r.expected}</span><span class="pill">Actual ${r.actual}</span>`
          + `<span class="pill" style="color:var(--${r.correct ? 'ok' : 'bad'})">${r.correct ? 'Correct: no updates lost' : r.lost_updates + ' updates lost (race condition)'}</span><span class="pill">${r.ms} ms</span>`;
      } catch { out.innerHTML = '<span class="muted">Start the Python backend to run this demo.</span>'; }
    };
    $('race-lock').addEventListener('click', () => race(true));
    $('race-nolock').addEventListener('click', () => race(false));
    this.draw();
    this.compare();
  },
};
