apiGet('/health')
  .then(d => { document.getElementById('status').textContent = d.status; })
  .catch(() => { document.getElementById('status').textContent = 'offline (mock data)'; });

renderRoute();
