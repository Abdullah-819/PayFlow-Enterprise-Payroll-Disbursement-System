from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    app_name: str = "PayFlow Payroll Disbursement System"
    port: int = 8000
    db_url: str = "sqlite:///./payflow.db"
    worker_threads: int = 4
    scheduler_algorithm: str = "RR"  # FCFS | SJF | RR | PRIORITY
    time_quantum: int = 2

    model_config = SettingsConfigDict(env_file=".env", extra="ignore")


settings = Settings()
