#!/usr/bin/env bash
# Run PayFlow on Linux: backend on :8000, frontend on :5500. Usage: ./scripts/run-linux.sh
set -euo pipefail
cd "$(dirname "$0")/.."
python3 -m venv backend/venv 2>/dev/null || true
backend/venv/bin/pip install -q -r backend/requirements.txt
(cd frontend && python3 -m http.server 5500 >/dev/null 2>&1) &
FRONT=$!
trap 'kill $FRONT 2>/dev/null' EXIT
echo "Frontend: http://localhost:5500   Backend: http://localhost:8000/docs"
cd backend && exec ./venv/bin/python -m uvicorn src.main:app --host 0.0.0.0 --port 8000
