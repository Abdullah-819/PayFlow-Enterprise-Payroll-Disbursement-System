const EmployeesPage = {
  employees: [],
  async render() {
    const emps = this.employees = await apiOrMock('/employees', MOCK.employees);
    const active = emps.filter(e => e.status === 'Active');
    const depts = [...new Set(emps.map(e => e.department))];
    const avgBasic = Math.round(emps.reduce((a, e) => a + e.basic, 0) / emps.length);
    const cost = active.reduce((a, e) => a + e.basic + e.allowances, 0);

    const deptCount = depts.map(d => [d, emps.filter(e => e.department === d).length]).sort((a, b) => b[1] - a[1]);
    const maxC = Math.max(...deptCount.map(d => d[1]));
    const deptBars = deptCount.map(([d, n]) => `
      <div class="bar-row" style="grid-template-columns:90px 1fr 30px"><span>${UI.esc(d)}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${n / maxC * 100}%"></div></div><span class="v">${n}</span></div>`).join('');

    const bands = [['Below 100k', e => e.basic < 100000], ['100k - 150k', e => e.basic >= 100000 && e.basic < 150000], ['150k and above', e => e.basic >= 150000]];
    const bandColors = ['#0ea5e9', '#4f46e5', '#7c3aed'];
    const bandRows = bands.map(([label, fn], i) => {
      const n = emps.filter(fn).length;
      return `<div class="bar-row" style="grid-template-columns:105px 1fr 30px"><span>${label}</span>
        <div class="bar-track"><div class="bar-fill" style="width:${n / emps.length * 100}%;background:${bandColors[i]}"></div></div><span class="v">${n}</span></div>`;
    }).join('');

    return `
      ${UI.header('Employees', 'Manage your workforce and salary structures')}
      <div class="bento">
        ${UI.stat('Headcount', emps.length, 'employees', 'indigo', active.length + ' active')}
        ${UI.stat('Departments', depts.length, 'dashboard', 'sky', 'across the company')}
        ${UI.stat('Average basic salary', UI.money(avgBasic), 'money', 'green', 'per employee')}
        ${UI.stat('Monthly gross cost', UI.money(cost), 'send', 'amber', 'active employees')}
        <div class="card c8 r2">
          <div class="toolbar">
            <input id="emp-search" placeholder="Search by name..." style="min-width:220px;flex:1">
            <select id="emp-dept"><option value="">All departments</option>${depts.map(d => `<option>${UI.esc(d)}</option>`).join('')}</select>
            <span class="muted" id="emp-count"></span>
          </div>
          <div class="table-wrap"><table>
            <thead><tr><th>Employee</th><th>Department</th><th class="num">Basic</th><th class="num">Allowances</th><th>Status</th></tr></thead>
            <tbody id="emp-body"></tbody>
          </table></div>
        </div>
        <div class="card c4 tile-flex"><div class="tile-title"><h2>Headcount by department</h2></div><div class="bars">${deptBars}</div></div>
        <div class="card c4 tile-flex"><div class="tile-title"><h2>Salary bands</h2></div><div class="bars">${bandRows}</div></div>
      </div>`;
  },
  mount() {
    const draw = () => {
      const q = document.getElementById('emp-search').value.toLowerCase();
      const d = document.getElementById('emp-dept').value;
      const rows = this.employees.filter(e => e.name.toLowerCase().includes(q) && (!d || e.department === d));
      document.getElementById('emp-count').textContent = rows.length + ' shown';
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
