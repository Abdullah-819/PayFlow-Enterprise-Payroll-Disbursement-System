# Frontend (HTML / CSS / JavaScript)

A dashboard for the PayFlow payroll system. It has no build step and no dependencies: just static files.

## Run
```
python -m http.server 5500
```
Open http://localhost:5500. The backend (port 8000) is optional for now. When it is offline, the sidebar says "offline (demo data)" and every page uses sample data.

## Pages
| Page | What it does |
|------|--------------|
| Dashboard | Company account balance, payroll totals, department chart, workforce status, top earners |
| Employees | Search and filter employees, department headcount, salary bands |
| Budget | Set the company budget once, add or deduct funds, view the ledger |
| Pipeline | Animated data-flow diagram (sources, ETL, scheduler, worker threads, mutex, outputs) with a live simulation; pick FCFS, SJF, Priority or Round Robin and compare the numbers |
| Payroll Run | One-screen control room: pipeline from Draft to Disbursed, employee wall, speed control, worker pool, mutex-protected balance, hit/miss payment effects with failure simulation and retry, activity timeline |
| Payslips | Per-employee payslip and take-home breakdown, printable |
| OS Lab | CPU scheduler from the Python backend (FCFS, SJF, Priority, SRTF, preemptive Priority, Round Robin): Gantt chart, per-job and average metrics, and a side-by-side comparison of all algorithms |

## Structure
```
index.html          app shell: sidebar, top bar, script tags
src/css/style.css   theme variables, bento grid, components, dark mode
src/js/
├── api.js          fetch helpers (apiOrMock falls back to sample data)
├── mock.js         sample employees and the demo tax calculation
├── budget.js       company budget store (balance + ledger)
├── ui.js           icons and shared helpers (stat tiles, badges, avatars)
├── router.js       hash router (#/dashboard, #/budget, ...) and sidebar
├── app.js          startup: theme, balance chip, backend status
└── pages/          one file per page
```

## How it works
- **Routing:** a hash router renders each page into `#view`. Each page exposes `render()` (HTML) and an optional `mount()` (event handlers).
- **Data:** pages call `apiOrMock('/employees', MOCK.employees)`, which uses the backend when it is reachable and sample data otherwise.
- **Budget:** `Budget` in `budget.js` is the single source of truth for the company balance. It is stored in the browser's `localStorage`, so it is per browser. The Dashboard, top-bar balance chip and Payroll Run all read from it, and every salary paid is recorded in the ledger. It will move to a backend ledger endpoint later.
- **OS Lab scheduler:** calls `POST /api/scheduler/simulate` and `/api/scheduler/compare` on the backend. A badge shows the source ("Python backend" or "Browser preview"). If the backend is offline it falls back to a browser-side copy of FCFS, SJF, Round Robin and Priority, so the page still works.
- **Run Results page:** when a run finishes, a full-screen animation hands over to `#/results`: success ring, paid/unpaid totals, a filterable table of every payment (failed ones with cracked avatars and reasons), failure reasons, per-department breakdown, CSV export and **Retry failed**. The last run is kept in `localStorage` (`payflow.lastRun`).
- **Speed:** Realistic 1x, Fast 3x (default) or Turbo 10x. Calculation time is capped at about 2.4 s of simulated time however many employees there are.
- **Interactive pipeline:** click any step (or focus it and press Enter) to open its detail panel with status, timing, live metrics and the matching OS process state (NEW, READY/RUNNING, WAITING, RUNNING). The working step shows a live progress ring, glowing packets flow along the track, and a finished step bursts and ripples.
- **Payroll Run effects:** every bank transfer can fail (failure rate selectable: None, 10%, 20%, 35%). A paid employee gets a ring pulse, sparkles and a floating `+amount`; a failed one has the avatar shatter into shards and stay cracked, the row shakes red with the reason, and an error toast appears. Failed payments never touch the balance. A live scoreboard shows hits, misses, combo and success rate, and **Retry failed** re-runs only the failed payments (cracked avatars heal on success). Sounds can be toggled and `prefers-reduced-motion` is respected. Effects live in `src/js/payfx.js`.
- **Payroll Run:** a browser-side simulation of the worker pool and mutex. The real versions will be Python threads in `backend/src/sync/`, and this page will show their results.
- **Layout:** a 12-column bento grid (`.bento`, with spans such as `c4`, `c8`, `c12` and row spans `r2`, `r3`). Tiles collapse to two columns and then one on narrow screens.
- **Theme:** colours are CSS variables at the top of `style.css`, based on the Wisteria bloom palette, with a dark theme toggle in the top bar (the choice is remembered).

## OS Lab workloads

Pick a workload (sample 5 / 50 / 150 / 200 jobs) and a seed; the same seed always generates the same job set. The jobs table is sortable by clicking any header, and the Compare table shows every algorithm side by side, including max waiting time, with a ★ on the best value and `+N%` on the others.
