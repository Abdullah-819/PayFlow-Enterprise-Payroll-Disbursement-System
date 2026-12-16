const routes = {
  '/pipeline': PipelinePage,
  '/dashboard': DashboardPage,
  '/employees': EmployeesPage,
  '/budget': BudgetPage,
  '/payroll': PayrollPage,
  '/results': ResultsPage,
  '/payslips': PayslipsPage,
  '/oslab': OSLabPage,
};

const NAV = [
  ['/pipeline', 'Pipeline', 'pipeline'],
  ['/dashboard', 'Dashboard', 'dashboard'],
  ['/employees', 'Employees', 'employees'],
  ['/budget', 'Budget', 'wallet'],
  ['/payroll', 'Payroll Run', 'payroll'],
  ['/results', 'Run Results', 'report'],
  ['/payslips', 'Payslips', 'payslips'],
  ['/oslab', 'OS Lab', 'oslab'],
];

function buildNav() {
  document.getElementById('nav').innerHTML = NAV.map(([href, label, icon]) =>
    `<a href="#${href}">${UI.icon(icon)}<span>${label}</span></a>`).join('');
}

async function renderRoute() {
  const path = location.hash.slice(1) || '/dashboard';
  const page = routes[path] || routes['/dashboard'];
  document.querySelectorAll('#nav a').forEach(a =>
    a.classList.toggle('active', a.getAttribute('href') === '#' + path));
  const view = document.getElementById('view');
  view.innerHTML = '<p class="muted">Loading...</p>';
  view.innerHTML = await page.render();
  view.style.animation = 'none'; void view.offsetWidth; view.style.animation = '';
  if (page.mount) page.mount(view);
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', renderRoute);
