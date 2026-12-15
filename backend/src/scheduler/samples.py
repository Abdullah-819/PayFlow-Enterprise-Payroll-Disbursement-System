from src.scheduler.models import Job

# Sample payroll jobs (also used by the frontend OS Lab preview).
SAMPLE_JOBS = [
    Job("P1", arrival=0, burst=6, priority=3, name="Engineering batch"),
    Job("P2", arrival=1, burst=3, priority=1, name="Finance batch"),
    Job("P3", arrival=2, burst=8, priority=4, name="HR batch"),
    Job("P4", arrival=3, burst=2, priority=0, name="Executive salaries"),
    Job("P5", arrival=4, burst=4, priority=2, name="Bonus payments"),
]
