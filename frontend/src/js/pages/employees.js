const EmployeesPage = {
  employees: [],
  online: false,
  async render() {
    let emps;
    try { emps = await apiGet('/employees'); this.online = true; }
    catch { emps = MOCK.employees; this.online = false; }
    this.employees = emps;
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
    const bandColors = ['#a5a5f5', '#9400D3', '#ED80E9'];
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
            <button id="emp-add" ${this.online ? '' : 'disabled title="Backend offline: showing sample data"'}>+ Add employee</button>
          </div>
          <div class="table-wrap emp-scroll"><table>
            <thead><tr><th>Employee</th><th>Department</th><th class="num">Basic</th><th class="num">Allowances</th><th>Status</th><th></th></tr></thead>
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
        <td class="num">${UI.money(e.basic)}</td><td class="num">${UI.money(e.allowances)}</td><td>${UI.statusBadge(e.status)}</td>
        <td class="num" style="white-space:nowrap">${this.online ? `<button class="chip-btn" data-edit="${e.id}">Edit</button> <button class="chip-btn" data-del="${e.id}">Delete</button>` : ''}</td></tr>`).join('')
        || '<tr><td colspan="6" class="muted" style="text-align:center;padding:2rem">No employees found</td></tr>';
    };
    document.getElementById('emp-search').addEventListener('input', draw);
    document.getElementById('emp-dept').addEventListener('change', draw);
    draw();
    document.getElementById('emp-add').addEventListener('click', () => this.openForm());
    document.getElementById('emp-body').addEventListener('click', ev => {
      const edit = ev.target.closest('[data-edit]'), del = ev.target.closest('[data-del]');
      if (edit) this.openForm(this.employees.find(e => e.id == edit.dataset.edit));
      if (del) this.remove(this.employees.find(e => e.id == del.dataset.del));
    });
  },

  openForm(emp) {
    const e = emp || { name: '', department: '', designation: '', basic: '', allowances: 0, status: 'Active' };
    const dlg = document.createElement('dialog');
    dlg.className = 'emp-dialog';
    const f = (id, label, val, type = 'text') =>
      `<label class="fld"><span>${label}</span><input name="${id}" type="${type}" value="${UI.esc(String(val))}" ${type === 'number' ? 'min="0"' : ''} required></label>`;
    dlg.innerHTML = `<form method="dialog" novalidate>
      <h2>${emp ? 'Edit employee' : 'Add employee'}</h2>
      ${f('name', 'Full name', e.name)}
      <div class="fld-row">${f('department', 'Department', e.department)}${f('designation', 'Designation', e.designation)}</div>
      <div class="fld-row">${f('basic', 'Basic salary', e.basic, 'number')}${f('allowances', 'Allowances', e.allowances, 'number')}</div>
      <label class="fld"><span>Status</span><select name="status">${['Active', 'On Leave', 'Terminated']
        .map(s => `<option ${s === e.status ? 'selected' : ''}>${s}</option>`).join('')}</select></label>
      <div class="form-err" id="emp-err"></div>
      <div class="dlg-actions"><button type="button" class="chip-btn" id="emp-cancel">Cancel</button><button type="submit">${emp ? 'Save changes' : 'Add employee'}</button></div>
    </form>`;
    document.body.appendChild(dlg);
    dlg.showModal();
    const close = () => { dlg.close(); dlg.remove(); };
    dlg.querySelector('#emp-cancel').onclick = close;
    dlg.addEventListener('cancel', () => setTimeout(() => dlg.remove()));
    dlg.querySelector('form').addEventListener('submit', async ev => {
      ev.preventDefault();
      const fd = new FormData(ev.target);
      const body = {
        name: fd.get('name').trim(), department: fd.get('department').trim(), designation: fd.get('designation').trim(),
        basic: fd.get('basic') === '' ? NaN : Number(fd.get('basic')), allowances: Number(fd.get('allowances') || 0), status: fd.get('status'),
      };
      const err = dlg.querySelector('#emp-err');
      if (!body.name || !body.department || !body.designation || Number.isNaN(body.basic)) { err.textContent = 'Please fill in every field.'; return; }
      const btn = dlg.querySelector('button[type=submit]'); btn.disabled = true;
      try {
        if (emp) await apiPut('/employees/' + emp.id, body); else await apiPost('/employees', body);
        close();
        renderRoute();
      } catch (x) { err.textContent = x.message; btn.disabled = false; }
    });
  },

  async remove(emp) {
    if (!emp || !confirm(`Delete ${emp.name}? This cannot be undone.`)) return;
    try { await apiDelete('/employees/' + emp.id); renderRoute(); }
    catch (x) { alert(x.message); }
  },
};
