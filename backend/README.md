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
