# Phase 2 — Baseline Test Report

**Date:** 2026-12-19  
**Python / Virtualenv:** `.venv/bin/python` (Python 3.13.1, pytest 9.2.0)  
**Branch:** `feature/yash-duplicate-detection`

---

## 1. Targeted Baseline Suites (Assigned Scope)

| Suite | Result | Details |
|---|---|---|
| `tests/test_layer4_duplicate_detection.py` | **3 PASSED** (27.27s) | Positive/negative controls, record preservation, sensitive privacy, LangGraph E2E |
| `tests/test_layer4_sla_prediction.py` | **3 PASSED** | Leakage prevention & training, probabilities/fallback, sensitive safeguards & escalation flow |
| `tests/test_layer5_stage2_voice_notifications_sla.py` | **3 PASSED** | Voice intake, mock notification sink/RBAC, periodic SLA sweep idempotency & scheduler recovery |

**Assigned Scope Total:** **9 PASSED, 0 FAILED**

---

## 2. Full Backend Suite (`tests/ -v`)

- **Total:** 90 collected
- **Passed:** 85
- **Failed:** 3 (pre-existing environment / unrelated test issues)
- **Skipped:** 2 (Supabase PostgreSQL live checkpointing tests — skipped when `DATABASE_URL` is not configured)
- **Duration:** 42.84s

### Pre-Existing Failures (Unmodified Baseline)
1. `tests/test_layer2_api_and_policy.py::test_sqlite_preservation_and_parity_verification`  
   - **Error:** `FileNotFoundError: .../data/processed/mastermind_dev.db`  
   - **Cause:** Local SQLite DB (`data/processed/`, gitignored) has not been seeded via `scripts/import_data.py`. Environment/setup dependency, not a code failure.
2. `tests/test_layer4_rag_precedents.py::test_post_confirmation_langgraph_rag_persistence_and_api_integration`  
   - **Error:** `assert 0 == 3`  
   - **Cause:** Local ChromaDB vector store (`data/chroma/`, gitignored) has not been indexed via `scripts/index_historical_grievances.py`. Environment/setup dependency.
3. `tests/test_layer5_stage4_5_deployment_demo.py::test_stage5_5_complete_three_scenarios_security_and_resilience`  
   - **Error:** `assert 422 == 200` on `POST /api/intake/{request_id}/clarify` with `{"answer": ...}`.  
   - **Cause:** Pre-existing test/schema mismatch outside assigned scope. Not modified.
