"""Data structures for the CPU scheduler simulation.

Times are integer "time units". Every simulation starts at t = 0.
"""
from dataclasses import asdict, dataclass, field

IDLE = "IDLE"  # job_id used for gaps where the CPU has nothing to run


@dataclass(frozen=True)
class Job:
    """A payroll job (e.g. a department batch) waiting for the CPU."""

    id: str
    arrival: int
    burst: int
    priority: int = 0  # lower number = higher priority (Unix convention)
    name: str = ""

    def __post_init__(self):
        if not self.id:
            raise ValueError("job id must not be empty")
        if self.arrival < 0:
            raise ValueError(f"{self.id}: arrival must be >= 0")
        if self.burst < 1:
            raise ValueError(f"{self.id}: burst must be >= 1")


@dataclass
class Segment:
    """One contiguous slice of CPU time: `job_id` ran from `start` to `end`."""

    job_id: str
    start: int
    end: int


@dataclass
class JobMetrics:
    job_id: str
    name: str
    arrival: int
    burst: int
    priority: int
    first_start: int
    completion: int
    waiting: int  # turnaround - burst
    turnaround: int  # completion - arrival
    response: int  # first_start - arrival


@dataclass
class ScheduleResult:
    algorithm: str
    quantum: int | None
    timeline: list[Segment]
    jobs: list[JobMetrics]
    avg_waiting: float
    avg_turnaround: float
    avg_response: float
    total_time: int
    cpu_utilization: float  # percent of total_time the CPU was busy
    throughput: float  # jobs completed per time unit
    context_switches: int
    max_waiting: int  # the longest any single job waited: shows starvation / unfairness
    extra: dict = field(default_factory=dict)

    def to_dict(self) -> dict:
        return asdict(self)
