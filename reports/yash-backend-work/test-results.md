# Final Test Results Report

**Date:** 2026-12-19  
**Python / Virtualenv:** `.venv/bin/python` (Python 3.13.1, pytest 9.2.0)  
**Branch:** `feature/yash-duplicate-detection`

---

## 1. Assigned Scope Suites

Command: `.venv/bin/python -m pytest tests/test_layer4_duplicate_detection.py tests/test_layer4_sla_prediction.py tests/test_layer5_stage2_voice_notifications_sla.py -v`

- **Result:** **12 PASSED, 0 FAILED, 0 SKIPPED** in 9.68s
  - `tests/test_layer4_duplicate_detection.py`: **5 PASSED** (3 baseline + 2 new tests covering `DuplicateScoringConfig` validation, empty/short text, `Vazirabad`/`Wazirabad` alias, naive/aware UTC & 14d temporal boundaries, two-cluster `Incident` reconciliation, and bidirectional `(A,B)`/`(B,A)` `CaseLink` idempotency)
  - `tests/test_layer4_sla_prediction.py`: **4 PASSED** (3 baseline + 1 new test covering missing features, `HIGH`→`CRITICAL` `ESCALATION_STAGE_UPDATED` audit trail, resolved grievance exclusion, and citizen `403` RBAC)
  - `tests/test_layer5_stage2_voice_notifications_sla.py`: **3 PASSED**

---

## 2. Full Backend Suite

Command: `.venv/bin/python -m pytest tests/ -v`

- **Total Collected:** 93
- **PASSED:** 88
- **FAILED:** 3 (exact same 3 pre-existing environment/unrelated failures observed in `baseline-tests.md`)
- **SKIPPED:** 2 (`test_orchestrated_workflow_with_mocked_gemini_and_supabase_postgres_checkpointing`, `test_supabase_postgres_encrypted_checkpoint_persist_and_cross_instance_resume` — live PostgreSQL/Supabase `DATABASE_URL` not set)
- **Duration:** 46.53s
