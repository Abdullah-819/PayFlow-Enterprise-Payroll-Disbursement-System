const routes = {
  '/dashboard': DashboardPage,
  '/employees': EmployeesPage,
  '/payroll': PayrollPage,
  '/payslips': PayslipsPage,
  '/oslab': OSLabPage,
};

async function renderRoute() {
  const path = location.hash.slice(1) || '/dashboard';
  const page = routes[path] || routes['/dashboard'];
  document.querySelectorAll('#nav a').forEach(a =>
    a.classList.toggle('active', a.getAttribute('href') === '#' + path));
  const view = document.getElementById('view');
  view.innerHTML = '<p class="muted">Loading...</p>';
  view.innerHTML = await page.render();
  if (page.mount) page.mount(view);
}

window.addEventListener('hashchange', renderRoute);
