# Run PayFlow on Linux in a container:  docker build -t payflow . && docker run -p 8000:8000 -p 5500:5500 payflow
FROM python:3.13-slim
WORKDIR /app
COPY backend/requirements.txt backend/requirements.txt
RUN pip install --no-cache-dir -r backend/requirements.txt
COPY backend backend
COPY frontend frontend
EXPOSE 8000 5500
CMD ["sh", "-c", "(cd frontend && python -m http.server 5500 &) ; cd backend && python -m uvicorn src.main:app --host 0.0.0.0 --port 8000"]
