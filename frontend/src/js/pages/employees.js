const EmployeesPage = {
  employees: [],
  async render() {
    this.employees = await apiOrMock('/employees', MOCK.employees);
    const depts = [...new Set(this.employees.map(e => e.department))];
    return `
      <h1>Employees</h1>
      <div class="toolbar">
        <input id="emp-search" placeholder="Search by name...">
        <select id="emp-dept"><option value="">All departments</option>${depts.map(d => `<option>${UI.esc(d)}</option>`).join('')}</select>
        <span class="muted" id="emp-count"></span>
      </div>
      <div class="card"><table>
        <thead><tr><th>Name</th><th>Department</th><th>Designation</th><th class="num">Basic</th><th class="num">Allowances</th><th>Status</th></tr></thead>
        <tbody id="emp-body"></tbody>
      </table></div>`;
  },
  mount() {
    const draw = () => {
      const q = document.getElementById('emp-search').value.toLowerCase();
      const d = document.getElementById('emp-dept').value;
      const rows = this.employees.filter(e => e.name.toLowerCase().includes(q) && (!d || e.department === d));
      document.getElementById('emp-count').textContent = rows.length + ' shown';
      document.getElementById('emp-body').innerHTML = rows.map(e => `
        <tr><td>${UI.esc(e.name)}</td><td>${UI.esc(e.department)}</td><td>${UI.esc(e.designation)}</td>
        <td class="num">${UI.money(e.basic)}</td><td class="num">${UI.money(e.allowances)}</td><td>${UI.statusBadge(e.status)}</td></tr>`).join('');
    };
    document.getElementById('emp-search').addEventListener('input', draw);
    document.getElementById('emp-dept').addEventListener('change', draw);
    draw();
  },
};
