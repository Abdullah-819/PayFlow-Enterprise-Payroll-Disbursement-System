// Company budget / account balance store.
// The Python backend (/api/budget) is the source of truth when it is online; localStorage is the offline fallback.
// Every change goes through this module so the Dashboard, Budget and Payroll pages always agree.
const Budget = {
  KEY: 'payflow.budget',
  _s: null,
  remote: false,

  _fromServer(s) {
    return { set: s.set, initial: s.initial, balance: s.balance,
      ledger: s.ledger.map(e => ({ id: e.id, type: e.type, amount: e.amount, label: e.label, balanceAfter: e.balance_after, at: e.at })) };
  },
  // Load the budget from the server before the first page renders. A budget that only exists locally is migrated up once.
  async hydrate() {
    try {
      let s = await apiGet('/budget');
      const local = this.state();
      if (!s.set && local.set) s = await apiPost('/budget', { amount: Math.max(1, Math.round(local.balance)) });
      this._s = this._fromServer(s); this.remote = true;
      localStorage.setItem(this.KEY, JSON.stringify(this._s));
    } catch { this.remote = false; }
    window.dispatchEvent(new CustomEvent('budget:change'));
  },
  // Mirror a change to the server, then adopt the server's state (it is the authority).
  _push(method, path, body) {
    if (!this.remote) return;
    apiSend(method, path, body).then(s => { this._s = this._fromServer(s); this._save(true); })
      .catch(() => { /* keep the local copy; it is re-synced on the next load */ });
  },
  // Used by the payroll run: the server already debited this payment, just show the new balance.
  applyServerBalance(balance) { this.state().balance = balance; this._save(true); },
  replaceFromServer(s) { this._s = this._fromServer(s); this._save(true); },

  _empty() { return { set: false, initial: 0, balance: 0, ledger: [] }; },
  state() {
    if (!this._s) {
      try {
        const s = JSON.parse(localStorage.getItem(this.KEY));
        this._s = s && s.set && Array.isArray(s.ledger) ? s : this._empty();
      } catch { this._s = this._empty(); }
    }
    return this._s;
  },
  _save(fromServer) {
    localStorage.setItem(this.KEY, JSON.stringify(this._s));
    window.dispatchEvent(new CustomEvent('budget:change'));
  },
  isSet() { return this.state().set; },
  balance() { return this.state().balance; },

  _record(type, amount, label, local = true) {
    const s = this.state();
    s.balance += amount;
    s.ledger.unshift({ id: Date.now() + Math.random(), type, amount, label, balanceAfter: s.balance, at: new Date().toISOString() });
    if (s.ledger.length > 500) s.ledger.length = 500;
    this._save();
  },
  _check(amount) {
    if (!Number.isFinite(amount) || amount <= 0) throw new Error('Enter an amount greater than zero.');
    if (amount > 1e12) throw new Error('That amount is too large.');
  },

  // One-time setup. Later changes are deposits / deductions so the history stays auditable.
  setInitial(amount) {
    if (this.isSet()) throw new Error('The budget is already set.');
    this._check(amount);
    this._s = { set: true, initial: amount, balance: 0, ledger: [] };
    this._record('initial', amount, 'Initial company budget', true);
    this._push('POST', '/budget', { amount: Math.round(amount) });
  },
  deposit(amount, note) { this._check(amount); this._record('deposit', amount, note || 'Funds added'); this._push('POST', '/budget/deposit', { amount: Math.round(amount), note: note || '' }); },
  withdraw(amount, note) {
    this._check(amount);
    if (amount > this.balance()) throw new Error('Not enough balance for this deduction.');
    this._record('withdraw', -amount, note || 'Manual deduction');
    this._push('POST', '/budget/withdraw', { amount: Math.round(amount), note: note || '' });
  },
  pay(name, amount) {
    if (!this.isSet()) throw new Error('Budget is not set.');
    this._record('payroll', -amount, 'Salary: ' + name);
  },
  reset() { this._s = this._empty(); this._save(); this._push('DELETE', '/budget'); },

  totals() {
    const l = this.state().ledger;
    const sum = fn => l.filter(fn).reduce((a, e) => a + Math.abs(e.amount), 0);
    return {
      added: sum(e => e.type === 'deposit'),
      payroll: sum(e => e.type === 'payroll'),
      deducted: sum(e => e.type === 'payroll' || e.type === 'withdraw'),
      funded: this.state().initial + sum(e => e.type === 'deposit'),
    };
  },
};
