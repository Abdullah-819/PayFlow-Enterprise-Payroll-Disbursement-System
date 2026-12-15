const API_BASE = 'http://localhost:8000/api';

async function apiGet(path) {
  const res = await fetch(API_BASE + path);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

async function apiPost(path, body) {
  const res = await fetch(API_BASE + path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

// Try the real backend first; fall back to mock data until the endpoint exists.
async function apiOrMock(path, mockValue) {
  try {
    return await apiGet(path);
  } catch {
    return mockValue;
  }
}
