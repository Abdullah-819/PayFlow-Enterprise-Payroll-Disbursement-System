# PayFlow Enterprise Payroll Disbursement System

PayFlow is an Operating Systems semester project that simulates an enterprise payroll disbursement system. It handles employee management, salary calculation, tax and deductions, payslip generation, and bulk payment processing. The system uses payroll as a real-world scenario to demonstrate core OS concepts such as CPU scheduling, process synchronization, deadlock handling, memory management, and file system operations. It is built with a separate backend and frontend.

## Tech Stack
- **Backend:** Python 3.13, FastAPI, SQLAlchemy, pytest
- **Frontend:** plain HTML, CSS and JavaScript (no build step), bento-grid layout, light and dark themes
- **Colour palette:** Wisteria bloom (lavender `#D3D3FF` as the main colour, violet `#9400D3`, thistle `#D8BFD8`, orchid `#ED80E9`)

## Quick Start

Backend (from `backend/`):
```
python -m pip install --user -r requirements.txt -r requirements-dev.txt
copy .env.example .env
python -m uvicorn src.main:app --reload
```
API docs at http://localhost:8000/docs

Frontend (from `frontend/`):
```
python -m http.server 5500
```
Open http://localhost:5500

## Project Status

| Area | Status |
|------|--------|
| Project structure, backend skeleton, health endpoint | Done |
| Frontend: Dashboard, Employees, Budget, Payroll Run, Payslips, OS Lab | Done (runs on sample data) |
| Budget: one-time company budget, funds adjustments, ledger, salary deductions | Done (stored in browser `localStorage`) |
| Pipeline page: animated end-to-end data flow with live scheduler, worker pool and mutex | Done (browser demo) |
| Run Results page: animated hand-off, paid/failed report, retry, CSV export | Done |
| Payroll Run: pipeline, worker pool, mutex-protected balance, funds check | Done (browser demo) |
| Backend: database models, auth, payroll calculation, APIs | Planned |
| Backend scheduler: FCFS, SJF, Priority, SRTF, preemptive Priority, Round Robin, with API and tests | Done |
| Backend OS modules: sync, deadlock, memory, filesystem, IPC | Planned |

The frontend uses mock data and a browser-side simulation until it is wired to the backend endpoints (the OS Lab scheduler is already wired to the backend). Each page tries the real API first and falls back to the mock data.

## Frontend Features
- **Dashboard:** live company account balance, payroll totals, department chart, workforce status and top earners.
- **Employees:** searchable, filterable employee list with department and salary-band summaries.
- **Budget:** set the company budget once, then add or deduct funds. Every movement is recorded in a ledger.
- **Payroll Run:** animated pipeline (Draft, Calculated, HR Review, Finance Approval, Disbursed), a worker pool paying employees in parallel, a mutex around the shared balance, an insufficient-funds check, simulated bank failures with shattering-avatar miss effects, hit sparkles, combo scoreboard, error toasts and a retry for failed payments, and a live activity timeline. Salaries are deducted from the company budget.
- **Payslips:** per-employee payslip with earnings, deductions and a take-home breakdown. Printable.
- **OS Lab:** CPU scheduling from the Python backend (FCFS, SJF, Priority, SRTF, preemptive Priority, Round Robin) with a Gantt chart, waiting, turnaround and response times, and an all-algorithm comparison. Falls back to a browser copy when the backend is offline.

## Structure
- `backend/` - API, business logic, database (Python / FastAPI)
- `frontend/` - web client (HTML / CSS / JavaScript)
- `docs/` - documentation
- `scripts/` - utility scripts

## Branches
- `main` - stable
- `backend` - backend development
- `frontend` - frontend development

## Operating System Concepts Implemented

This project is built for an Operating Systems course. Payroll disbursement is used as the real-world scenario to demonstrate core OS concepts.

| # | OS Concept | Application in PayFlow |
|---|------------|------------------------|
| 1 | **Process & Thread Management** | Payroll batches/departments run as separate processes or threads; a worker thread pool processes employees in parallel; payment jobs move through process states (New, Ready, Running, Waiting, Terminated). |
| 2 | **CPU Scheduling** | Payroll jobs are ordered by FCFS, SJF, Round Robin and Priority scheduling, compared by waiting time, turnaround time and throughput (Gantt chart). |
| 3 | **Process Synchronization** | Mutex, semaphores and monitors protect shared resources (company balance, payroll ledger) and prevent race conditions in the critical section. |
| 4 | **Classic Sync Problems** | Producer-Consumer (payment requests and bank workers via a bounded buffer) and Readers-Writers (many payslip readers, one salary writer). |
| 5 | **Deadlock Handling** | Detection, prevention (lock ordering) and avoidance (Banker's algorithm) for jobs competing for accounts, tax and bank resources. |
| 6 | **Memory Management** | Employee record cache with paging and page replacement (FIFO, LRU, Optimal); page faults and hit ratio. |
| 7 | **File System & I/O** | Role-based file permissions (rwx style), disk scheduling (FCFS, SSTF, SCAN) and journaling/logging for crash recovery of payroll runs. |
| 8 | **Inter-Process Communication** | Pipes, message queues and shared memory between the calculation and disbursement modules. |
| 9 | **Security & Protection** | Authentication, access control matrix and audit logs. |

### Planned Module Layout

```
backend/src/
├── scheduler/    # FCFS, SJF, Round Robin, Priority
├── sync/         # mutex, semaphore, producer-consumer, readers-writers
├── deadlock/     # detection, prevention, Banker's algorithm
├── memory/       # paging, FIFO/LRU/Optimal
├── filesystem/   # permissions, journaling, disk scheduling
└── ipc/          # pipes, message queues, shared memory
```

The frontend dashboard visualizes these concepts live. The scheduler Gantt chart and the worker pool with its mutex are already shown; thread queues, memory pages and the remaining concepts are planned.

## Payroll run on the backend

The disbursement is executed by the FastAPI backend, so the OS concepts are real, not drawn:

- `POST /api/runs` starts a run (one pending payment per active employee, net pay worked out by the server).
- `POST /api/runs/{id}/pay/{employee_id}` is called by the three frontend workers at the same time. FastAPI serves it on a thread pool, and the balance update runs inside a real `threading.Lock` (`src/services/ledger.py`), so the shared company balance stays exact. A bank rejection moves no money; retries fail less often.
- `/api/budget` (+ `/deposit`, `/withdraw`) keeps the company account and an append-only ledger in the database. The browser falls back to localStorage only when the backend is offline.
- `GET /api/sync/race-demo?use_lock=false` runs real threads on a shared counter: without the mutex updates are lost (a race condition), with it the total is exact. It is shown on the OS Lab page.

Tests: `cd backend && .\venv\Scripts\python.exe -m pytest` (67 pass, including three threads paying at once).

## Running on Linux

The backend uses real Linux facilities, with safe fallbacks on other systems:

- **/proc** (`src/linux/procfs.py`): live CPU (total and per core), memory, load average, the server's kernel threads, context switches, scheduling policy, nice value and CPU affinity. Shown in the OS Lab "Linux kernel view".
- **Processes and IPC** (`src/linux/ipc.py`): worker *processes* (fork) share the company balance through POSIX shared memory; a semaphore is the mutex; a queue carries jobs between processes; each worker sets its own `nice` value and pins itself to a CPU core.
- `GET /api/linux/stats`, `GET /api/linux/threads`, `GET /api/linux/process-race?use_lock=`, `POST /api/linux/disburse`.

Run it: `./scripts/run-linux.sh` (or `docker build -t payflow . && docker run -p 8000:8000 -p 5500:5500 payflow`), then check everything with `./scripts/linux_check.sh`.
