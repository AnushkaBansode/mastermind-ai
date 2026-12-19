# Regression & Full Suite Test Results

**Date:** 2026-12-19  
**Command:** `.venv/bin/python -m pytest tests/ -v`  
**Duration:** 51.39s

---

## Summary Counts
- **Total Collected:** 104
- **Executed and Passed:** **98**
- **Executed and Failed:** **3** (all 3 are pre-existing environment/unrelated failures unchanged from baseline)
- **Skipped / Not Executed (Blocked by missing PostgreSQL):** **3**
  - `tests/test_layer3_api_integration.py::test_orchestrated_workflow_with_mocked_gemini_and_supabase_postgres_checkpointing`
  - `tests/test_layer3_checkpointing.py::test_supabase_postgres_encrypted_checkpoint_persist_and_cross_instance_resume`
  - `tests/test_yash_concurrency_idempotency.py::test_postgresql_concurrent_incident_linking`

---

## Suite Breakdown (Assigned Scope)
- `tests/test_layer4_duplicate_detection.py`: **5 PASSED**
- `tests/test_layer4_sla_prediction.py`: **4 PASSED**
- `tests/test_layer5_stage2_voice_notifications_sla.py`: **3 PASSED**
- `tests/test_yash_concurrency_idempotency.py`: **5 PASSED, 1 SKIPPED**
- `tests/test_yash_performance_benchmarks.py`: **5 PASSED**

---

## Pre-Existing Unrelated Failures (Unchanged from Baseline)
1. `tests/test_layer2_api_and_policy.py::test_sqlite_preservation_and_parity_verification`  
   - **Error:** `FileNotFoundError: .../data/processed/mastermind_dev.db` (missing local seeded SQLite DB).
2. `tests/test_layer4_rag_precedents.py::test_post_confirmation_langgraph_rag_persistence_and_api_integration`  
   - **Error:** `assert 0 == 3` (unindexed local `data/chroma/`).
3. `tests/test_layer5_stage4_5_deployment_demo.py::test_stage5_5_complete_three_scenarios_security_and_resilience`  
   - **Error:** `assert 422 == 200` on `POST /api/intake/{request_id}/clarify` (pre-existing schema mismatch outside assigned scope).
