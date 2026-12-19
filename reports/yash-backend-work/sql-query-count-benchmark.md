# SQL Query-Count Benchmark Report

**Date:** 2026-12-19  
**Target Function:** `run_periodic_sla_sweep()` (`backend/app/services/sla_service.py`)  
**Instrumentation:** SQLAlchemy `before_cursor_execute` event listener (`SqlQueryCounter` in `tests/test_yash_performance_benchmarks.py`)  
**Database:** File-backed SQLite (test harness), `PRAGMA foreign_keys=ON`  
**Command:** `.venv/bin/python -m pytest tests/test_yash_performance_benchmarks.py -k "sql_query_count" -v -s`

---

## Measured SQL Statement Counts

| Scenario | Open Grievances | New Escalations | First Sweep Total (SELECT / INSERT) | Repeat Sweep Total (SELECT / INSERT) | Status |
|---|---|---|---|---|---|
| Small Batch (`N=5`) | 5 | 5 | **67** (`31 SELECT`, `36 INSERT`) | **31** (`31 SELECT`, `0 INSERT`) | **PASS** |
| Medium Batch (`N=20`) | 20 | 20 | **262** (`121 SELECT`, `141 INSERT`) | **121** (`121 SELECT`, `0 INSERT`) | **PASS** |
| Large Batch (`N=50`) | 50 | 50 | **652** (`301 SELECT`, `351 INSERT`) | **301** (`301 SELECT`, `0 INSERT`) | **PASS** |
| Mixed Risk + Existing (`N=15`) | 15 (5 LOW, 5 MED, 5 CRIT; 2 pre-escalated) | 8 | **123** (`66 SELECT`, `57 INSERT`) | — | **PASS** |

---

## Scaling Analysis
- **Repeat Sweep:** Exact linear formula `6 * N + 1` `SELECT` statements (1 initial open-grievance + 1 batch `Escalation` pre-fetch amortized, plus per-evaluated-grievance `CategoryMaster`, `SlaPrediction`, `Escalation`, and notification checks).
- **First Sweep:** Exact linear formula `13 * N + 2` total statements (`6 * N + 1` `SELECT`, `7 * N + 1` `INSERT`).
- **N+1 Check:** The batch `Escalation` pre-fetch (`Escalation.grievance_id.in_(open_gids)`) eliminated the per-grievance `Escalation` pre-check; remaining per-grievance queries scale strictly `O(N)` with evaluated grievances (no `O(N^2)` growth).
- **Pre-fix Baseline:** Not measured prior to the N+1 fix (not invented).
