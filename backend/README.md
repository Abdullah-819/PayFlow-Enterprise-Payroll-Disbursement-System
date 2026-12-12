# Backend (Python / FastAPI)

## Setup
```
python -m venv venv
venv\Scripts\activate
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
