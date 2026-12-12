# PayFlow Enterprise Payroll Disbursement System

PayFlow is an Operating Systems semester project that simulates an enterprise payroll disbursement system. It handles employee management, salary calculation, tax and deductions, payslip generation, and bulk payment processing. The system uses payroll as a real-world scenario to demonstrate core OS concepts such as CPU scheduling, process synchronization, deadlock handling, memory management, and file system operations. It is built with a separate backend and frontend.

## Structure
- `backend/` - API, business logic, database
- `frontend/` - web client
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

The frontend dashboard visualizes these concepts live: scheduler Gantt chart, thread queues, lock status and memory pages.
