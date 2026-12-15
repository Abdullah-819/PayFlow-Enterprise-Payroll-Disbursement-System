# Backend (Python / FastAPI)

## Setup
Run from the `backend` folder. `python -m` is used so it also works on machines that block `.exe` launchers (pip.exe, uvicorn.exe).

```
python -m pip install --user -r requirements.txt -r requirements-dev.txt
copy .env.example .env
```

Optional virtual environment:
```
python -m venv venv
.\venv\Scripts\python.exe -m pip install -r requirements.txt -r requirements-dev.txt
```

## Run
```
python -m uvicorn src.main:app --reload
```
API docs: http://localhost:8000/docs

## Test
```
python -m pytest
```

## Scheduler (`src/scheduler/`)

CPU scheduling simulation for payroll jobs. Each job has an `arrival` time, a `burst` time (CPU needed) and a `priority` (lower number = higher priority). The result contains the Gantt timeline plus waiting, turnaround and response times per job and on average.

| Key | Algorithm | Preemptive |
|-----|-----------|------------|
| `FCFS` | First Come First Served | No |
| `SJF` | Shortest Job First | No |
| `PRIORITY` | Priority | No |
| `SRTF` | Shortest Remaining Time First | Yes |
| `PRIORITY_P` | Priority | Yes |
| `RR` | Round Robin (uses `quantum`) | Yes |

### Endpoints
| Method | Path | Purpose |
|--------|------|---------|
| GET | `/api/scheduler/algorithms` | List the algorithms |
| GET | `/api/scheduler/sample` | Sample payroll jobs |
| POST | `/api/scheduler/simulate` | Run one algorithm |
| POST | `/api/scheduler/compare` | Run all algorithms and report the best for each metric |

Example request to `/api/scheduler/simulate`:
```json
{
  "algorithm": "RR",
  "quantum": 2,
  "jobs": [
    {"id": "P1", "name": "Engineering batch", "arrival": 0, "burst": 6, "priority": 3},
    {"id": "P2", "name": "Finance batch", "arrival": 1, "burst": 3, "priority": 1}
  ]
}
```
The response has `timeline` (`job_id`, `start`, `end`; `IDLE` marks gaps where the CPU had nothing to run), `jobs` (per-job metrics), `avg_waiting`, `avg_turnaround`, `avg_response`, `max_waiting` (the worst single wait, which exposes starvation), `total_time`, `cpu_utilization`, `throughput` and `context_switches`.

### Rules
- Time starts at 0. Ties are broken by earlier arrival, then by the order the jobs were given.
- In Round Robin, a job that arrives exactly when a time slice ends is queued before the preempted job.
- Requests are validated: unique job ids, `burst >= 1`, `arrival >= 0`, `quantum >= 1`, at most 500 jobs and 20000 time slices. Invalid input returns HTTP 422.
