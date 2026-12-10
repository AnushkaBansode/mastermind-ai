# ♟️ MASTERmind AI

### An Agentic AI-Powered Grievance Redressal Ecosystem

**Every Complaint Has a Strategy. Every Voice Deserves a Resolution.**

MASTERmind AI is an intelligent, multi-agent grievance redressal platform designed to transform how citizen complaints are understood, analysed, prioritised and resolved.

By combining Agentic AI, Retrieval-Augmented Generation (RAG), intelligent workflow orchestration and predictive analytics, MASTERmind aims to make grievance management more transparent, efficient and citizen-centric.

## 🎯 Problem Statement

Traditional grievance redressal systems often face challenges such as:
- Delayed complaint processing.
- Manual classification and prioritisation.
- Duplicate complaints.
- Lack of transparent tracking.
- Difficulty identifying urgent and sensitive cases.
- Inefficient coordination between departments.

## 💡 Our Solution

MASTERmind introduces a coordinated AI-driven ecosystem that can:

- Understand and extract information from citizen complaints.
- Classify grievances and identify relevant departments.
- Detect duplicate or similar complaints.
- Retrieve relevant policies and historical information.
- Assess urgency and potential SLA violations.
- Recommend appropriate actions.
- Escalate sensitive cases for human review.
- Maintain transparent complaint tracking and audit trails.

## 🧠 Technology Stack

| Layer | Technologies |
|---|---|
| Frontend | React, Vite, Tailwind CSS |
| Backend | Python, FastAPI |
| Agent Orchestration | LangGraph |
| LLM | Google Gemini API |
| Database | Supabase PostgreSQL |
| Vector Database | ChromaDB |
| Embeddings | Sentence Transformers |
| Machine Learning | Scikit-learn |

## 🏗️ Architecture

MASTERmind follows a modular architecture:

1. Experience Layer – Citizen and administrator interfaces.
2. Backend & Workflow Layer – APIs and agent orchestration.
3. Intelligence Layer – LLM, RAG, embeddings and predictive analytics.
4. Data & Knowledge Layer – Structured and vector storage.
5. Action & Integration Layer – Controlled actions, notifications and audit trails.

## 🔄 Proposed Workflow

Citizen Complaint → Information Extraction → Classification → Policy Validation → Duplicate Detection → Urgency Assessment → Human Review / Action Recommendation → Status Tracking.

## 🔐 Responsible AI

- Human oversight for sensitive grievances.
- Privacy-conscious complaint handling.
- Validated backend actions.
- Transparent audit trails.
- No automatic closure of sensitive complaints.

## 📁 Project Structure

```text
MASTERmind-AI/
├── frontend/
├── backend/
├── data/
├── docs/
├── scripts/
├── tests/
└── README.md
```

## 🚀 Project Status

Layers 1, 2, and 3 (Data Foundation, PostgreSQL Policy Core, and Multi-Agent LangGraph Intake + Frontend Integration + LangSmith Observability) are implemented and verified.

## 🔭 Observability (LangSmith)

### Configuration
Copy `.env.example` to `.env` (never commit `.env` or expose API keys) and configure:

```env
LANGCHAIN_TRACING_V2=true
LANGCHAIN_API_KEY=<your-langsmith-api-key>
LANGCHAIN_PROJECT=mastermind-ai
LANGCHAIN_ENDPOINT=https://api.smith.langchain.com
```

### Viewing Traces
- Non-sensitive citizen workflows emit redacted trace metadata (`workflow_run_id`, `agent_name`, `model_name`, `language`, `classification_confidence`, `policy_decision`, `execution_status`, `timestamp`).
- Eligible responses include `langsmith_trace_url`, which links directly to the run inside your LangSmith project (`LANGCHAIN_PROJECT`).

### Privacy & Sensitive-Case Exclusion
- Direct PII (`phone`, `email`, 12-digit IDs, name/address hints) and internal checkpoint/secret keys are scrubbed by `sanitize_payload_for_langsmith` before external export.
- Any complaint flagged `sensitive=True` or `identity_hiding=True` automatically disables LangSmith tracing (`tracing_context(enabled=False)`), sets `external_tracing_enabled=False`, and omits `langsmith_trace_url`.
- If LangSmith is disabled or unreachable, the grievance workflow continues running safely without error.

## 🧪 Running the Complete Test Suite

### Backend Tests (Layers 1 – 3.10)
```powershell
python -m pytest tests/ -v
```

### Frontend Tests, Typecheck & Production Build
```powershell
npm --prefix frontend run typecheck
npm --prefix frontend run test
npm --prefix frontend run build
```

## 👥 Team

Developed by the MASTERmind AI team.

---

*Inspired by strategic thinking, intelligent coordination and a little Midnights magic. ♟️✨*