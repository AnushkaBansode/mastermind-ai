# ♟️ MASTERmind AI

### An Agentic AI-Powered Grievance Redressal Ecosystem

**Every Complaint Has a Strategy. Every Voice Deserves a Resolution.**

MASTERmind AI is an intelligent, multi-agent grievance redressal platform designed to transform how citizen complaints are understood, analysed, prioritised and resolved.

By combining Agentic AI, Retrieval-Augmented Generation (RAG), intelligent workflow orchestration and predictive analytics, MASTERmind aims to make grievance management more transparent, efficient and citizen-centric.

## 🎯 Problem Statement

Traditional grievance redressal systems often face challenges such as:
- Delayed complaint processing.
- Manual classification and prioritisation.
- Duplicate complaints.
- Lack of transparent tracking.
- Difficulty identifying urgent and sensitive cases.
- Inefficient coordination between departments.

## 💡 Our Solution

MASTERmind introduces a coordinated AI-driven ecosystem that can:

- Understand and extract information from citizen complaints.
- Classify grievances and identify relevant departments.
- Detect duplicate or similar complaints.
- Retrieve relevant policies and historical information.
- Assess urgency and potential SLA violations.
- Recommend appropriate actions.
- Escalate sensitive cases for human review.
- Maintain transparent complaint tracking and audit trails.

## 🧠 Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, Tailwind CSS |
| Backend | Python, FastAPI |
| Agent Orchestration | LangGraph |
| LLM | Google Gemini API |
| Database | Supabase PostgreSQL (SQLAlchemy 2.0 + Alembic) |
| Vector Database | ChromaDB (Local Persistent Store) |
| Embeddings | Local Scikit-learn TF-IDF + SVD (`tfidf_rag_pipeline.joblib`) |
| Machine Learning | Scikit-learn (`sla_breach_model_v1.joblib` + deterministic fallback) |

## 🏗️ Architecture

MASTERmind follows a modular architecture:

1. Experience Layer – Citizen and administrator interfaces.
2. Backend & Workflow Layer – APIs and agent orchestration.
3. Intelligence Layer – LLM, RAG, embeddings and predictive analytics.
4. Data & Knowledge Layer – Structured and vector storage.
5. Action & Integration Layer – Controlled actions, notifications and audit trails.

## 🔄 Proposed Workflow

Citizen Complaint → Information Extraction → Classification → Policy Validation → Duplicate Detection → Urgency Assessment → Human Review / Action Recommendation → Status Tracking.

## 🔐 Responsible AI

- Human oversight for sensitive grievances.
- Privacy-conscious complaint handling.
- Validated backend actions.
- Transparent audit trails.
- No automatic closure of sensitive complaints.

## 📁 Project Structure

```text
MASTERmind-AI/
├── frontend/
├── backend/
├── data/
├── docs/
├── scripts/
├── tests/
└── README.md
```

## 🚀 Project Status

Layers 1–4 and Layer 5 Stages 5.1–5.3 are implemented and verified:
- **Layer 1 & 2:** Official CSV ingestion, Supabase PostgreSQL (`SQLAlchemy 2.0` + `Alembic`), 5-role RBAC, deterministic `CategoryMaster` policy gate, state-machine validation, and immutable `AuditEvent` logging.
- **Layer 3:** 5-agent pre-confirmation LangGraph intake workflow with AES-256 encrypted PostgreSQL checkpoints, EN/HI/MR localization, citizen confirmation gate, and privacy-safe LangSmith tracing.
- **Layer 4:** Local TF-IDF + SVD ChromaDB advisory precedent search (`./data/chroma`), multi-signal duplicate detection & incident clustering, and Scikit-learn SLA risk prediction (`data/models/sla_breach_model_v1.joblib`) with deterministic fallback.
- **Layer 5 (5.1–5.5):** Production auth hardening (`/api/auth/citizen-session`, `/api/auth/login`), rate-limiting & `X-Request-ID` middleware, backend voice intake (`POST /api/intake/voice`), complete simulated notification sink (`GET /api/notifications`), periodic SLA sweep scheduler, composite DB indexes, batched queries + pagination, deep readiness probe (`GET /api/health/ready`), Docker + Compose packaging, deterministic demo seeding (`scripts/demo_seed.py`), and end-to-end 3-scenario validation.

See [docs/DEMO_AND_DEPLOYMENT.md](docs/DEMO_AND_DEPLOYMENT.md) for the complete container deployment guide, production hosting recommendations, and 3-scenario Hackathon Demo Runbook.

## 🗄️ Database Migrations & Health Probes

### Running Alembic Migrations
Ensure `DATABASE_URL` (and optionally `MIGRATION_DATABASE_URL`) is configured in `.env`, then run from the project root or `backend/`:
```powershell
python -m alembic -c backend/alembic.ini upgrade head
```
Revisions included:
1. `0001_initial_schema` — Core 12 domain tables (`departments`, `categories`, `historical_grievances`, `incidents`, `grievances`, `status_history`, `case_links`, `precedent_links`, `sla_predictions`, `escalations`, `human_reviews`, `notifications`, `audit_events`).
2. `0002_intake_checkpoints` — `intake_sessions` + LangGraph PostgreSQL checkpoint tables.
3. `0003_production_indexes` — Composite and query-pattern indexes across hot status, SLA deadline, notification, case-link, and audit paths.

### Seed Data, Vector Index & SLA Artifact Setup
```powershell
python scripts/migrate_to_postgres.py
python scripts/index_historical_grievances.py
python scripts/train_sla_model.py
```

### Liveness & Readiness Endpoints
- `GET /api/health` — Lightweight liveness check reporting active database dialect and `auth_mode` (`development` / `production`).
- `GET /api/health/ready` — Deep readiness probe returning `200 ready` or `503 not_ready` with sanitized subsystem statuses (`database`, `master_data`, `checkpointer`, `sla_model`, `rag_vector_store`, `sla_scheduler`) without exposing secrets or connection strings. Pass `?strict=true` to require local SLA ML and ChromaDB vector stores to both report `ready`.

## 🔭 Observability (LangSmith)

### Configuration
Copy `.env.example` to `.env` (never commit `.env` or expose API keys) and configure:

```env
LANGCHAIN_TRACING_V2=true
LANGCHAIN_API_KEY=<your-langsmith-api-key>
LANGCHAIN_PROJECT=mastermind-ai
LANGCHAIN_ENDPOINT=https://api.smith.langchain.com
```

### Viewing Traces
- Non-sensitive citizen workflows emit redacted trace metadata (`workflow_run_id`, `agent_name`, `model_name`, `language`, `classification_confidence`, `policy_decision`, `execution_status`, `timestamp`).
- Eligible responses include `langsmith_trace_url`, which links directly to the run inside your LangSmith project (`LANGCHAIN_PROJECT`).

### Privacy & Sensitive-Case Exclusion
- Direct PII (`phone`, `email`, 12-digit IDs, name/address hints) and internal checkpoint/secret keys are scrubbed by `sanitize_payload_for_langsmith` before external export.
- Any complaint flagged `sensitive=True` or `identity_hiding=True` automatically disables LangSmith tracing (`tracing_context(enabled=False)`), sets `external_tracing_enabled=False`, and omits `langsmith_trace_url`.
- If LangSmith is disabled or unreachable, the grievance workflow continues running safely without error.

## 🧪 Running the Complete Test Suite

### Backend Tests (Layers 1 – 3.10)
```powershell
python -m pytest tests/ -v
```

### Frontend Tests, Typecheck & Production Build
```powershell
npm --prefix frontend run typecheck
npm --prefix frontend run test
npm --prefix frontend run build
```

## 👥 Team

Developed by the MASTERmind AI team.

---

*Inspired by strategic thinking, intelligent coordination and a little Midnights magic. ♟️✨*