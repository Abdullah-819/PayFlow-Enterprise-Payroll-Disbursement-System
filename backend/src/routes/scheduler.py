"""HTTP API for the CPU scheduler simulation."""
import math
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field, model_validator

from src.config.settings import settings
from src.scheduler.algorithms import ALGORITHMS, simulate
from src.scheduler.models import Job
from src.scheduler.samples import SAMPLE_JOBS

router = APIRouter(prefix="/api/scheduler", tags=["scheduler"])

AlgorithmKey = Literal["FCFS", "SJF", "PRIORITY", "SRTF", "PRIORITY_P", "RR"]
MAX_JOBS = 500
MAX_SLICES = 20_000  # keeps a request from producing an enormous timeline


# ------------------------------------------------------------------ request models

class JobIn(BaseModel):
    id: str = Field(min_length=1, max_length=20)
    name: str = Field(default="", max_length=60)
    arrival: int = Field(ge=0, le=10_000)
    burst: int = Field(ge=1, le=10_000)
    priority: int = Field(default=0, ge=-100, le=100, description="Lower number = higher priority")

    def to_job(self) -> Job:
        return Job(id=self.id, arrival=self.arrival, burst=self.burst, priority=self.priority, name=self.name)


class JobsRequest(BaseModel):
    jobs: list[JobIn] = Field(min_length=1, max_length=MAX_JOBS)
    quantum: int = Field(default=settings.time_quantum, ge=1, le=1000, description="Time slice for Round Robin")

    @model_validator(mode="after")
    def _check(self):
        if len({j.id for j in self.jobs}) != len(self.jobs):
            raise ValueError("job ids must be unique")
        if sum(math.ceil(j.burst / self.quantum) for j in self.jobs) > MAX_SLICES:
            raise ValueError(f"workload too large for this quantum (more than {MAX_SLICES} time slices)")
        return self


class SimulateRequest(JobsRequest):
    algorithm: AlgorithmKey


# ------------------------------------------------------------------ response models

class SegmentOut(BaseModel):
    job_id: str = Field(description="Job id, or IDLE when the CPU had nothing to run")
    start: int
    end: int


class JobMetricsOut(BaseModel):
    job_id: str
    name: str
    arrival: int
    burst: int
    priority: int
    first_start: int
    completion: int
    waiting: int
    turnaround: int
    response: int


class ResultOut(BaseModel):
    algorithm: str
    quantum: int | None
    timeline: list[SegmentOut]
    jobs: list[JobMetricsOut]
    avg_waiting: float
    avg_turnaround: float
    avg_response: float
    total_time: int
    cpu_utilization: float
    throughput: float
    context_switches: int
    max_waiting: int


class CompareOut(BaseModel):
    results: list[ResultOut]
    best: dict[str, str] = Field(description="For each metric, the algorithm with the lowest average")


class AlgorithmOut(BaseModel):
    key: str
    name: str
    preemptive: bool
    description: str


# ------------------------------------------------------------------ endpoints

@router.get("/algorithms", response_model=list[AlgorithmOut])
def list_algorithms():
    return [AlgorithmOut(key=k, name=n, preemptive=p, description=d) for k, (n, p, d) in ALGORITHMS.items()]


@router.get("/sample", response_model=list[JobIn])
def sample_jobs():
    return [JobIn(id=j.id, name=j.name, arrival=j.arrival, burst=j.burst, priority=j.priority) for j in SAMPLE_JOBS]


@router.post("/simulate", response_model=ResultOut)
def run_simulation(req: SimulateRequest):
    return simulate(req.algorithm, [j.to_job() for j in req.jobs], req.quantum).to_dict()


@router.post("/compare", response_model=CompareOut)
def compare_algorithms(req: JobsRequest):
    jobs = [j.to_job() for j in req.jobs]
    results = [simulate(key, jobs, req.quantum).to_dict() for key in ALGORITHMS]
    best = {
        metric: min(results, key=lambda r: r[metric])["algorithm"]  # ties go to the first algorithm listed
        for metric in ("avg_waiting", "avg_turnaround", "avg_response", "max_waiting")
    }
    return {"results": results, "best": best}
