// OS Lab: visualizes OS concepts. The scheduler below runs in the browser as a
// preview; it will be replaced by results from the backend scheduler module.
const OSLabPage = {
  jobs: [
    { id: 'P1', name: 'Engineering batch', arrival: 0, burst: 6, priority: 3 },
    { id: 'P2', name: 'Finance batch', arrival: 1, burst: 3, priority: 1 },
    { id: 'P3', name: 'HR batch', arrival: 2, burst: 8, priority: 4 },
    { id: 'P4', name: 'Executive salaries', arrival: 3, burst: 2, priority: 0 },
    { id: 'P5', name: 'Bonus payments', arrival: 4, burst: 4, priority: 2 },
  ],
  colors: ['#2f7dd1', '#2e9e5b', '#d98b1f', '#8e5bd1', '#c8453b'],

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

  async render() {
    const concepts = [
      ['Synchronization', 'Mutex-protected company balance, race-condition demo, producer-consumer, readers-writers'],
      ['Deadlock', 'Deadlock demo, detection and Banker\'s algorithm'],
      ['Memory management', 'Employee record cache with FIFO / LRU paging, page-fault count'],
      ['File system', 'Permissions, journaling for crash recovery, disk scheduling'],
      ['IPC', 'Message queue between the calculation and disbursement modules'],
    ];
    return `
      ${UI.header('OS Lab', 'Operating system concepts applied to payroll processing')}
      ${UI.note('Scheduler preview runs in the browser with sample jobs. It will be wired to the backend scheduler module.')}
      <div class="card">
        <h2>CPU Scheduling: payroll jobs</h2>
        <div class="toolbar">
          <select id="algo">
            <option value="FCFS">FCFS</option><option value="SJF">SJF (non-preemptive)</option>
            <option value="RR">Round Robin</option><option value="PRIORITY">Priority (lower = higher)</option>
          </select>
          <label class="muted" id="q-wrap" style="display:none">Quantum <input id="quantum" type="number" min="1" value="2" style="width:70px"></label>
        </div>
        <div class="gantt" id="gantt"></div>
        <div class="gantt-axis" id="axis"></div>
        <div class="table-wrap"><table style="margin-top:1.25rem">
          <thead><tr><th>Job</th><th>Name</th><th class="num">Arrival</th><th class="num">Burst</th><th class="num">Priority</th><th class="num">Waiting</th><th class="num">Turnaround</th></tr></thead>
          <tbody id="sched-body"></tbody>
        </table></div>
        <div class="avg-row" id="avg"></div>
      </div>
      <div class="card"><h2>Coming next</h2><div class="planned">
        ${concepts.map(c => `<div class="item"><b>${UI.esc(c[0])}</b><p>${UI.esc(c[1])}</p>${UI.badge('Planned', 'info')}</div>`).join('')}
      </div></div>`;
  },

  mount() {
    const draw = () => {
      const algo = document.getElementById('algo').value;
      document.getElementById('q-wrap').style.display = algo === 'RR' ? '' : 'none';
      const quantum = Math.max(1, Number(document.getElementById('quantum').value) || 1);
      const { timeline, stats, end } = this.simulate(algo, quantum);
      const colorOf = id => this.colors[this.jobs.findIndex(j => j.id === id) % this.colors.length];
      document.getElementById('gantt').innerHTML = timeline.map(s =>
        `<div class="seg" style="flex:${s.end - s.start};background:${colorOf(s.id)}" title="${s.id}: ${s.start}-${s.end}">${s.id}</div>`).join('');
      document.getElementById('axis').innerHTML = timeline.map(s =>
        `<span style="flex:${s.end - s.start}">${s.start}</span>`).join('') + `<span>${end}</span>`;
      document.getElementById('sched-body').innerHTML = this.jobs.map(j => `
        <tr><td><span class="chip" style="background:${colorOf(j.id)}">${j.id}</span></td><td>${UI.esc(j.name)}</td>
        <td class="num">${j.arrival}</td><td class="num">${j.burst}</td><td class="num">${j.priority}</td>
        <td class="num">${stats[j.id].wait}</td><td class="num">${stats[j.id].turnaround}</td></tr>`).join('');
      const n = this.jobs.length;
      const avgW = this.jobs.reduce((a, j) => a + stats[j.id].wait, 0) / n;
      const avgT = this.jobs.reduce((a, j) => a + stats[j.id].turnaround, 0) / n;
      document.getElementById('avg').innerHTML =
        `<div class="pill">Average waiting time<b>${avgW.toFixed(2)}</b></div><div class="pill">Average turnaround time<b>${avgT.toFixed(2)}</b></div><div class="pill">Total time<b>${end}</b></div>`;
    };
    document.getElementById('algo').addEventListener('change', draw);
    document.getElementById('quantum').addEventListener('input', draw);
    draw();
  },
};
