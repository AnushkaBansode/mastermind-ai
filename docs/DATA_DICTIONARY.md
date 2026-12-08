# MASTERmind AI — Layer 1 Data Dictionary

All three raw CSV datasets live unmodified in `data/raw/`:
- `data/raw/grievance_category_master.csv` (30 records, 12 columns, `7,690` bytes)
- `data/raw/department_directory.csv` (20 records, 10 columns, `8,521` bytes)
- `data/raw/mock_grievance_history.csv` (800 records, 20 columns, `242,780` bytes)

> **Data Notice:** These files are synthetic demonstration data for Nanded district (`data_origin = SYNTHETIC_DEMO`, `is_real_contact = False`). Do not treat them as official government records or contact placeholder emails/webhooks.

---

## 1. File Encoding & Ingestion Notes
- **UTF-8 BOM:** All three files carry a UTF-8 BOM (`\ufeff`). Readers must open with `utf-8-sig`.
- **Extra Columns vs. Guide Summary:**
  - `grievance_category_master.csv` includes `responsible_department` and `policy_note` (12 columns total).
  - `department_directory.csv` includes `is_real_contact` and `notes` (10 columns total).
  - `mock_grievance_history.csv` includes `data_origin` (20 columns total).

---

## 2. Tables & Columns

### `grievance_category_master.csv` (30 rows, 0 nulls)
| Column | Type | Constraints / Values |
|---|---|---|
| `category_id` | `str` (PK) | `C001`–`C030` (30 unique) |
| `category` | `str` | Domain category label |
| `subcategory` | `str` | Specific subcategory (30 unique) |
| `responsible_department_id` | `str` (FK) | References `department_directory.department_id` |
| `responsible_department` | `str` | Matches `department_directory.department_name` |
| `default_assignee` | `str` | Placeholder duty officer name |
| `sla_days` | `int` | `1, 2, 3, 4, 5, 7, 10, 15` |
| `sensitive` | `bool` | `True` on `C010, C017, C018, C026, C030` (5 rows) |
| `identity_hiding` | `bool` | `True` on the same 5 rows |
| `default_priority` | `str` | `LOW`, `MEDIUM`, `HIGH`, `CRITICAL` |
| `auto_resolution_allowed` | `bool` | `False` on the 5 sensitive rows; `True` on 25 rows |
| `policy_note` | `str` | Policy directive per category |

### `department_directory.csv` (20 rows, 0 nulls)
| Column | Type | Constraints / Values |
|---|---|---|
| `department_id` | `str` (PK) | `D001`–`D020` (20 unique) |
| `department_name` | `str` | Department title |
| `service_scope` | `str` | Scope description |
| `jurisdiction_type` | `str` | `District-wide` (all 20 rows) |
| `jurisdiction_mapping` | `str` | Lists all 16 sample Nanded talukas |
| `contact_email_demo` | `str` | `demo-*@example.invalid` |
| `contact_channel` | `str` | `Mock email + mock webhook` |
| `mock_webhook_id` | `str` | `MOCK-WEBHOOK-D001`–`D020` |
| `is_real_contact` | `bool` | `False` (all 20 rows) |
| `notes` | `str` | Synthetic disclaimer |

### `mock_grievance_history.csv` (800 rows)
| Column | Type | Constraints / Distribution |
|---|---|---|
| `grievance_id` | `str` (PK) | `GRV-00001`–`GRV-00800` (800 unique) |
| `complaint_text` | `str` | English synthetic text (`690` unique out of `800`) |
| `category_id` | `str` (FK) | References `grievance_category_master.category_id` (0 missing) |
| `category`, `subcategory` | `str` | 0 mismatches vs. Category Master |
| `department_id` | `str` (FK) | References `department_directory.department_id` (0 missing) |
| `broad_location_taluka` | `str` | 16 talukas |
| `broad_location_locality` | `str` | 51 locality strings (`Vazirabad` and `Wazirabad` both present) |
| `submission_date` | `date` | `2024-01-06` to `2026-10-30` (0 nulls) |
| `resolution_date` | `date` (nullable) | `2024-01-16` to `2026-11-09` (`304` blank on open cases) |
| `status` | `str` | `Closed`: 294, `In Progress`: 220, `Resolved`: 202, `Submitted`: 84 |
| `resolution_text` | `str` (nullable) | `304` blank on open cases |
| `citizen_feedback` | `str` | `Not yet provided`: 304, `Partially satisfied`: 146, `No feedback received`: 125, `Not satisfied`: 124, `Satisfied`: 101 |
| `priority` | `str` | `MEDIUM`: 379, `HIGH`: 199, `CRITICAL`: 132, `LOW`: 90 |
| `sla_days` | `int` | Matches Category Master (0 mismatches) |
| `sensitive`, `identity_hiding` | `bool` | `True`: 127, `False`: 673 |
| `resolution_actor` | `str` | `HUMAN_OFFICER`: 403, `NOT_RESOLVED`: 304, `AI_SYSTEM_DEMO`: 93 |
| `ai_auto_closed` | `bool` | `True`: 93, `False`: 707 (`0` cases where `sensitive=True` & `ai_auto_closed=True`) |
| `data_origin` | `str` | `SYNTHETIC_DEMO` |

---

## 3. Verified Quality Findings
1. **Orphan Department (`D009`):** `D009` (`Women and Child Development Department`) has zero category or historical mappings (`C017` → `D017`, `C018` → `D018`).
2. **Locality Spelling Variation:** `Vazirabad` and `Wazirabad` both occur in `Nanded` taluka and must be normalized during duplicate clustering.
3. **SLA Breach Rate in History:** Among `496` resolved/closed historical cases, resolution duration spans `1`–`18` days and **`324 / 496 (65.3%)`** exceeded `sla_days`.
4. **English-Only History Text:** Historical records are English-only; multilingual Marathi/Hindi citizen inputs require normalization/multilingual embeddings.
