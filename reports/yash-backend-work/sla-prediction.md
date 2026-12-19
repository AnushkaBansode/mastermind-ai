# SLA Prediction — Implementation Report

**Module:** `backend/app/services/sla_service.py`  
**Models:** `SlaPrediction`, `HistoricalGrievance`

## Implementation Summary
- **Leakage-Free Training:** `prepare_historical_sla_dataset()` and `train_and_evaluate_sla_models()` strictly use pre-resolution features (`PREDICTIVE_FEATURE_COLUMNS`) and exclude `LEAKAGE_FORBIDDEN_COLUMNS`.
- **Synthetic Data Disclaimer:** `SlaPredictionResult.synthetic_training_disclaimer` explicitly notes that the model is trained on synthetic `mock_grievance_history.csv` data only.
- **Resilience & Missing Features:** Hardened `predict_sla_breach()` to safely default missing `created_at`, `broad_location_taluka`, `urgency`, and `category_id` values while preserving deterministic fallback (`SLA_FALLBACK_MODEL_VERSION`) when the Joblib artifact is unavailable.
- **Sensitive Safeguards:** Sensitive and `HUMAN_REVIEW` grievances retain human oversight and never auto-close.
