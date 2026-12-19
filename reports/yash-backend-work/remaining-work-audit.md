# Phase A — Remaining Work Audit

**Date:** 2026-12-19  
**Repository:** `/Users/yash/Desktop/mastermind-ai`  
**Branch:** `feature/yash-duplicate-detection`  

---

## 1. Existing Test Coverage (Verified)
- `tests/test_layer4_duplicate_detection.py`: 5 tests (positive/negative controls, sensitive privacy, LangGraph E2E, `DuplicateScoringConfig` validation + signal edge cases, sequential two-cluster `Incident` reconciliation + sequential `(A,B)`/`(B,A)` idempotency).
- `tests/test_layer4_sla_prediction.py`: 4 tests (leakage prevention & training, probabilities/fallback, sensitive safeguards & escalation flow, missing features + `ESCALATION_STAGE_UPDATED` audit + resolved exclusion + citizen 403 RBAC).
- `tests/test_layer5_stage2_voice_notifications_sla.py`: 3 tests (voice intake, mock notification sink/RBAC, periodic SLA sweep idempotency & scheduler recovery).
- **Gap:** No multi-threaded concurrency tests for `link_grievances_to_incident()`, no SQL statement query-count instrumentation for `run_periodic_sla_sweep()`, and no reproducible latency/performance benchmarks.

---

## 2. Database Configuration & PostgreSQL Availability
- **Runtime Settings (`backend/app/core/config.py`):** `app_env = "development"`, `is_postgres_configured() = False` (no `DATABASE_URL` or `.env` configured).
- **Local CLI Tools:** `psql` and `pg_isready` are not installed on this host (`psql not found`, `pg_isready not found`).
- **Conclusion:** Live PostgreSQL testing is **BLOCKED by missing infrastructure** in this local environment. Concurrency tests will be implemented to support both SQLite (executed locally with independent per-thread `Session`s) and PostgreSQL (gated on `TEST_POSTGRES_URL` / `DATABASE_URL`, marked `NOT EXECUTED` locally with exact run commands documented).

---

## 3. Concurrency Protections & Transaction Boundaries
- **`link_grievances_to_incident()` (`backend/app/services/grievance_service.py`):**
  - Checks `CaseLink` existence in both directions `(A, B)` and `(B, A)` via `db.scalar(select(CaseLink)...)` before inserting.
  - Catches `IntegrityError`, calls `db.rollback()`, and re-fetches the existing `Incident`.
  - **Schema / Concurrency Gap (Deferred for Tech-Lead Approval):** `CaseLink` (`backend/app/db/models.py`) has **no** database-level unique constraint on `(grievance_id, related_grievance_id)` or unordered pair `(LEAST(...), GREATEST(...))`. Under simultaneous threads/processes, two transactions can both observe `existing_link is None`, insert distinct `CaseLink` rows with different UUID primary keys, and both commit without raising `IntegrityError`. Similarly, simultaneous creation of a new `Incident` for the same pair can create two `Incident` rows where the last writer wins on `Grievance.root_incident_id`, leaving an unreferenced `Incident` row.
- **`persist_sla_prediction_and_escalation()` (`backend/app/services/sla_service.py`):**
  - Uses deterministic primary key `Escalation.escalation_id = f"ESC-{grievance.public_reference}"` and catches `IntegrityError` on `db.flush()` with rollback + re-query.
  - `has_recent_notification()` checks recent notifications in-application; without a distributed lock across multiple app instances, simultaneous sweeps could still race on notification inserts (deferred for tech-lead approval).

---

## 4. Query Behavior & Optimizations
- **`run_periodic_sla_sweep()` (`backend/app/services/sla_service.py`):**
  - Fetches all open grievances (`status NOT IN ('RESOLVED', 'CLOSED')`) in 1 query.
  - Pre-fetches existing `Escalation.grievance_id` rows for open grievances in 1 `IN` query (eliminating the previous per-grievance `Escalation` N+1 query).
  - Inside the loop, for each grievance meeting the evaluation filter (`remaining <= warn_window`, `urgency == "high"`, or `has_existing_esc`), it calls `predict_sla_breach()` (which queries `CategoryMaster` via `db.get`) and `persist_sla_prediction_and_escalation()` (which queries `SlaPrediction`, `Escalation`, and `has_recent_notification()`).
  - Phase C will measure exact SQL statement counts (`SELECT`, `INSERT`, `UPDATE`, etc.) across small, medium, and large batches using SQLAlchemy `before_cursor_execute`.
