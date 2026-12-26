# syntax=docker/dockerfile:1

FROM python:3.13-slim AS builder

ENV PIP_NO_CACHE_DIR=1 \
    PIP_DISABLE_PIP_VERSION_CHECK=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /build

RUN python -m venv /opt/venv
ENV PATH="/opt/venv/bin:$PATH"

COPY backend/requirements.txt /build/requirements.txt
RUN pip install --upgrade pip \
    && pip install -r /build/requirements.txt


FROM python:3.13-slim AS runtime

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PATH="/opt/venv/bin:$PATH" \
    PYTHONPATH="/app/backend" \
    PORT=8000 \
    UVICORN_WORKERS=1

WORKDIR /app

# Create non-root runtime user and persistent storage mount directories
RUN addgroup --system mastermind \
    && adduser --system --ingroup mastermind mastermind \
    && mkdir -p /app/data/chroma /app/data/models /app/data/processed

COPY --from=builder /opt/venv /opt/venv
COPY backend/ /app/backend/
COPY scripts/ /app/scripts/
COPY data/raw/ /app/data/raw/
COPY data/models/ /app/data/models/

RUN sed -i 's/\r$//' /app/backend/docker-entrypoint.sh \
    && chmod +x /app/backend/docker-entrypoint.sh \
    && chown -R mastermind:mastermind /app/data /app/backend/docker-entrypoint.sh

USER mastermind

EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD ["python", "-c", "import urllib.request; urllib.request.urlopen('http://127.0.0.1:8000/api/health/ready', timeout=5)"]

ENTRYPOINT ["/app/backend/docker-entrypoint.sh"]
