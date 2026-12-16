const API_BASE = 'http://localhost:8000/api';

async function apiGet(path) {
  const res = await fetch(API_BASE + path);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

// Turn a FastAPI error body into a readable message.
async function apiError(res) {
  let msg = 'HTTP ' + res.status;
  try {
    const d = (await res.json()).detail;
    if (typeof d === 'string') msg = d;
    else if (Array.isArray(d)) msg = d.map(x => (x.loc || []).slice(1).join('.') + ': ' + x.msg).join('; ');
  } catch { /* keep default */ }
  return new Error(msg);
}

async function apiSend(method, path, body) {
  const res = await fetch(API_BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  if (!res.ok) throw await apiError(res);
  return res.status === 204 ? null : res.json();
}

const apiPost = (path, body) => apiSend('POST', path, body);
const apiPut = (path, body) => apiSend('PUT', path, body);
const apiDelete = path => apiSend('DELETE', path);

// Try the real backend first; fall back to mock data until the endpoint exists.
async function apiOrMock(path, mockValue) {
  try {
    return await apiGet(path);
  } catch {
    return mockValue;
  }
}
