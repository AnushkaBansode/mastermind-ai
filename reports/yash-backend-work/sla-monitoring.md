# Scheduled SLA Monitoring — Implementation Report

**Module:** `backend/app/services/sla_service.py` (`run_periodic_sla_sweep`, `SlaSweepScheduler`)  
**Lifecycle:** Started and stopped cleanly via FastAPI `lifespan` in `backend/app/main.py`.

## Improvements Implemented
- **Eliminated N+1 Escalation Queries:** `run_periodic_sla_sweep()` now pre-fetches all existing `Escalation.grievance_id` values for open grievances in a single `IN` query rather than querying per grievance inside the sweep loop.
- **Idempotency & Error Recovery:** Individual grievance errors inside `run_periodic_sla_sweep()` roll back only the failing unit of work and increment `errors_count` while continuing the sweep. `SlaSweepScheduler.run_once_sync()` isolates session lifecycle and tracks `run_count`, `error_count`, and `last_summary` for `/api/health/ready`.
- **Multi-Instance Safety:** Concurrent `IntegrityError` on `Escalation` creation is handled via rollback and re-query in `persist_sla_prediction_and_escalation()`.
