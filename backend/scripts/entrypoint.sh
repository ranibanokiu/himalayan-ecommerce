#!/bin/sh
set -e

echo "[HIMALAYAN] Running Alembic database migrations..."
alembic upgrade head

if [ "${RUN_DEV_SEED:-false}" = "true" ]; then
  echo "[HIMALAYAN] Running development seed script..."
  python scripts/seed.py
fi

echo "[HIMALAYAN] Starting FastAPI server..."
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 --workers "${UVICORN_WORKERS:-2}" --proxy-headers
