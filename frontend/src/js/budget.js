// Company budget / account balance store.
// Kept in localStorage until the backend has a ledger endpoint.
// Every change goes through this module so the Dashboard, Budget and Payroll pages always agree.
const Budget = {
  KEY: 'payflow.budget',
  _s: null,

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
  _save() {
    localStorage.setItem(this.KEY, JSON.stringify(this._s));
    window.dispatchEvent(new CustomEvent('budget:change'));
  },
  isSet() { return this.state().set; },
  balance() { return this.state().balance; },

  _record(type, amount, label) {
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
    this._record('initial', amount, 'Initial company budget');
  },
  deposit(amount, note) { this._check(amount); this._record('deposit', amount, note || 'Funds added'); },
  withdraw(amount, note) {
    this._check(amount);
    if (amount > this.balance()) throw new Error('Not enough balance for this deduction.');
    this._record('withdraw', -amount, note || 'Manual deduction');
  },
  pay(name, amount) {
    if (!this.isSet()) throw new Error('Budget is not set.');
    this._record('payroll', -amount, 'Salary: ' + name);
  },
  reset() { this._s = this._empty(); this._save(); },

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
