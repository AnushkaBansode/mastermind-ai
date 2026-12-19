# Duplicate Detection — Implementation Report

**Module:** `backend/app/services/duplicate_service.py`  
**Model Version:** `multi-signal-dup-detector-v1`

## Scoring & Configuration
- `DuplicateScoringConfig` defaults:
  - `semantic_weight = 0.55`, `geo_weight = 0.25`, `temporal_weight = 0.20`
  - `duplicate_link_threshold = 0.70`, `candidate_display_threshold = 0.50`
  - `min_semantic_threshold = 0.32`, `min_geo_threshold = 0.50`
  - `temporal_window_days = 14.0`, `max_candidates_scan = 100`
- Added `__post_init__` validation enforcing non-negative weights summing to `1.0`, `[0, 1]` thresholds, `candidate_display_threshold <= duplicate_link_threshold`, positive `temporal_window_days`, and `max_candidates_scan >= 1`.

## Signal Improvements
- **Text / Semantic:** Added `unicodedata.normalize("NFKC", ...)` in `_issue_tokens()` and `compute_semantic_similarity()`, preserving safe fallback (`0.0`) on empty/whitespace/short inputs. *Honest limitation:* lexical TF-IDF + Jaccard is monolingual/script-bound and does not perform cross-lingual EN/HI/MR semantic matching.
- **Geographical:** `_normalize_location()` now applies NFKC normalization, preserves Unicode Devanagari range (`\u0900-\u097f`), and resolves known locality spelling aliases (`vazirabad` ↔ `wazirabad`) via `_LOCALITY_ALIASES` without merging distinct localities.
- **Temporal:** `compute_temporal_similarity()` safely handles `None`, naive, and timezone-aware datetimes in UTC, and `build_duplicate_candidates_payload_batch()` accepts `scoring_config` so displayed candidate metadata uses the configured `temporal_window_days`.

## Privacy & Audit
- Sensitive and identity-hiding grievances are excluded from candidate scans and cross-ticket linking (`DUPLICATE_CHECK_SKIPPED_SENSITIVE`).
- Non-privileged actors cannot view sensitive duplicate links in `build_duplicate_candidates_payload_batch()`.
