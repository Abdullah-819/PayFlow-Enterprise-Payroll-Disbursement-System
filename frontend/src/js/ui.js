const ICONS = {
  dashboard: '<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="5" rx="1.5"/><rect x="14" y="12" width="7" height="9" rx="1.5"/><rect x="3" y="16" width="7" height="5" rx="1.5"/>',
  employees: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.9M16 3.1a4 4 0 0 1 0 7.8"/>',
  payroll: '<rect x="2" y="5" width="20" height="14" rx="2.5"/><path d="M2 10h20"/><path d="M6 15h4"/>',
  payslips: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  oslab: '<rect x="4" y="4" width="16" height="16" rx="2.5"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3"/>',
  money: '<path d="M12 2v20M17 6.5C17 4.6 14.8 3.5 12 3.5S7 4.6 7 6.5 9.2 9.5 12 10.5s5 1.9 5 4-2.2 3-5 3-5-1.1-5-3"/>',
  check: '<path d="M20 6 9 17l-5-5"/>',
  pipeline: '<circle cx="5" cy="6" r="2.5"/><circle cx="5" cy="18" r="2.5"/><circle cx="19" cy="12" r="2.5"/><path d="M7.5 6H11a4 4 0 0 1 4 4v.5M7.5 18H11a4 4 0 0 0 4-4v-.5"/>',
  report: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
  x: '<circle cx="12" cy="12" r="9"/><path d="m15 9-6 6M9 9l6 6"/>',
  minus: '<circle cx="12" cy="12" r="9"/><path d="M8 12h8"/>',
  send: '<path d="m22 2-7 20-4-9-9-4z"/><path d="M22 2 11 13"/>',
  info: '<circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/>',
  wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5"/><path d="M16 13h2"/>',
  lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  calc: '<rect x="5" y="2" width="14" height="20" rx="2.5"/><path d="M8 6h8M8 11h.01M12 11h.01M16 11h.01M8 15h.01M12 15h.01M16 15h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  eye: '<path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
  shield: '<path d="M12 2 4 5v6c0 5 3.5 9 8 11 4.5-2 8-6 8-11V5z"/><path d="m9 12 2 2 4-4"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  reset: '<path d="M3 12a9 9 0 1 0 3-6.7L3 8"/><path d="M3 3v5h5"/>',
  moon: '<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>',
  sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
};

const UI = {
  icon(name) {
    return `<svg viewBox="0 0 24 24" fill="none" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] || ''}</svg>`;
  },
  esc(v) {
    return String(v).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  },
  money(n) {
    return 'Rs ' + Number(n).toLocaleString('en-PK', { maximumFractionDigits: 0 });
  },
  header(title, subtitle) {
    return `<div class="page-head"><h1>${UI.esc(title)}</h1>${subtitle ? `<p>${UI.esc(subtitle)}</p>` : ''}</div>`;
  },
  badge(text, kind) {
    return `<span class="badge ${kind}">${UI.esc(text)}</span>`;
  },
  statusBadge(s) {
    const map = { Active: 'ok', 'On Leave': 'warn', Terminated: 'bad', Paid: 'ok', Pending: 'warn', Failed: 'bad', Processing: 'info' };
    return UI.badge(s, map[s] || 'info');
  },
  // Bento stat tile. span = grid width class (c3, c4, ...). id lets a page update the value later.
  stat(label, value, icon, tint, sub = '', span = 'c3', id = '') {
    return `<div class="card stat-tile ${span}"><div class="st-top"><span class="stat-label">${UI.esc(label)}</span>
      <div class="stat-icon ${tint || 'indigo'}">${UI.icon(icon || 'money')}</div></div>
      <div><div class="stat-value" ${id ? `id="${id}"` : ''}>${UI.esc(value)}</div>${sub ? `<div class="stat-sub">${UI.esc(sub)}</div>` : ''}</div></div>`;
  },
  avatar(name) {
    const palette = ['#9400D3', '#7b2fbf', '#a73bb8', '#6a3dd1', '#8e3fa3', '#b0309e', '#5b3fb5'];
    const hue = [...name].reduce((a, c) => a + c.charCodeAt(0), 0) % palette.length;
    const initials = name.split(' ').map(w => w[0]).slice(0, 2).join('').toUpperCase();
    return `<span class="av" style="background:${palette[hue]}">${UI.esc(initials)}</span>`;
  },
  note(text) {
    return `<div class="note">${UI.icon('info')}<span>${UI.esc(text)}</span></div>`;
  },
};
