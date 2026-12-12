const API_BASE = 'http://localhost:8000/api';

async function apiGet(path) {
  const res = await fetch(API_BASE + path);
  return res.json();
}
