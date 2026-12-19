# Phase 1 — Read-Only Backend Audit Report

**Repository:** `/Users/yash/Desktop/mastermind-ai`  
**Branch:** `feature/yash-duplicate-detection`  
**Date:** 2026-12-19  
**Scope:** Duplicate Detection, Incident Grouping, SLA Prediction, Scheduled SLA Monitoring, and Escalation Services.

---

## 1. Architecture Summary

- **Entrypoint (`backend/app/main.py`):** `create_application()` configures FastAPI with reliability middleware, CORS, `api_router` (`/api/*`), `intake_router` (`/api/intake/*`), and a `lifespan` manager that initializes `CheckpointManager`, `LangSmithTraceManager`, and `SlaSweepScheduler`.
- **Database (`backend/app/db/models.py`, `backend/alembic/versions/`):** SQLAlchemy 2.0 ORM with 13 domain tables + `intake_sessions` + LangGraph checkpoint tables. Production indexes are defined in `0003_production_indexes.py`.
- **Workflow (`backend/app/workflows/intake_graph.py`):** `build_intake_graph()` runs:
  - Pre-confirmation: `language_understanding` → `information_extraction` → `clarification` → `category_classification` → `policy_validation` → `confirmation_gate` (`interrupt()`).
  - Post-confirmation: `rag_precedent` → `duplicate_detection` → `sla_prediction` → `END`.

---

## 2. Duplicate Detection Audit (`backend/app/services/duplicate_service.py`)

### Actual Execution Flow
1. `duplicate_detection_node(state, config)` loads `Grievance` by `grievance_id` from `state` and calls `detect_and_group_duplicates()`.
2. **Privacy Gate:** If `grievance.sensitive` or `grievance.identity_hiding` is `True`, logs `DUPLICATE_CHECK_SKIPPED_SENSITIVE` audit event and returns `[]`.
3. **Candidate Retrieval:** Queries up to `max_candidates_scan=100` recent grievances where `grievance_id != current`, `sensitive == False`, `identity_hiding == False`, `status != "DRAFT"`, ordered by `created_at DESC`.
4. **Multi-Signal Scoring (`DuplicateScoringConfig`):**
   - **Semantic (`0.55`):** `compute_semantic_similarity()` combines word n-gram `(1,2)` TF-IDF cosine (`0.45`), char_wb `(3,5)` TF-IDF cosine (`0.25`), and `_issue_tokens()` Jaccard (`0.30`). Minimum: `0.32`.
   - **Geographical (`0.25`):** `compute_geographical_similarity()` normalizes `broad_location_taluka` and `broad_location_locality`, rejects masked/unspecified locations and conflicting talukas, returns `1.0` for exact match, `0.70–0.95` for token overlap, `0.25` (`False`) for same taluka only. Minimum: `0.50`.
   - **Temporal (`0.20`):** `compute_temporal_similarity()` applies linear decay over `temporal_window_days=14.0`.
5. **Filtering & Ranking:** Requires `sem >= 0.32`, `geo >= 0.50`, `time_match == True`, and `combined >= 0.50` (`candidate_display_threshold`). Sorts descending by `combined_score`.
6. **Auto-Linking:** If top candidate has `combined_score >= 0.70` (`duplicate_link_threshold`) and `_pair_already_linked()` is `None`, calls `grievance_service.link_grievances_to_incident()`.
7. **Audit & Serialization:** Writes `DUPLICATE_DETECTION_RUN` audit event. `build_duplicate_candidates_payload_batch()` batch-loads `CaseLink` rows in 2 queries and hides sensitive links from non-privileged actors.

### Strengths
- Explicit multi-signal design (never groups by `category_id` alone).
- Privacy-safe: sensitive and identity-hiding grievances are excluded from cross-ticket matching and citizen serialization.
- Batched serialization (`build_duplicate_candidates_payload_batch`) avoids N+1 queries on list endpoints.

### Weaknesses & Gaps
- `DuplicateScoringConfig` lacks validation (weights could be negative or not sum to `1.0`; thresholds/windows/scan limits unvalidated).
- `_normalize_location()` strips non-ASCII characters (`[^a-z0-9\s]`) and does not handle known regional spelling variations such as **Vazirabad vs Wazirabad**.
- `compute_semantic_similarity()` uses `stop_words="english"` and ASCII-biased tokenization; Unicode NFKC normalization is missing, and cross-lingual (EN/HI/MR) complaints cannot match lexically.
- `build_duplicate_candidates_payload_batch()` calls `compute_temporal_similarity()` with hardcoded default `14.0` instead of configurable window.

---

## 3. Incident Grouping Audit (`backend/app/services/grievance_service.py`)

### Actual Execution Flow
- `link_grievances_to_incident(db, primary_id_or_ref, duplicate_id_or_ref, similarity_score, explanation, actor)`:
  - Rejects self-linking (`400`).
  - Resolves `incident` from `primary.root_incident_id` or `duplicate.root_incident_id`, or creates a new `Incident` (redacting locality if either grievance is `identity_hiding`).
  - Sets `root_incident_id` on both `primary` and `duplicate`, inserts a `CaseLink`, writes `LINK_INCIDENT` audit event, and commits.

### Weaknesses & Bugs
1. **Incident Cluster Split / Orphaned Grievances:** If `primary` belongs to `Incident A` and `duplicate` belongs to `Incident B` (`A != B`), only `duplicate.root_incident_id` is updated to `A`. All other grievances and `CaseLink` rows on `Incident B` remain orphaned on `B`.
2. **Missing Idempotency in `link_grievances_to_incident()`:** Calling `link_grievances_to_incident(A, B)` twice or `(B, A)` creates duplicate `CaseLink` rows. No DB unique constraint exists on `(grievance_id, related_grievance_id)` or normalized pair.
3. **Concurrency:** Application-level `_pair_already_linked()` check can race under concurrent requests.

---

## 4. SLA Prediction Audit (`backend/app/services/sla_service.py`)

### Actual Execution Flow
- **Training:** `train_and_evaluate_sla_models()` trains Logistic Regression & Random Forest on completed `HistoricalGrievance` rows (synthetic `mock_grievance_history.csv`) using strictly pre-resolution features (`PREDICTIVE_FEATURE_COLUMNS`), explicitly excluding `LEAKAGE_FORBIDDEN_COLUMNS`. Saves best pipeline to `data/models/sla_breach_model_v1.joblib`.
- **Inference:** `predict_sla_breach()` loads cached Joblib artifact (mtime-checked with `threading.Lock`), computes `breach_probability` (with deadline proximity floors `>= 0.85` at `<= 6h` and `>= 0.68` at `<= 18h`), or falls back to deterministic rules (`SLA_FALLBACK_MODEL_VERSION`) if artifact is missing.
- **Persistence:** `persist_sla_prediction_and_escalation()` idempotently upserts `SlaPrediction` and writes `PREDICT_SLA_RISK` audit event.

### Weaknesses & Gaps
- `predict_sla_breach()` assumes `grievance.created_at` is non-None (could raise `AttributeError` on unpersisted/partial objects).
- `SlaPredictionResult` clearly includes `synthetic_training_disclaimer`, which must be preserved.

---

## 5. Scheduled SLA Monitoring Audit (`backend/app/services/sla_service.py`)

### Actual Execution Flow
- `SlaSweepScheduler` starts in FastAPI `lifespan` (`main.py`), running `run_periodic_sla_sweep()` in a worker thread every `sla_sweep_interval_seconds` (`300s`).
- `run_periodic_sla_sweep()` queries all open grievances (`status NOT IN ('RESOLVED', 'CLOSED')`), filters to those with `remaining <= warning_hours (24h)`, `urgency == 'high'`, or an existing `Escalation`, then runs `predict_sla_breach()` and `persist_sla_prediction_and_escalation()`.

### Weaknesses & Gaps
- **N+1 Queries in Sweep:** For each evaluated grievance, `run_periodic_sla_sweep()` issues separate queries for `Escalation`, `CategoryMaster`, `SlaPrediction`, and `has_recent_notification` (2+ queries).
- **Multi-Instance / Concurrency:** Multiple app instances running sweeps concurrently could race on `has_recent_notification()` and `Escalation` creation, potentially generating duplicate notifications or `IntegrityError`s on `ESC-<public_reference>`.

---

## 6. Escalation Engine Audit (`backend/app/services/sla_service.py`, `backend/app/api/routes.py`)

### Actual Execution Flow
- `persist_sla_prediction_and_escalation()` creates `Escalation(escalation_id=f"ESC-{grievance.public_reference}")` when `escalation_triggered` is `True` (`risk_level in {"HIGH", "CRITICAL"}` and not `RESOLVED`/`CLOSED`).
- Writes `PROACTIVE_SLA_ESCALATION` audit event and sends idempotent `SLA_ESCALATED` notifications to `SUPERVISOR` and `OFFICER` (or `SLA_WARNING` within `24h`).
- `GET /api/dashboard/sla-risk` aggregates workloads, escalations, and incident clusters.
- `POST /api/dashboard/sla-risk/{escalation_id}/acknowledge` marks `Escalation.acknowledged = True` (if row exists) and writes `SUPERVISOR_ACK_ESCALATION` audit event.

### Weaknesses & Gaps
- **Silent Overwrite on Risk Band Upgrade:** When an existing `Escalation` transitions (e.g. `HIGH` → `CRITICAL`), `escalation_row.risk_band` and `reason_summary` are overwritten in-place without writing an audit event recording the escalation stage change.
- **No Escalation Stage History:** No audit trail for `WARNING` → `HIGH` → `CRITICAL` transitions after initial creation.

---

## 7. Prioritized Improvement Plan

1. **Duplicate Detection (`duplicate_service.py`):**
   - Add `DuplicateScoringConfig.__post_init__` validation (non-negative weights summing to `1.0`, valid `[0,1]` thresholds, positive `temporal_window_days` and `max_candidates_scan`).
   - Add Unicode NFKC normalization, safe handling of empty/short texts, and locality alias normalization (e.g., `vazirabad` ↔ `wazirabad`).
   - Ensure `compute_temporal_similarity()` handles `None`/naive/aware datetimes cleanly and `build_duplicate_candidates_payload_batch()` uses consistent config.
2. **Incident Grouping & Idempotency (`grievance_service.py`):**
   - Fix `link_grievances_to_incident()` to safely reconcile two distinct `Incident` clusters (`A` and `B`) without orphaning grievances or `CaseLink`s, preserving `first_seen_at`/`last_seen_at` and marking merged incident `MERGED` with an audit event.
   - Make `link_grievances_to_incident()` idempotent when `(A, B)` or `(B, A)` is already linked (no duplicate `CaseLink` rows), and handle `IntegrityError` / concurrent races cleanly.
3. **SLA Prediction, Monitoring & Escalation (`sla_service.py`):**
   - Harden `predict_sla_breach()` against missing `created_at` or `category_id`.
   - Optimize `run_periodic_sla_sweep()` to batch-load existing `Escalation`, `CategoryMaster`, and `SlaPrediction` rows (eliminating N+1 queries) and handle concurrent sweep execution safely.
   - Record an `ESCALATION_STAGE_UPDATED` audit event whenever an existing `Escalation` upgrades its `risk_band` (e.g. `HIGH` → `CRITICAL`) so escalation history is never silently overwritten.
4. **Testing & Documentation:**
   - Extend `tests/test_layer4_duplicate_detection.py`, `tests/test_layer4_sla_prediction.py`, and `tests/test_layer5_stage2_voice_notifications_sla.py` with all required edge cases, concurrency/idempotency, privacy, and performance checks.
