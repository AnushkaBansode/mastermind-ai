# Concurrency & Incident Idempotency Test Report

**Date:** 2026-12-19  
**Test File:** `tests/test_yash_concurrency_idempotency.py`  
**Command:** `.venv/bin/python -m pytest tests/test_yash_concurrency_idempotency.py -v`

---

## 1. Execution Status
- **Implemented:** 6 tests (5 SQLite multi-threaded + 1 PostgreSQL gated on `TEST_POSTGRES_URL`)
- **Executed & Passed:** **5 PASSED** (SQLite WAL with `threading.Barrier` and independent per-thread `Session`s) in 2.48s
- **Not Executed / Blocked:** **1 SKIPPED** (`test_postgresql_concurrent_incident_linking` — PostgreSQL server/CLI not available locally)

---

## 2. Scenario Results

| Scenario | Test | Status | Observed Behavior |
|---|---|---|---|
| 1. Simultaneous identical linking | `test_scenario1_simultaneous_identical_linking` | **PASS** | 3 threads via `Barrier`; final `Grievance.root_incident_id` consistent across both grievances; 1 `CaseLink` persisted. |
| 2. Reverse-order linking (`A->B` & `B->A`) | `test_scenario2_reverse_order_concurrent_linking` | **PASS** | Both grievances share the same final `root_incident_id`; no unexpected exceptions. |
| 3. Multiple grievances -> 1 incident | `test_scenario3_multiple_grievances_concurrent_linking_to_one_incident` | **PASS** | 4 concurrent workers; all grievances share valid `Incident`, `StatusHistory` and `AuditEvent` records intact. |
| 4. Simultaneous incident reconciliation | `test_scenario4_simultaneous_incident_reconciliation` | **PASS** | Two concurrent cross-cluster links (`A1-B1`, `A2-B2`); all 4 grievances point to a valid `Incident`. |
| 5. Transaction failure & rollback | `test_scenario5_transaction_failure_and_rollback_recovery` | **PASS** | Simulated `IntegrityError` on `db.commit()` rolled back cleanly: 0 `Incident`s, 0 `CaseLink`s, `root_incident_id` remained `None`. |
| 6. PostgreSQL concurrent linking | `test_postgresql_concurrent_incident_linking` | **SKIPPED** | **Blocked by missing infrastructure** (`DATABASE_URL` / `psql` unavailable). |

---

## 3. Exposed Race Condition (Deferred for Technical-Lead Approval)

In diagnostic verification of Scenario 1 (3 simultaneous threads linking the same unlinked pair on SQLite WAL):
- **Observed:** `results=3, errors=[], incidents=3, caselinks=1`.
- **Root Cause:** In `link_grievances_to_incident()` (`backend/app/services/grievance_service.py`), all 3 threads read `primary_inc is None` and `duplicate_inc is None` concurrently before any thread committed, creating 3 `Incident` rows; last writer won `Grievance.root_incident_id`, leaving 2 unreferenced `Incident` rows.
- **CaseLink Risk:** `CaseLink` (`backend/app/db/models.py`) also lacks a DB-level unordered-pair unique index, so under PostgreSQL `READ COMMITTED`, two simultaneous threads can both observe `existing_link is None` and insert duplicate `CaseLink` rows without raising `IntegrityError`.
- **Proposed Solution (Deferred):**
  1. Add row-level locking (`SELECT ... FOR UPDATE` ordered by `grievance_id`) in `link_grievances_to_incident()` on PostgreSQL.
  2. Add an Alembic migration (`0004`) creating a unique index on `(LEAST(grievance_id, related_grievance_id), GREATEST(grievance_id, related_grievance_id))` on `case_links`.
  - **Status:** **Deferred for technical-lead approval** (no schema migration or distributed lock added).
