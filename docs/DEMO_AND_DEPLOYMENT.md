# MASTERmind AI — Deployment & Hackathon Demo Runbook (Stage 5.4 + 5.5)

This guide covers environment configuration, database migrations, persistent storage, Docker Compose packaging, production hosting recommendations, and exact steps to demonstrate the three HackFusion scenarios.

---

## 1. Environment Configuration

Copy `.env.example` to `.env` (never commit `.env`):

```powershell
Copy-Item .env.example .env
```

### Mandatory Production Variables (`APP_ENV=production`)
- `DATABASE_URL` — Supabase PostgreSQL Session/Transaction Pooler URI (`postgresql+psycopg://...`). SQLite fallback is rejected in production.
- `MIGRATION_DATABASE_URL` — Optional dedicated Session/Direct URI used by Alembic (`alembic/env.py`).
- `AUTH_SECRET_KEY` — Strong HMAC signing key for citizen/staff JWTs (`POST /api/auth/token` is disabled in production).
- `CHECKPOINT_ENCRYPTION_KEY` — Stable 32-byte AES-256 key (`urlsafe-base64` or `64-char hex`) for encrypted LangGraph checkpoints.
- `OFFICER_LOGIN_PASSWORD`, `SUPERVISOR_LOGIN_PASSWORD`, `HUMAN_REVIEWER_LOGIN_PASSWORD` (or `STAFF_AUTH_CREDENTIALS_JSON`) — Plaintext env secrets or `pbkdf2_sha256$`/`scrypt$` hashes for `/api/auth/login`.
- `CORS_ORIGINS` — Comma-separated or JSON list of permitted frontend origins.

### Optional AI & Telemetry Variables
- `GEMINI_API_KEY`, `GEMINI_MODEL` (`gemini-2.5-flash`), `GEMINI_TIMEOUT_SECONDS` (`15.0`)
- `LANGCHAIN_TRACING_V2=true`, `LANGCHAIN_API_KEY`, `LANGCHAIN_PROJECT=mastermind-ai`, `LANGCHAIN_ENDPOINT=https://api.smith.langchain.com`
- `CHROMA_PERSIST_DIRECTORY=./data/chroma`, `SLA_MODEL_PATH=./data/models/sla_breach_model_v1.joblib`

---

## 2. Database Migrations & Persistent Artifacts

Run Alembic schema migrations safely without overwriting existing Supabase data:

```powershell
python -m alembic -c backend/alembic.ini upgrade head
```

Verify current head (`0003_production_indexes`):

```powershell
python -m alembic -c backend/alembic.ini current
```

Verify/seed official master datasets (`20` departments, `30` categories, `800` synthetic historical grievances) and local AI artifacts (mounted on persistent storage at `/app/data/chroma` and `/app/data/models` in containers):

```powershell
python scripts/migrate_to_postgres.py
python scripts/index_historical_grievances.py
python scripts/train_sla_model.py
```

> **Graceful Degradation:** If `./data/chroma` or `./data/models/sla_breach_model_v1.joblib` are temporarily absent, `GET /api/health/ready` still returns HTTP `200` with `degraded` status on optional ML/RAG subsystems and deterministic fallbacks remain active. Pass `GET /api/health/ready?strict=true` to require `ready` on both optional stores (HTTP `503` otherwise).

---

## 3. Local Run Commands (Without Docker)

Start backend:
```powershell
python -m uvicorn app.main:app --app-dir backend --reload --host 127.0.0.1 --port 8000
```

Start frontend:
```powershell
npm --prefix frontend run dev
```

Verify health endpoints:
```powershell
curl.exe -s http://127.0.0.1:8000/api/health
curl.exe -s http://127.0.0.1:8000/api/health/ready
```

---

## 4. Docker & Docker Compose Deployment

> **Environment Note:** Docker CLI/Engine is not installed on the local development workstation used during Stage 5.4, so live `docker build` / `docker compose up` container runtime execution must be run on a host with Docker installed.

Files included:
- `backend/Dockerfile` + `backend/docker-entrypoint.sh` — Non-root Python 3.13 multi-stage image serving FastAPI on port `8000` with `/api/health/ready` healthcheck.
- `frontend/Dockerfile` + `frontend/nginx.conf` — Node 22 build stage + Nginx 1.27 runtime serving the SPA on port `80`, proxying `/api/*` to `http://backend:8000/api/*`, allowing 15 MB audio uploads, and exposing `/nginx-health`.
- `docker-compose.yml` — Wires `backend` + `frontend` (`condition: service_healthy`), persistent named volumes `mastermind_chroma` (`/app/data/chroma`) and `mastermind_models` (`/app/data/models`), plus an optional `--profile local-db` PostgreSQL container.
- `.dockerignore` & `frontend/.dockerignore` — Prevents `.env`, local `.db` files, `.venv`, `tests/`, and `node_modules` from being baked into images.

### Start Stack Against Configured `.env` (Supabase PostgreSQL)
```powershell
docker compose build
docker compose up -d
```

Optional one-shot migration / artifact population inside the container:
```powershell
docker compose exec backend python -m alembic -c backend/alembic.ini upgrade head
docker compose exec backend python scripts/index_historical_grievances.py --ensure-ready
docker compose exec backend python scripts/train_sla_model.py
```

> **Persistence & Startup Guard:** `mastermind_chroma` persists ChromaDB vectors across container restarts on a single Docker host. Cloud platforms without durable local volumes require mounting a persistent disk at `/app/data/chroma` (or setting `AUTO_BUILD_LOCAL_ARTIFACTS=true` on boot, which verifies vectorizer integrity, collection existence, and `indexed_vectors > 0` before indexing only when missing/empty/invalid). When `AUTO_BUILD_LOCAL_ARTIFACTS=false`, missing volumes intentionally keep RAG in truthful `degraded` readiness.

Check container status and readiness:
```powershell
docker compose ps
curl.exe -s http://127.0.0.1:8080/api/health/ready
```

---

## 5. Production Hosting Recommendations (Not Yet Deployed to Cloud)

No cloud deployment has been executed yet. Recommended split architecture:
1. **Database:** Supabase Managed PostgreSQL (`Session Pooler` URI for `MIGRATION_DATABASE_URL`, `Session` or `Transaction Pooler` for runtime `DATABASE_URL`).
2. **Backend (Container):** Render Web Service / Railway / Fly.io / Cloud Run built from `backend/Dockerfile` with persistent disk mounted at `/app/data` (for `/app/data/chroma` and `/app/data/models`) and healthcheck path `/api/health/ready`. Set `RUN_MIGRATIONS_ON_STARTUP=false` for multi-replica zero-downtime deploys and run `python -m alembic -c backend/alembic.ini upgrade head` in a release job.
3. **Frontend:** Static site on Vercel / Netlify (`VITE_API_BASE_URL=https://<backend-domain>`, `VITE_DEMO_PREVIEW_MODE=false`) OR Nginx container from `frontend/Dockerfile`.

---

## 6. Hackathon Demo Seed & Three-Scenario Runbook

### Deterministic Safe Demo Seed / Reset
`scripts/demo_seed.py` seeds reserved synthetic IDs (`DEMO-2026-S1`, `DEMO-2026-S2`, `DEMO-2026-S3A`, `DEMO-2026-S3B`, and incident `DEMO-INC-2026-001`) using real `CategoryMaster` & `Department` records from the DB. `--reset` deletes **only** those deterministic demo records and preserves all existing grievances and historical records untouched.

```powershell
# Seed idempotently (safe to run repeatedly)
python scripts/demo_seed.py --seed

# Reset ONLY the 4 reserved DEMO-2026-* records and re-seed cleanly
python scripts/demo_seed.py --reset
```

> **Note on Mocked Services:** All portal notifications use the PostgreSQL `notifications` table tagged `[SIMULATED]` (`is_simulated=True`); no external SMS or email is sent. Voice STT uses browser microphone upload + Gemini audio/transcription or safe transcript override/fallback if `GEMINI_API_KEY` is absent.

### Scenario 1 — Normal Routine Grievance (`DEMO-2026-S1`)
1. Open `/` (**Submit Grievance**), choose English, Marathi, or Hindi, and enter or record:
   *"There is a severe water supply pipeline leakage on Station Road near Ward 4 for 2 days."*
2. Inspect AI draft stages: language detection, normalized English text, extracted fields (`broad_location_taluka`, `broad_location_locality`, `urgency`), and `CategoryMaster` suggestion (`C003 — Water Supply: Pipeline leakage`).
3. If details are missing (e.g., omit locality first), submit clarification on Step 2 and verify previously extracted fields persist.
4. Confirm draft on Step 3 → receive unique `GRV-YYYY-XXXXXX` tracking ID, navigate to `/track/<ref>` (or inspect `DEMO-2026-S1`), and show department assignment (`Water Supply Department`), RAG precedents, SLA risk prediction, and simulated notification card.

### Scenario 2 — Sensitive Harassment Complaint (`DEMO-2026-S2`)
1. Submit a sensitive complaint (e.g., harassment / threat at workplace or transit stop, `C017` `Women safety / harassment concern`).
2. Highlight security controls:
   - External Gemini LLM calls are blocked locally for sensitive/identity-hiding cases.
   - Citizen identity & exact location show `Protected (Identity Masked)` in general queues.
   - `Human Review Required` banner is triggered automatically (`HUMAN_REVIEW`), and autonomous AI resolution/closure is forbidden.
3. Open **Human Review** (`/reviews`), sign in via Staff Login as `HUMAN_REVIEWER`, inspect `DEMO-2026-S2` policy trigger codes, and record an authorized decision. Verify `CITIZEN`/`OFFICER` cannot resolve sensitive cases autonomously.

### Scenario 3 — Duplicate Complaints & Proactive SLA Escalation (`DEMO-2026-S3A`, `DEMO-2026-S3B`)
1. Submit two similar water leakage complaints from separate citizen sessions in the same locality (`Station Road`, `Mudkhed`) — or track seeded `DEMO-2026-S3A` and `DEMO-2026-S3B`.
2. Show that **both** citizens retain unique tracking IDs, separate status histories, and separate simulated notifications, while **Duplicate Cluster Card** links both to shared incident `DEMO-INC-2026-001`.
3. Open **Supervisor Console** (`/supervisor`) as `SUPERVISOR`: review department workloads, ML/fallback **SLA Risk Score** & contributing drivers, proactive pre-deadline escalation alert (`DEMO-2026-S3A` within escalation window), **Acknowledge** the alert, and optionally click **Run SLA Sweep** to prove idempotency (zero duplicate escalation alerts created).
