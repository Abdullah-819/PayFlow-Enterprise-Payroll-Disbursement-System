// Run Results: everything that was paid and everything that failed in the last payroll run.
const ResultsPage = {
  filter: 'all',
  q: '',

  load() {
    if (typeof PayrollPage !== 'undefined') {
      if (PayrollPage.lastRun) return PayrollPage.lastRun;
      // A run that is still in progress (or was left half-way) is shown as it stands.
      if (PayrollPage.rows && PayrollPage.rows.some(r => r.pay === 'Paid' || r.pay === 'Failed')) return PayrollPage.snapshot();
    }
    try { return JSON.parse(localStorage.getItem('payflow.lastRun')); } catch { return null; }
  },
  // Retrying needs the live run state, which only exists until the page is reloaded.
  canRetry() {
    return typeof PayrollPage !== 'undefined' && PayrollPage.rows && PayrollPage.failed && PayrollPage.failed.length > 0
      && PayrollPage.lastRun && PayrollPage.completed >= 5;
  },

  render() {
    const d = this.data = this.load();
    if (!d || !d.rows || !d.rows.length) {
      return `${UI.header('Run Results', 'Outcome of the last payroll run')}
        <div class="card res-empty rise" style="--i:0">${UI.icon('report')}<h2>No payroll run yet</h2>
        <p class="muted">Finish a run on the Payroll Run page and its results will appear here.</p><a class="hero-btn" href="#/payroll">Start a payroll run</a></div>`;
    }
    const rows = d.rows, n = rows.length;
    const paid = rows.filter(r => r.pay === 'Paid'), failed = rows.filter(r => r.pay === 'Failed');
    const sum = (list, k) => list.reduce((a, r) => a + r[k], 0);
    const rate = Math.round(paid.length / n * 100);
    const dur = Math.max(0, d.finishedAt - d.startedAt);
    const when = new Date(d.at);
    this.stats = { paidAmt: sum(paid, 'net'), unpaid: sum(failed, 'net'), withheld: sum(paid, 'tax') + sum(paid, 'pf'), rate };

    const reasons = {};
    failed.forEach(r => { reasons[r.reason || 'Unknown'] = (reasons[r.reason || 'Unknown'] || 0) + 1; });
    const reasonList = Object.entries(reasons).sort((a, b) => b[1] - a[1]);
    const depts = {};
    rows.forEach(r => { const o = depts[r.department] = depts[r.department] || { paid: 0, failed: 0 }; if (r.pay === 'Paid') o.paid++; else if (r.pay === 'Failed') o.failed++; });
    const deptList = Object.entries(depts).sort((a, b) => (b[1].paid + b[1].failed) - (a[1].paid + a[1].failed));
    const maxDept = Math.max(...deptList.map(([, o]) => o.paid + o.failed));
    const maxReason = reasonList.length ? reasonList[0][1] : 1;

    const stat = (label, id, sub, tone) => `<div class="rs ${tone || ''}"><span>${label}</span><b id="${id}">0</b>${sub ? `<small>${sub}</small>` : ''}</div>`;
    return `
      <div class="res-top rise" style="--i:0">
        <div class="page-head" style="margin:0"><h1>Run Results</h1><p>${when.toLocaleDateString('en-GB', { dateStyle: 'full' })} at ${when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' })} &middot; took ${PayrollPage.fmtDur(dur)}</p></div>
        <div class="res-actions">
          ${this.canRetry() ? `<button id="res-retry" class="retry-btn">Retry failed (${failed.length})</button>` : ''}
          <button id="res-csv" class="secondary">Export CSV</button>
          <a class="hero-btn ghost" href="#/payslips">View payslips</a>
          <button id="res-new">New run</button>
        </div>
      </div>

      <div class="card res-hero rise ${failed.length ? 'has-fail' : 'all-ok'}" style="--i:1">
        <div class="res-ring"><svg viewBox="0 0 120 120"><circle class="rr-bg" cx="60" cy="60" r="52"/><circle class="rr-fg ${rate >= 85 ? 'good' : rate >= 60 ? 'mid' : 'low'}" id="rr-fg" cx="60" cy="60" r="52" pathLength="100" stroke-dasharray="0 100"/></svg>
          <div class="rr-center"><b id="rr-pct">0%</b><span>paid</span></div></div>
        <div class="res-msg">
          <span class="res-chip ${failed.length ? 'bad' : 'ok'}">${failed.length ? failed.length + ' payment' + (failed.length > 1 ? 's' : '') + ' failed' : 'Perfect run'}</span>
          <h2>${failed.length ? `${paid.length} of ${n} salaries paid` : `All ${n} salaries paid`}</h2>
          <p class="muted">${failed.length ? 'The failed transfers did not touch the company balance. Retry them to pay the remaining employees.' : 'Every transfer went through and the company balance has been updated.'}</p>
        </div>
        <div class="res-stats">
          ${stat('Paid out', 'rs-paid', paid.length + ' employees', 'ok')}
          ${stat('Unpaid', 'rs-unpaid', failed.length + ' employees', failed.length ? 'bad' : '')}
          ${stat('Tax + PF withheld', 'rs-held', 'on paid salaries')}
          ${stat('Balance now', 'rs-bal', 'was ' + UI.money(d.startBalance))}
        </div>
      </div>

      <div class="bento res-bento">
        <div class="card c8 r2 rise res-table" style="--i:2">
          <div class="toolbar">
            <div class="seg" id="res-seg">
              <button data-f="all" class="on">All <b>${n}</b></button><button data-f="Paid">Paid <b>${paid.length}</b></button><button data-f="Failed">Failed <b>${failed.length}</b></button>
            </div>
            <input id="res-q" placeholder="Search employee..." style="min-width:180px;flex:1">
            <span class="muted" id="res-count"></span>
          </div>
          <div class="table-wrap res-scroll"><table>
            <thead><tr><th>Employee</th><th class="num">Gross</th><th class="num">Net</th><th>Status</th><th>Note</th></tr></thead>
            <tbody id="res-body"></tbody>
          </table></div>
        </div>
        <div class="card c4 rise" style="--i:3"><div class="tile-title"><h2>${failed.length ? 'Why payments failed' : 'Failures'}</h2></div>
          ${reasonList.length ? `<div class="bars">${reasonList.map(([k, v]) => `<div class="bar-row res-bar" style="grid-template-columns:1fr 26px"><div><div class="rb-label">${UI.esc(k)}</div><div class="bar-track"><div class="bar-fill bad" data-w="${v / maxReason * 100}" style="width:0"></div></div></div><span class="v">${v}</span></div>`).join('')}</div>`
            : `<div class="res-clean">${UI.icon('shield')}<b>No failures</b><span class="muted">Every bank transfer succeeded.</span></div>`}
        </div>
        <div class="card c4 rise" style="--i:4"><div class="tile-title"><h2>By department</h2></div>
          <div class="bars">${deptList.map(([k, o]) => `<div class="bar-row res-bar" style="grid-template-columns:1fr 54px"><div><div class="rb-label">${UI.esc(k)}</div>
            <div class="bar-track split2"><div class="bar-fill" data-w="${o.paid / maxDept * 100}" style="width:0"></div><div class="bar-fill bad" data-w="${o.failed / maxDept * 100}" style="width:0"></div></div></div>
            <span class="v">${o.paid}${o.failed ? `<em class="bad"> / ${o.failed}</em>` : ''}</span></div>`).join('')}</div>
          <div class="res-key"><span class="k ok"></span>paid <span class="k bad"></span>failed</div>
        </div>
      </div>`;
  },

  countUp(id, to, fmt, ms = 1100) {
    const el = document.getElementById(id);
    if (!el) return;
    let t0 = null, done = false;
    const step = now => {
      if (done) return;
      if (t0 === null) t0 = now;
      const p = Math.min(1, (now - t0) / ms);
      el.textContent = fmt(Math.round(to * (1 - Math.pow(1 - p, 3))));
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
    setTimeout(() => { done = true; if (el.isConnected) el.textContent = fmt(to); }, ms + 100);
  },

  drawRows() {
    const d = this.data, q = this.q.toLowerCase();
    const list = d.rows.filter(r => (this.filter === 'all' || r.pay === this.filter) && r.name.toLowerCase().includes(q));
    document.getElementById('res-count').textContent = list.length + ' shown';
    document.getElementById('res-body').innerHTML = list.map((r, i) => {
      const bad = r.pay === 'Failed', av = UI.avatar(r.name);
      const note = bad ? `<span class="res-reason">${UI.esc(r.reason || 'Transfer failed')}</span>` : r.attempts > 1 ? `<span class="muted">Paid on retry (${r.attempts} attempts)</span>` : '';
      return `<tr class="${bad ? 'row-miss' : ''}" style="${i < 14 ? `animation:fade .4s ${i * 35}ms both` : ''}">
        <td><div class="person">${bad ? av.replace('class="av"', 'class="av broken"') : av}<div>${UI.esc(r.name)}<div class="muted" style="font-weight:400;font-size:.78rem">${UI.esc((r.designation || '') + ' \u00b7 ' + r.department)}</div></div></div></td>
        <td class="num">${UI.money(r.gross)}</td>
        <td class="num"><b>${UI.money(r.net)}</b></td><td>${UI.statusBadge(r.pay)}</td><td>${note}</td></tr>`;
    }).join('') || '<tr><td colspan="5" class="muted" style="text-align:center;padding:2rem">Nothing to show</td></tr>';
  },

  exportCsv() {
    const esc = v => `"${String(v).replace(/"/g, '""')}"`;
    const head = ['Employee', 'Department', 'Designation', 'Gross', 'Tax', 'PF', 'Net', 'Status', 'Attempts', 'Failure reason'];
    const lines = [head.map(esc).join(',')].concat(this.data.rows.map(r =>
      [r.name, r.department, r.designation, r.gross, r.tax, r.pf, r.net, r.pay, r.attempts, r.reason].map(esc).join(',')));
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv' }));
    a.download = 'payroll-run-' + this.data.at.slice(0, 10) + '.csv';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  },

  mount() {
    if (!this.data || !document.getElementById('res-body')) return;
    this.filter = 'all'; this.q = '';
    this.drawRows();
    const s = this.stats;
    this.countUp('rs-paid', s.paidAmt, UI.money); this.countUp('rs-unpaid', s.unpaid, UI.money);
    this.countUp('rs-held', s.withheld, UI.money); this.countUp('rs-bal', this.data.endBalance, UI.money);
    this.countUp('rr-pct', s.rate, v => v + '%');
    requestAnimationFrame(() => setTimeout(() => {
      const fg = document.getElementById('rr-fg');
      if (fg) fg.setAttribute('stroke-dasharray', s.rate + ' 100');
      document.querySelectorAll('[data-w]').forEach(b => { b.style.width = b.dataset.w + '%'; });
    }, 350));
    document.getElementById('res-seg').addEventListener('click', ev => {
      const b = ev.target.closest('button'); if (!b) return;
      this.filter = b.dataset.f;
      document.querySelectorAll('#res-seg button').forEach(x => x.classList.toggle('on', x === b));
      this.drawRows();
    });
    document.getElementById('res-q').addEventListener('input', ev => { this.q = ev.target.value; this.drawRows(); });
    document.getElementById('res-csv').addEventListener('click', () => this.exportCsv());
    document.getElementById('res-new').addEventListener('click', () => { PayrollPage.resumeRetry = false; location.hash = '#/payroll'; });
    const retry = document.getElementById('res-retry');
    if (retry) retry.addEventListener('click', () => { PayrollPage.resumeRetry = true; location.hash = '#/payroll'; });
    if (s.rate === 100) PayFX.burst(document.querySelector('.res-ring'), ['#34d399', '#D3D3FF', '#ED80E9', '#fbbf24', '#9400D3'], 26, 120);
  },
};
