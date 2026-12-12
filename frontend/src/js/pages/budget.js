const BudgetPage = {
  async render() {
    return Budget.isSet() ? this.overview() : this.setup();
  },

  setup() {
    const chips = [1000000, 2500000, 5000000, 10000000];
    return `
      ${UI.header('Budget', 'Set the company budget that salaries are paid from')}
      <div class="bento">
        <div class="card c7 tile-flex">
          <div class="tile-title"><h2>Set company budget</h2></div>
          <p class="muted" style="margin-top:0">This is the company's account balance. You set it once, then every salary payment is deducted from it automatically and the Dashboard stays up to date.</p>
          <label class="field-label" for="b-amount">Budget amount</label>
          <div class="money-input"><span>Rs</span><input id="b-amount" inputmode="numeric" placeholder="e.g. 5,000,000" autocomplete="off"></div>
          <div class="chips">${chips.map(v => `<button type="button" class="chip-btn" data-v="${v}">${UI.money(v)}</button>`).join('')}</div>
          <p class="form-err" id="b-err"></p>
          <div><button id="b-set">Set company budget</button></div>
        </div>
        <div class="card c5">
          <div class="tile-title"><h2>How it works</h2></div>
          <ol class="how">
            <li><b>Set the budget</b><span>The starting balance of the company account.</span></li>
            <li><b>Run payroll</b><span>Each employee's net pay is deducted when it is disbursed.</span></li>
            <li><b>Track it</b><span>The Dashboard shows the live balance and the ledger lists every movement.</span></li>
          </ol>
        </div>
      </div>`;
  },

  async overview() {
    const emps = await apiOrMock('/employees', MOCK.employees);
    const netRun = emps.filter(e => e.status === 'Active').reduce((a, e) => a + calcPayroll(e).net, 0);
    const s = Budget.state(), t = Budget.totals();
    const remainPct = Math.max(0, Math.min(100, t.funded ? s.balance / t.funded * 100 : 0));
    const runs = netRun ? (s.balance / netRun).toFixed(1) : '-';
    const typeBadge = { initial: ['Initial', 'info'], deposit: ['Added', 'ok'], withdraw: ['Deducted', 'warn'], payroll: ['Payroll', 'bad'] };
    const rows = s.ledger.map(e => {
      const [label, kind] = typeBadge[e.type] || [e.type, 'info'];
      const when = new Date(e.at).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
      return `<tr><td class="muted" style="white-space:nowrap">${when}</td><td>${UI.esc(e.label)}</td><td>${UI.badge(label, kind)}</td>
        <td class="num ${e.amount >= 0 ? 'amt-pos' : 'amt-neg'}">${e.amount >= 0 ? '+' : '-'}${UI.money(Math.abs(e.amount))}</td>
        <td class="num">${UI.money(e.balanceAfter)}</td></tr>`;
    }).join('');
    return `
      ${UI.header('Budget', 'Company account balance and every movement on it')}
      <div class="bento">
        <div class="card hero c6 r2">
          <div>
            <div class="stat-label">Available balance</div>
            <div class="big">${UI.money(s.balance)}</div>
            <div class="stat-sub">${runs} payroll runs of ${UI.money(netRun)} covered</div>
          </div>
          <div>
            <div class="stack"><i style="width:${remainPct}%;background:var(--hero-a)"></i><i style="width:${100 - remainPct}%;background:var(--hero-b)"></i></div>
            <div class="legend"><span style="--c:var(--hero-a)">Available ${remainPct.toFixed(0)}%</span><span style="--c:var(--hero-b)">Deducted ${(100 - remainPct).toFixed(0)}%</span></div>
          </div>
        </div>
        ${UI.stat('Initial budget', UI.money(s.initial), 'shield', 'indigo', 'set at the start')}
        ${UI.stat('Funds added', UI.money(t.added), 'send', 'green', 'top-ups since setup')}
        ${UI.stat('Paid as salaries', UI.money(t.payroll), 'payroll', 'rose', 'deducted by payroll runs')}
        ${UI.stat('Total deducted', UI.money(t.deducted), 'minus', 'amber', 'salaries + manual')}
        <div class="card c5 tile-flex">
          <div class="tile-title"><h2>Adjust funds</h2></div>
          <label class="field-label" for="a-amount">Amount</label>
          <div class="money-input"><span>Rs</span><input id="a-amount" inputmode="numeric" placeholder="0" autocomplete="off"></div>
          <label class="field-label" for="a-note" style="margin-top:.8rem">Note (optional)</label>
          <input id="a-note" placeholder="e.g. Bank top-up" maxlength="60" style="width:100%">
          <p class="form-err" id="a-err"></p>
          <div class="toolbar" style="margin:0"><button id="a-add">Add funds</button><button id="a-sub" class="secondary">Deduct</button></div>
          <div style="margin-top:auto;padding-top:1.1rem"><button id="b-reset" class="secondary danger">Reset budget</button></div>
        </div>
        <div class="card c7">
          <div class="tile-title"><h2>Ledger</h2><span class="muted" style="font-size:.85rem">${s.ledger.length} entries</span></div>
          <div class="table-wrap ledger"><table>
            <thead><tr><th>When</th><th>Description</th><th>Type</th><th class="num">Amount</th><th class="num">Balance</th></tr></thead>
            <tbody>${rows}</tbody>
          </table></div>
        </div>
      </div>`;
  },

  // "5,000,000" -> 5000000
  parse(v) { return Number(String(v).replace(/[^\d]/g, '')); },
  bindMoneyInput(input) {
    input.addEventListener('input', () => {
      const n = this.parse(input.value);
      input.value = n ? n.toLocaleString('en-US') : '';
    });
  },

  mount() {
    const $ = id => document.getElementById(id);
    const fail = (id, e) => { $(id).textContent = e.message; };
    if (!Budget.isSet()) {
      this.bindMoneyInput($('b-amount'));
      document.querySelectorAll('.chip-btn').forEach(b => b.addEventListener('click', () => {
        $('b-amount').value = Number(b.dataset.v).toLocaleString('en-US');
      }));
      $('b-set').addEventListener('click', () => {
        try { Budget.setInitial(this.parse($('b-amount').value)); renderRoute(); } catch (e) { fail('b-err', e); }
      });
      $('b-amount').addEventListener('keydown', e => { if (e.key === 'Enter') $('b-set').click(); });
      return;
    }
    this.bindMoneyInput($('a-amount'));
    const adjust = (fn) => () => {
      try { fn(this.parse($('a-amount').value), $('a-note').value.trim()); renderRoute(); } catch (e) { fail('a-err', e); }
    };
    $('a-add').addEventListener('click', adjust((n, note) => Budget.deposit(n, note)));
    $('a-sub').addEventListener('click', adjust((n, note) => Budget.withdraw(n, note)));
    $('b-reset').addEventListener('click', () => {
      if (confirm('Reset the budget? This clears the balance and the whole ledger.')) { Budget.reset(); renderRoute(); }
    });
  },
};
