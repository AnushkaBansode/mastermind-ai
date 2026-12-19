# PostgreSQL Concurrency Results

**Date:** 2026-12-19  
**Test:** `tests/test_yash_concurrency_idempotency.py::test_postgresql_concurrent_incident_linking`

---

## Status: NOT EXECUTED (Blocked by Missing Infrastructure)

- **Environment Check:**
  - `settings.is_postgres_configured()` returned `False`
  - `DATABASE_URL` and `TEST_POSTGRES_URL` environment variables are unset
  - `psql` and `pg_isready` are not installed on the local host
- **Implementation Status:** Implemented in `tests/test_yash_concurrency_idempotency.py` using independent per-thread `Session` instances and `threading.Barrier` synchronization.
- **SQLite Caveat:** Local SQLite WAL results do **not** establish PostgreSQL `READ COMMITTED` concurrency safety.

---

## Exact Command to Run Against PostgreSQL
```bash
TEST_POSTGRES_URL="postgresql+psycopg://<USER>:<PASSWORD>@<HOST>:<PORT>/<TEST_DB>" \
  .venv/bin/python -m pytest tests/test_yash_concurrency_idempotency.py::test_postgresql_concurrent_incident_linking -v
```
