from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from src.config.settings import settings
from src.db import SessionLocal, init_db
from src.routes.budget import router as budget_router
from src.routes.employees import router as employees_router
from src.routes.payroll import router as payroll_router
from src.routes.linux import router as linux_router
from src.routes.runs import router as runs_router
from src.routes.scheduler import router as scheduler_router
from src.seed import seed_if_empty

@asynccontextmanager
async def lifespan(_app):
    init_db()
    with SessionLocal() as db:
        seed_if_empty(db)
    yield


app = FastAPI(title=settings.app_name, lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


app.include_router(scheduler_router)
app.include_router(employees_router)
app.include_router(payroll_router)
app.include_router(budget_router)
app.include_router(runs_router)
app.include_router(linux_router)


@app.get("/api/health")
def health():
    return {"status": "ok", "app": settings.app_name}
