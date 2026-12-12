// Mock data used until the backend endpoints exist.
const MOCK = {
  employees: [
    { id: 1, name: 'Ayesha Khan', department: 'Engineering', designation: 'Senior Developer', basic: 180000, allowances: 40000, status: 'Active' },
    { id: 2, name: 'Bilal Ahmed', department: 'Finance', designation: 'Accountant', basic: 120000, allowances: 25000, status: 'Active' },
    { id: 3, name: 'Hira Malik', department: 'HR', designation: 'HR Manager', basic: 150000, allowances: 30000, status: 'Active' },
    { id: 4, name: 'Usman Tariq', department: 'Engineering', designation: 'Developer', basic: 110000, allowances: 20000, status: 'On Leave' },
    { id: 5, name: 'Sana Iqbal', department: 'Operations', designation: 'Coordinator', basic: 90000, allowances: 15000, status: 'Active' },
    { id: 6, name: 'Hamza Raza', department: 'Finance', designation: 'Analyst', basic: 100000, allowances: 18000, status: 'Active' },
    { id: 7, name: 'Zainab Ali', department: 'Engineering', designation: 'QA Engineer', basic: 95000, allowances: 16000, status: 'Terminated' },
  ],
};

// Simplified monthly tax slabs (demo values only).
function calcPayroll(emp) {
  const gross = emp.basic + emp.allowances;
  let tax = 0;
  if (gross > 200000) tax = (gross - 200000) * 0.2 + 15000;
  else if (gross > 100000) tax = (gross - 100000) * 0.15;
  const pf = Math.round(emp.basic * 0.05);
  const deductions = Math.round(tax) + pf;
  return { gross, tax: Math.round(tax), pf, deductions, net: gross - deductions };
}
