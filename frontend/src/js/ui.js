const UI = {
  esc(v) {
    return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },
  money(n) {
    return 'Rs ' + Number(n).toLocaleString('en-PK', { maximumFractionDigits: 0 });
  },
  badge(text, kind) {
    return `<span class="badge ${kind}">${UI.esc(text)}</span>`;
  },
  statusBadge(s) {
    const map = { Active: 'ok', 'On Leave': 'warn', Terminated: 'bad', Paid: 'ok', Pending: 'warn', Failed: 'bad', Processing: 'info' };
    return UI.badge(s, map[s] || 'info');
  },
  stat(label, value) {
    return `<div class="card"><div class="stat-label">${UI.esc(label)}</div><div class="stat-value">${UI.esc(value)}</div></div>`;
  },
};
