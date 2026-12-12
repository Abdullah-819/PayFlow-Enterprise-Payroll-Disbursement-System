function setTheme(t) {
  document.documentElement.dataset.theme = t;
  localStorage.setItem('theme', t);
  document.getElementById('theme-btn').innerHTML = UI.icon(t === 'dark' ? 'sun' : 'moon');
}

function updateBalanceChip() {
  const el = document.getElementById('top-bal');
  el.textContent = Budget.isSet() ? UI.money(Budget.balance()) : 'Not set';
  el.parentElement.classList.toggle('unset', !Budget.isSet());
}
window.addEventListener('budget:change', updateBalanceChip);
updateBalanceChip();

buildNav();
document.getElementById('today').textContent =
  new Date().toLocaleDateString('en', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
setTheme(localStorage.getItem('theme') || 'light');
document.getElementById('theme-btn').addEventListener('click', () =>
  setTheme(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'));

const statusBox = document.getElementById('status-box');
apiGet('/health')
  .then(d => { document.getElementById('status').textContent = 'online'; statusBox.classList.add('online'); })
  .catch(() => { document.getElementById('status').textContent = 'offline (demo data)'; statusBox.classList.add('offline'); });

renderRoute();
