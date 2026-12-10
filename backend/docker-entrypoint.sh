#!/usr/bin/env sh
set -eu

if [ "${RUN_MIGRATIONS_ON_STARTUP:-false}" = "true" ]; then
  echo "[backend] Applying Alembic migrations..."
  python -m alembic -c /app/backend/alembic.ini upgrade head
fi

if [ "${AUTO_BUILD_LOCAL_ARTIFACTS:-false}" = "true" ]; then
  if [ ! -f "${CHROMA_PERSIST_DIRECTORY:-/app/data/chroma}/tfidf_rag_pipeline.joblib" ]; then
    echo "[backend] Indexing local ChromaDB precedents..."
    python /app/scripts/index_historical_grievances.py
  fi
  if [ ! -f "${SLA_MODEL_PATH:-/app/data/models/sla_breach_model_v1.joblib}" ]; then
    echo "[backend] Training local SLA model..."
    python /app/scripts/train_sla_model.py
  fi
fi

exec python -m uvicorn app.main:app \
  --app-dir /app/backend \
  --host 0.0.0.0 \
  --port "${PORT:-8000}" \
  --workers "${UVICORN_WORKERS:-1}"
