const EmployeesPage = {
  employees: [],
  async render() {
    this.employees = await apiOrMock('/employees', MOCK.employees);
    const depts = [...new Set(this.employees.map(e => e.department))];
    return `
      ${UI.header('Employees', 'Manage your workforce and salary structures')}
      <div class="card">
        <div class="toolbar">
          <input id="emp-search" placeholder="Search by name..." style="min-width:240px">
          <select id="emp-dept"><option value="">All departments</option>${depts.map(d => `<option>${UI.esc(d)}</option>`).join('')}</select>
          <span class="muted" id="emp-count" style="margin-left:auto"></span>
        </div>
        <div class="table-wrap"><table>
          <thead><tr><th>Employee</th><th>Department</th><th class="num">Basic</th><th class="num">Allowances</th><th>Status</th></tr></thead>
          <tbody id="emp-body"></tbody>
        </table></div>
      </div>`;
  },
  mount() {
    const draw = () => {
      const q = document.getElementById('emp-search').value.toLowerCase();
      const d = document.getElementById('emp-dept').value;
      const rows = this.employees.filter(e => e.name.toLowerCase().includes(q) && (!d || e.department === d));
      document.getElementById('emp-count').textContent = rows.length + ' employees';
      document.getElementById('emp-body').innerHTML = rows.map(e => `
        <tr><td><div class="person">${UI.avatar(e.name)}<div>${UI.esc(e.name)}<div class="muted" style="font-weight:400;font-size:.8rem">${UI.esc(e.designation)}</div></div></div></td>
        <td>${UI.esc(e.department)}</td>
        <td class="num">${UI.money(e.basic)}</td><td class="num">${UI.money(e.allowances)}</td><td>${UI.statusBadge(e.status)}</td></tr>`).join('')
        || '<tr><td colspan="5" class="muted" style="text-align:center;padding:2rem">No employees found</td></tr>';
    };
    document.getElementById('emp-search').addEventListener('input', draw);
    document.getElementById('emp-dept').addEventListener('change', draw);
    draw();
  },
};
