# Latency & Performance Benchmark Report

**Date:** 2026-12-19  
**Environment:** Python 3.13.1, `macOS-27.2.1-arm64-arm-64bit-Mach-O`, SQLite (file-backed)  
**Test File:** `tests/test_yash_performance_benchmarks.py::test_critical_operations_latency_benchmarks`  
**Command:** `.venv/bin/python -m pytest tests/test_yash_performance_benchmarks.py -v -s`  
**Status:** **Executed and PASSED** (warm-up run performed before timed iterations; synthetic fixtures only)

---

## Measured Latency Statistics (Milliseconds)

| Operation | Runs | Records / Scope | SQL Queries | Avg (ms) | p50 (ms) | p95 (ms) | Max (ms) |
|---|---|---|---|---|---|---|---|
| `compute_semantic_similarity` (CPU/lexical) | 25 | 2 texts | 0 | **1.958** | **1.943** | **2.154** | **2.326** |
| `detect_and_group_duplicates` | 10 | 20 open grievances | 8 | **40.451** | **40.159** | **41.979** | **41.979** |
| `link_grievances_to_incident` (new link) | 5 | 2 grievances | 10 | **3.350** | **3.252** | **3.734** | **3.734** |
| `link_grievances_to_incident` (2-cluster reconcile) | 4 | 4 grievances / 2 clusters | 15 | **4.823** | **4.445** | **6.305** | **6.305** |
| `predict_sla_breach` (ML inference + category) | 25 | 1 grievance | cached/1 | **1.734** | **1.706** | **1.990** | **2.003** |
| `run_periodic_sla_sweep` (repeat sweep) | 10 | 40 open grievances | 241 | **126.355** | **126.319** | **128.024** | **128.024** |
