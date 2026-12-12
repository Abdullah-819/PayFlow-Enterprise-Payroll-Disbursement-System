# Backend (Python / FastAPI)

## Setup
```
python -m venv venv
# PowerShell:
.\venv\Scripts\Activate.ps1
# cmd:
venv\Scripts\activate.bat
pip install -r requirements.txt -r requirements-dev.txt
copy .env.example .env
```

## Run
```
uvicorn src.main:app --reload
```
API docs: http://localhost:8000/docs

## Test
```
pytest
```
