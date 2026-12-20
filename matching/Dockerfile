FROM python:3.12-slim-bookworm
WORKDIR /service
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 TOKENIZERS_PARALLELISM=false
COPY requirements.txt .
RUN pip install --no-cache-dir --only-binary=:all: -r requirements.txt
COPY model_files.py semantic.py ./
COPY models/ models/
RUN python -c "from semantic import load_encoder; assert load_encoder() is not None"
COPY matching_service.py engine.py job.py retrieval.py skills.py worker.py private_service.py probe.py ./
USER 10001:10001
CMD ["python", "-m", "uvicorn", "worker:create_app", "--factory", "--host", "0.0.0.0", "--port", "8014", "--no-access-log", "--no-proxy-headers"]
