# Incident Grouping & Idempotency — Implementation Report

**Module:** `backend/app/services/grievance_service.py` (`link_grievances_to_incident`)  
**Models:** `Incident`, `CaseLink`, `Grievance.root_incident_id`

## Improvements Implemented
1. **Two-Cluster Reconciliation:** When `primary` belongs to Incident A and `duplicate` belongs to Incident B (`A != B`), `link_grievances_to_incident()` selects the earlier-seen `Incident` as canonical, bulk-updates all `Grievance.root_incident_id` and `CaseLink.root_incident_id` references from the secondary incident to the canonical incident, updates `first_seen_at`/`last_seen_at`, marks the secondary incident `status = "MERGED"`, and writes a `RECONCILE_INCIDENTS` audit event. Zero grievances or `CaseLink` rows are orphaned.
2. **Bidirectional Idempotency:** Checks for an existing `CaseLink` in either direction `(primary, duplicate)` or `(duplicate, primary)` before inserting, preventing duplicate `CaseLink` rows on repeated or reverse calls.
3. **Concurrency Safety:** Handles `IntegrityError` cleanly with rollback and re-fetch of the persisted incident.
4. **Record Preservation:** Individual `Grievance` records, `public_reference`s, and `StatusHistory` timelines remain completely independent (`BR-06_PRESERVE_DUPLICATE_RECORDS`).
