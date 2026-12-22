#!/usr/bin/env bash
# Verifies the Linux-specific features. Run on a Linux machine: ./scripts/linux_check.sh
set -euo pipefail
cd "$(dirname "$0")/../backend"
[ "$(uname -s)" = Linux ] || { echo "This check must run on Linux"; exit 1; }
python3 -m venv venv 2>/dev/null || true
./venv/bin/pip install -q -r requirements.txt -r requirements-dev.txt
echo "== unit and integration tests (includes the live /proc test) =="
./venv/bin/python -m pytest -q
echo "== live endpoints =="
./venv/bin/python -m uvicorn src.main:app --port 8000 >/tmp/payflow.log 2>&1 &
PID=$!; trap 'kill $PID 2>/dev/null' EXIT; sleep 3
curl -s localhost:8000/api/linux/stats | python3 -m json.tool | head -30
echo "-- processes WITHOUT semaphore (expect lost updates) --"
curl -s "localhost:8000/api/linux/process-race?use_lock=false" | python3 -m json.tool
echo "-- processes WITH semaphore (expect exact) --"
curl -s "localhost:8000/api/linux/process-race?use_lock=true" | python3 -m json.tool
echo "-- worker processes (nice + CPU affinity) --"
curl -s -X POST "localhost:8000/api/linux/disburse?workers=3" | python3 -m json.tool
echo "== all checks finished =="
