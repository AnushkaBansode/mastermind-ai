from datetime import datetime, timezone
import json
import threading
from typing import Any

from fastapi import APIRouter, Depends, File, Form, Header, HTTPException, Request, UploadFile, status
from langgraph.types import Command
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, sessionmaker
from starlette.concurrency import run_in_threadpool

from app.agents.classification_agent import fetch_official_categories

from app.agents.intake_state import (
    SupportedLanguage,
    build_initial_intake_state,
    mask_pii_text,
)
from app.agents.language_agent import detect_protected_complaint_flags
from app.core.config import Settings, settings
from app.core.security import ActorContext, require_roles
from app.db.checkpointer import CheckpointManager
from app.db.models import (
    AuditEvent,
    CategoryMaster,
    Department,
    Grievance,
    IntakeSession,
    Notification,
    StatusHistory,
)
from app.db.session import get_db
from app.schemas.intake_models import (
    IntakeClarifyRequest,
    IntakeClassificationSummaryOut,
    IntakeConfirmRequest,
    IntakeConfirmResponse,
    IntakeDraftFieldsOut,
    IntakeDraftResponse,
    IntakePolicySummaryOut,
    IntakeTextRequest,
    WorkflowStepTraceOut,
)
from app.services.audit_service import write_audit_event
from app.services.intake_session_service import (
    IntakeLeaseHeartbeat,
    IntakeLeaseLostError,
    acquire_intake_clarification_lease,
    acquire_intake_confirmation_lease,
    commit_fenced_clarification_sync,
    create_intake_session,
    read_authorized_checkpoint_state,
    release_completed_confirmation_lease,
    restore_intake_session_status_if_locked,
    verify_intake_session_ownership,
)
from app.services.duplicate_service import build_duplicate_candidates_payload_for_grievance
from app.services.langsmith_service import LangSmithTraceManager
from app.services.llm_client import (
    GeminiInvocationError,
    GeminiMalformedResponseError,
    GeminiStructuredClient,
    GeminiUnavailableError,
)
from app.services.notification_service import (
    has_recent_notification,
    send_mock_notification,
    serialize_notification,
)
from app.services.policy_service import redact_sensitive_text
from app.services.rag_service import build_precedents_payload_for_grievance
from app.services.sla_service import build_sla_prediction_payload_for_grievance
from app.workflows.intake_graph import build_intake_graph

ALLOWED_AUDIO_MIME_TYPES: frozenset[str] = frozenset(
    {
        "audio/webm",
        "audio/wav",
        "audio/x-wav",
        "audio/wave",
        "audio/mpeg",
        "audio/mp3",
        "audio/ogg",
        "audio/mp4",
        "audio/m4a",
        "audio/aac",
        "audio/flac",
    }
)

router = APIRouter(prefix="/api/intake", tags=["intake"])
_INTAKE_GRAPH_CACHE_LOCK = threading.Lock()


def get_checkpoint_manager(request: Request) -> CheckpointManager:
    """Resolve the shared CheckpointManager from FastAPI app state (lazy-initialized)."""
    manager = getattr(request.app.state, "checkpoint_manager", None)
    if manager is None:
        manager = CheckpointManager(
            app_settings=settings,
            allow_in_memory_fallback=not settings.is_production(),
        )
        request.app.state.checkpoint_manager = manager
    return manager


def get_intake_graph(
    request: Request,
    manager: CheckpointManager = Depends(get_checkpoint_manager),
):
    """Return the cached compiled LangGraph intake workflow for this app and active checkpointer."""
    with _INTAKE_GRAPH_CACHE_LOCK:
        checkpointer = manager.get_checkpointer()
        cached = getattr(request.app.state, "_cached_intake_graph", None)
        if cached is not None and cached[0] is checkpointer:
            return cached[1]
        compiled = build_intake_graph(checkpointer)
        request.app.state._cached_intake_graph = (checkpointer, compiled)
        return compiled


def get_intake_llm_client() -> GeminiStructuredClient | None:
    """Dependency hook allowing tests to override GeminiStructuredClient cleanly."""
    return None


def get_intake_settings() -> Settings:
    """Dependency hook allowing tests to override runtime Settings cleanly."""
    return settings


def get_langsmith_trace_manager(
    request: Request,
    app_settings: Settings = Depends(get_intake_settings),
) -> LangSmithTraceManager:
    """Resolve LangSmithTraceManager cleanly (respecting test Settings overrides)."""
    existing = getattr(request.app.state, "langsmith_manager", None)
    if existing is not None and app_settings is settings:
        return existing
    return LangSmithTraceManager(app_settings=app_settings)


def _sanitize_workflow_trace(
    raw_trace: list[dict[str, Any]] | None,
    *,
    sensitive: bool,
    identity_hiding: bool,
) -> list[WorkflowStepTraceOut]:
    items: list[WorkflowStepTraceOut] = []
    for entry in raw_trace or []:
        summary = str(entry.get("summary") or "")
        if sensitive or identity_hiding:
            summary = mask_pii_text(summary, sensitive=False, identity_hiding=False)
        items.append(
            WorkflowStepTraceOut(
                node_name=str(entry.get("node_name") or "intake"),
                status=entry.get("status") or "completed",
                summary=summary,
                confidence=entry.get("confidence"),
                duration_ms=entry.get("duration_ms"),
                timestamp=str(entry.get("timestamp") or datetime.now(timezone.utc).isoformat()),
            )
        )
    return items


def _serialize_draft_response(
    *,
    session_row: IntakeSession,
    state: dict[str, Any],
    trace_url: str | None = None,
) -> IntakeDraftResponse:
    sensitive = bool(state.get("sensitive", session_row.sensitive))
    identity_hiding = bool(state.get("identity_hiding", session_row.identity_hiding))
    raw_lang = state.get("detected_language") or state.get("language_hint") or session_row.language_hint
    lang: SupportedLanguage = raw_lang if raw_lang in ("en", "mr", "hi") else "en"

    raw_taluka = str(state.get("broad_location_taluka") or "")
    raw_locality = str(
        state.get("broad_location_locality")
        or state.get("location")
        or state.get("affected_area")
        or ""
    )
    safe_taluka = redact_sensitive_text(identity_hiding, raw_taluka) if raw_taluka else (
        "Protected (Identity Masked)" if identity_hiding else ""
    )
    safe_locality = redact_sensitive_text(identity_hiding, raw_locality) if raw_locality else (
        "Protected (Identity Masked)" if identity_hiding else ""
    )

    questions = [str(q) for q in (state.get("clarification_questions") or state.get("follow_up_questions") or [])]
    missing = [str(m) for m in (state.get("missing_information") or state.get("missing_fields") or [])]
    description = str(state.get("grievance_description") or state.get("description") or "")
    normalised_text = str(state.get("normalised_text") or "")
    if sensitive or identity_hiding:
        normalised_text = mask_pii_text(normalised_text, sensitive=False, identity_hiding=False)
        description = mask_pii_text(description, sensitive=False, identity_hiding=False)

    conf = float(
        state.get("classification_confidence")
        or state.get("confidence")
        or state.get("extraction_confidence")
        or state.get("language_confidence")
        or 0.0
    )

    draft = IntakeDraftFieldsOut(
        category_id=state.get("category_id"),
        category_label=str(state.get("category_label") or ""),
        description=description,
        broad_location_taluka=safe_taluka,
        broad_location_locality=safe_locality,
        urgency=state.get("urgency") if state.get("urgency") in ("low", "medium", "high") else "medium",
        contact_preference="Identity Protected" if identity_hiding else str(state.get("contact_preference") or "portal"),
        missing_fields=missing,
        follow_up_questions=questions,
    )

    policy_summary = IntakePolicySummaryOut(
        decision=state.get("policy_decision"),
        reason_codes=[str(c) for c in (state.get("policy_reason_codes") or [])],
        sensitive=sensitive,
        identity_hiding=identity_hiding,
        auto_close_blocked=bool(state.get("auto_close_blocked", sensitive or identity_hiding)),
        human_review_required=bool(state.get("human_review_required", False)),
        ai_resolution_allowed=bool(state.get("ai_resolution_allowed", False)),
        explanation=str(state.get("policy_reason") or "Policy evaluation completed."),
    )

    classification_summary = IntakeClassificationSummaryOut(
        category_id=state.get("category_id"),
        category_name=state.get("category_name"),
        classification_confidence=float(state.get("classification_confidence") or 0.0),
        classification_uncertain=bool(state.get("classification_uncertain", False)),
        alternative_categories=list(state.get("alternative_categories") or []),
        classification_reason=mask_pii_text(
            str(state.get("classification_reason") or state.get("category_reason") or "")
        ),
    )

    return IntakeDraftResponse(
        request_id=session_row.request_id,
        status=str(state.get("status") or session_row.status),
        language=lang,
        is_code_mixed=bool(state.get("is_code_mixed", False)),
        detected_languages=list(state.get("detected_languages") or [lang]),
        original_text=str(state.get("original_text") or ""),
        normalised_text=normalised_text,
        transcript=state.get("transcript"),
        draft=draft,
        confidence=round(conf, 4),
        requires_confirmation=(session_row.status != "SUBMITTED"),
        clarification_required=bool(state.get("clarification_required", False)),
        clarification_complete=bool(state.get("clarification_complete", False)),
        clarification_turn_count=int(state.get("clarification_turn_count", session_row.clarification_round)),
        clarification_questions=questions,
        policy=policy_summary,
        classification=classification_summary,
        workflow_trace=_sanitize_workflow_trace(
            state.get("workflow_trace"),
            sensitive=sensitive,
            identity_hiding=identity_hiding,
        ),
        langsmith_trace_url=None if (sensitive or identity_hiding) else trace_url,
        simulated_notification=(
            "[SIMULATED | CLARIFICATION_REQUESTED | TO:CITIZEN] Additional details requested before submission."
            if bool(state.get("clarification_required", False))
            else None
        ),
    )


def _sync_session_from_state(
    db: Session,
    session_row: IntakeSession,
    state: dict[str, Any],
    *,
    trace_enabled: bool | None = None,
) -> None:
    session_row.status = str(state.get("status") or session_row.status)
    session_row.clarification_round = int(
        state.get("clarification_turn_count", state.get("clarification_round", session_row.clarification_round))
    )
    session_row.sensitive = bool(state.get("sensitive", session_row.sensitive))
    session_row.identity_hiding = bool(state.get("identity_hiding", session_row.identity_hiding))
    if session_row.sensitive or session_row.identity_hiding:
        session_row.external_tracing_enabled = False
    elif trace_enabled is not None:
        session_row.external_tracing_enabled = trace_enabled
    session_row.updated_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(session_row)


def _serialize_confirm_response(
    db: Session,
    *,
    grievance: Grievance,
    session_row: IntakeSession,
    state: dict[str, Any],
    trace_url: str | None = None,
    sla_model_path: str | None = None,
) -> IntakeConfirmResponse:
    category = db.get(CategoryMaster, grievance.category_id) if grievance.category_id else None
    department = db.get(Department, grievance.department_id) if grievance.department_id else None

    history_rows = db.scalars(
        select(StatusHistory)
        .where(StatusHistory.grievance_id == grievance.grievance_id)
        .order_by(StatusHistory.created_at.asc())
    ).all()
    notif_rows = db.scalars(
        select(Notification)
        .where(Notification.grievance_id == grievance.grievance_id)
        .order_by(Notification.created_at.asc())
    ).all()
    audit_rows = db.scalars(
        select(AuditEvent)
        .where(AuditEvent.entity_id.in_([grievance.grievance_id, session_row.request_id]))
        .order_by(AuditEvent.timestamp.asc())
    ).all()

    should_mask = grievance.identity_hiding
    safe_taluka = redact_sensitive_text(should_mask, grievance.broad_location_taluka)
    safe_locality = redact_sensitive_text(should_mask, grievance.broad_location_locality)
    reason_codes = json.loads(grievance.policy_reason_codes_json)

    cat_label = (
        f"{category.category} — {category.subcategory}"
        if category is not None
        else "Unresolved (Pending Human Review)"
    )
    dept_name = department.department_name if department is not None else "Pending Human Review"

    remaining_hours: float | None = None
    if grievance.due_at is not None:
        due = (
            grievance.due_at.replace(tzinfo=timezone.utc)
            if grievance.due_at.tzinfo is None
            else grievance.due_at
        )
        remaining_hours = round(max((due - datetime.now(timezone.utc)).total_seconds() / 3600.0, 0.0), 1)

    lang_val: SupportedLanguage = grievance.language if grievance.language in ("en", "mr", "hi") else "en"
    urg_val: Any = grievance.urgency if grievance.urgency in ("low", "medium", "high") else "medium"

    return IntakeConfirmResponse(
        grievance_id=grievance.grievance_id,
        public_reference=grievance.public_reference,
        request_id=session_row.request_id,
        language=lang_val,
        original_text=grievance.original_text,
        normalised_text=grievance.normalised_text,
        description=str(state.get("grievance_description") or grievance.normalised_text),
        category_id=grievance.category_id,
        category_label=cat_label,
        subcategory_label=category.subcategory if category is not None else "",
        department_id=grievance.department_id,
        department_name=dept_name,
        assignee_id=grievance.assignee_id,
        broad_location_taluka=safe_taluka,
        broad_location_locality=safe_locality,
        urgency=urg_val,
        status=grievance.status,
        created_at=grievance.created_at,
        due_at=grievance.due_at,
        sensitive=grievance.sensitive,
        identity_hiding=grievance.identity_hiding,
        complainant_display=(
            "Identity Masked (Policy Protected)" if grievance.identity_hiding else grievance.citizen_session_id
        ),
        root_incident_id=grievance.root_incident_id,
        ai_summary=grievance.ai_summary or "",
        confidence=grievance.confidence,
        policy={
            "decision": grievance.policy_decision,
            "reason_codes": reason_codes,
            "sensitive": grievance.sensitive,
            "identity_hiding": grievance.identity_hiding,
            "auto_close_blocked": grievance.sensitive or grievance.identity_hiding,
            "human_review_required": grievance.status == "HUMAN_REVIEW",
            "explanation": str(state.get("policy_reason") or f"Policy evaluated ({', '.join(reason_codes)})."),
        },
        explainability={
            "category_reason": str(
                state.get("classification_reason")
                or (f"Validated against official Category Master ({grievance.category_id})." if grievance.category_id else "Category left unresolved for human review.")
            ),
            "department_reason": (
                f"Mapped deterministically via Category Master to {dept_name}."
                if department is not None
                else "Department assignment deferred to human reviewer."
            ),
            "sensitivity_reason": (
                "Sensitive / identity-hiding safeguards active; AI auto-close blocked."
                if (grievance.sensitive or grievance.identity_hiding)
                else "No sensitivity flags triggered."
            ),
            "duplicate_reason": (
                f"Grouped under recurring incident {grievance.root_incident_id} via multi-signal similarity; individual tracking ID preserved."
                if grievance.root_incident_id
                else "No duplicate cluster linked via semantic, geographical, and temporal checks."
            ),
            "priority_sla_reason": (
                f"Urgency={grievance.urgency}; Category Master SLA={category.sla_days} days."
                if category is not None
                else f"Urgency={grievance.urgency}; SLA pending human category resolution."
            ),
            "confidence": grievance.confidence,
            "supporting_evidence": list(state.get("supporting_evidence") or ["Explicit citizen confirmation recorded"]),
        },
        precedents=build_precedents_payload_for_grievance(
            db,
            grievance_id=grievance.grievance_id,
            actor_type="CITIZEN",
        ),
        duplicate_candidates=(
            build_duplicate_candidates_payload_for_grievance(
                db,
                grievance=grievance,
                actor_type="CITIZEN",
            )
            or list(state.get("duplicate_candidates") or [])
        ),
        sla_prediction=(
            build_sla_prediction_payload_for_grievance(
                db,
                grievance=grievance,
                model_path=sla_model_path,
            )
            or dict(state.get("sla_prediction") or {})
        ),
        workflow_trace=_sanitize_workflow_trace(
            state.get("workflow_trace"),
            sensitive=grievance.sensitive,
            identity_hiding=grievance.identity_hiding,
        ),
        langsmith_trace_url=None if (grievance.sensitive or grievance.identity_hiding) else trace_url,
        status_history=[
            {
                "status": r.to_status,
                "timestamp": r.created_at.isoformat(),
                "actor_type": r.actor_type,
                "note": r.note,
            }
            for r in history_rows
        ],
        notifications=[
            serialize_notification(n, public_reference=grievance.public_reference).model_dump(mode="json")
            for n in notif_rows
        ],
        audit_events=[
            {
                "event_id": a.event_id,
                "actor_type": a.actor_type,
                "actor_id": "Identity Masked" if (grievance.identity_hiding and a.actor_type == "CITIZEN") else a.actor_id,
                "agent_name": a.agent_name,
                "model_version": a.model_version,
                "action": a.action,
                "entity_type": a.entity_type,
                "entity_id": a.entity_id,
                "confidence": a.confidence,
                "reasoning_summary": a.reasoning_summary,
                "policy_rule": a.policy_rule,
                "timestamp": a.timestamp.isoformat(),
                "result": a.result,
            }
            for a in audit_rows
        ],
    )


def _run_intake_workflow(
    *,
    raw_text: str,
    language_hint: SupportedLanguage,
    intake_mode: str,
    transcript: str | None,
    actor: ActorContext,
    db: Session,
    graph: Any,
    llm_client: GeminiStructuredClient | None,
    app_settings: Settings,
    trace_manager: LangSmithTraceManager | None = None,
) -> IntakeDraftResponse:
    cleaned_text = raw_text.strip()
    if len(cleaned_text) < 3:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Complaint text must contain at least 3 non-whitespace characters.",
        )

    session_mode: Any = "voice" if intake_mode == "voice" else "text"
    # Scope 1 (short DB write + read): create IntakeSession and preload categories, then release DB connection
    session_row = create_intake_session(
        db,
        actor=actor,
        intake_mode=session_mode,
        language_hint=language_hint,
        external_tracing_enabled=False,
    )
    request_id = session_row.request_id
    citizen_session_id = session_row.citizen_session_id
    owner_actor_id = session_row.owner_actor_id
    official_categories = fetch_official_categories(db)
    db.close()

    initial_state = build_initial_intake_state(
        request_id=request_id,
        citizen_session_id=citizen_session_id,
        owner_actor_id=owner_actor_id,
        intake_mode=session_mode,
        language_hint=language_hint,
        original_text=cleaned_text,
        transcript=transcript,
        external_tracing_enabled=False,
    )

    # Scope 2 (external LLM / LangSmith network calls): DB session stays closed until policy persistence
    active_tracer = trace_manager or LangSmithTraceManager(app_settings=app_settings)
    with active_tracer.trace_workflow(
        request_id=request_id,
        workflow_name="intake_voice_workflow" if session_mode == "voice" else "intake_start_workflow",
        agent_name="intake_orchestrator",
        language=language_hint,
        text_for_screening=cleaned_text,
        initial_state_snapshot=initial_state,
    ) as trace_handle:
        graph.invoke(
            initial_state,
            {
                "configurable": {
                    "thread_id": request_id,
                    "db": db,
                    "official_categories": official_categories,
                    "actor": actor,
                    "llm_client": llm_client,
                    "app_settings": app_settings,
                    "commit_audit": True,
                }
            },
        )
        # Release any connection checked out by policy_validation_node before LangSmith update_run HTTP call
        db.close()

        snapshot = graph.get_state({"configurable": {"thread_id": request_id}})
        state_values = dict(snapshot.values) if isinstance(snapshot.values, dict) else {}
        trace_url = active_tracer.finalize_handle_from_state(
            trace_handle,
            state=state_values,
            agent_name="intake_orchestrator",
        )

    # Scope 3 (short DB write + response serialization): persist audit & sync session cleanly
    try:
        write_audit_event(
            db,
            actor_type=actor.actor_type,
            actor_id=actor.actor_id,
            agent_name="intake_orchestrator",
            model_version="langgraph-intake-v1",
            action="INTAKE_VOICE_WORKFLOW_STARTED" if session_mode == "voice" else "INTAKE_WORKFLOW_STARTED",
            entity_type="intake_session",
            entity_id=request_id,
            confidence=float(state_values.get("classification_confidence") or 0.0),
            reasoning_summary=(
                f"Started orchestrated {session_mode} intake workflow and paused at citizen confirmation gate."
            ),
            policy_rule=",".join(state_values.get("policy_reason_codes") or ["INTAKE_STARTED"]),
            input_ref=request_id,
            output_ref=str(state_values.get("status") or "INITIALIZED"),
            result="PENDING_REVIEW",
        )
        fresh_session = verify_intake_session_ownership(db, request_id=request_id, actor=actor)
        _sync_session_from_state(
            db,
            fresh_session,
            state_values,
            trace_enabled=bool(trace_url is not None),
        )
        return _serialize_draft_response(
            session_row=fresh_session,
            state=state_values,
            trace_url=trace_url,
        )
    finally:
        db.close()


@router.post("/text", response_model=IntakeDraftResponse)
def start_text_intake(
    payload: IntakeTextRequest,
    actor: ActorContext = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
    graph: Any = Depends(get_intake_graph),
    llm_client: GeminiStructuredClient | None = Depends(get_intake_llm_client),
    app_settings: Settings = Depends(get_intake_settings),
    trace_manager: LangSmithTraceManager = Depends(get_langsmith_trace_manager),
) -> IntakeDraftResponse:
    """Create a secure citizen intake session and run the 5-agent workflow up to confirmation pause."""
    return _run_intake_workflow(
        raw_text=payload.text,
        language_hint=payload.language_hint,
        intake_mode="text",
        transcript=None,
        actor=actor,
        db=db,
        graph=graph,
        llm_client=llm_client,
        app_settings=app_settings,
        trace_manager=trace_manager,
    )


def _execute_voice_intake_sync(
    *,
    raw_bytes: bytes,
    base_mime: str,
    cleaned_override: str,
    language_hint: SupportedLanguage,
    sensitive_hint: bool,
    allow_external_transcription: bool,
    actor: ActorContext,
    db: Session,
    graph: Any,
    llm_client: GeminiStructuredClient | None,
    app_settings: Settings,
    trace_manager: LangSmithTraceManager,
) -> IntakeDraftResponse:
    """Run blocking speech-to-text and LangGraph intake workflow safely on a worker thread."""
    resolved_transcript = cleaned_override
    effective_lang: SupportedLanguage = language_hint
    try:
        if not resolved_transcript:
            if sensitive_hint or not allow_external_transcription:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail=(
                        "External speech transcription is disabled for sensitive or restricted audio. "
                        "Please provide or edit the transcript text manually."
                    ),
                )
            active_client = llm_client or GeminiStructuredClient(app_settings=app_settings)
            try:
                stt_result = active_client.transcribe_audio(
                    audio_bytes=raw_bytes,
                    mime_type=base_mime,
                    language_hint=language_hint,
                    allow_external=True,
                )
                resolved_transcript = stt_result.transcript.strip()
                if stt_result.detected_language in ("en", "mr", "hi"):
                    effective_lang = stt_result.detected_language  # type: ignore[assignment]
            except (GeminiUnavailableError, GeminiInvocationError, GeminiMalformedResponseError, ValueError) as exc:
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail=(
                        "Automated speech transcription is unavailable right now. "
                        "Please enter or edit your complaint transcript manually."
                    ),
                ) from exc
    finally:
        raw_bytes = b""

    return _run_intake_workflow(
        raw_text=resolved_transcript,
        language_hint=effective_lang,
        intake_mode="voice",
        transcript=resolved_transcript,
        actor=actor,
        db=db,
        graph=graph,
        llm_client=llm_client,
        app_settings=app_settings,
        trace_manager=trace_manager,
    )


@router.post("/voice", response_model=IntakeDraftResponse)
async def start_voice_intake(
    audio_file: UploadFile | None = File(default=None),
    language_hint: SupportedLanguage = Form(default="en"),
    transcript_override: str = Form(default=""),
    sensitive_hint: bool = Form(default=False),
    allow_external_transcription: bool = Form(default=True),
    actor: ActorContext = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
    graph: Any = Depends(get_intake_graph),
    llm_client: GeminiStructuredClient | None = Depends(get_intake_llm_client),
    app_settings: Settings = Depends(get_intake_settings),
    trace_manager: LangSmithTraceManager = Depends(get_langsmith_trace_manager),
) -> IntakeDraftResponse:
    """Validate audio upload, transcribe speech-to-text safely, and start citizen intake workflow."""
    cleaned_override = transcript_override.strip()
    raw_bytes = b""
    base_mime = ""

    if audio_file is not None:
        raw_mime = audio_file.content_type or ""
        base_mime = raw_mime.split(";")[0].strip().lower()
        if base_mime not in ALLOWED_AUDIO_MIME_TYPES:
            raise HTTPException(
                status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
                detail=f"Unsupported audio media type: {base_mime or 'unknown'}.",
            )
        max_bytes = int(app_settings.voice_max_audio_bytes)
        raw_bytes = await audio_file.read(max_bytes + 1)
        if len(raw_bytes) > max_bytes:
            del raw_bytes
            raise HTTPException(
                status_code=status.HTTP_413_CONTENT_TOO_LARGE,
                detail=f"Audio upload exceeds maximum allowed size ({max_bytes // (1024 * 1024)} MB).",
            )
        if len(raw_bytes) == 0 and not cleaned_override:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded audio file is empty and no transcript override was provided.",
            )
    elif not cleaned_override:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Provide either a valid audio file or an editable transcript.",
        )

    try:
        return await run_in_threadpool(
            _execute_voice_intake_sync,
            raw_bytes=raw_bytes,
            base_mime=base_mime,
            cleaned_override=cleaned_override,
            language_hint=language_hint,
            sensitive_hint=sensitive_hint,
            allow_external_transcription=allow_external_transcription,
            actor=actor,
            db=db,
            graph=graph,
            llm_client=llm_client,
            app_settings=app_settings,
            trace_manager=trace_manager,
        )
    finally:
        del raw_bytes


@router.post("/sessions", response_model=IntakeDraftResponse, status_code=status.HTTP_201_CREATED)
def create_intake_workflow_session(
    payload: IntakeTextRequest,
    actor: ActorContext = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
    graph: Any = Depends(get_intake_graph),
    llm_client: GeminiStructuredClient | None = Depends(get_intake_llm_client),
    app_settings: Settings = Depends(get_intake_settings),
    trace_manager: LangSmithTraceManager = Depends(get_langsmith_trace_manager),
) -> IntakeDraftResponse:
    """Explicit session initiation endpoint delegating to the intake workflow orchestrator."""
    return _run_intake_workflow(
        raw_text=payload.text,
        language_hint=payload.language_hint,
        intake_mode="text",
        transcript=None,
        actor=actor,
        db=db,
        graph=graph,
        llm_client=llm_client,
        app_settings=app_settings,
        trace_manager=trace_manager,
    )


@router.get("/sessions/{request_id}", response_model=IntakeDraftResponse)
def get_intake_session_state(
    request_id: str,
    actor: ActorContext = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
    graph: Any = Depends(get_intake_graph),
) -> IntakeDraftResponse:
    """Retrieve sanitized intake workflow state strictly for the owning citizen session."""
    session_row = verify_intake_session_ownership(db, request_id=request_id, actor=actor)
    state_values = read_authorized_checkpoint_state(
        db,
        compiled_graph=graph,
        request_id=request_id,
        actor=actor,
    )
    return _serialize_draft_response(session_row=session_row, state=state_values)


@router.post("/{request_id}/clarify", response_model=IntakeDraftResponse)
def submit_intake_clarification(
    request_id: str,
    payload: IntakeClarifyRequest,
    actor: ActorContext = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
    graph: Any = Depends(get_intake_graph),
    llm_client: GeminiStructuredClient | None = Depends(get_intake_llm_client),
    app_settings: Settings = Depends(get_intake_settings),
    trace_manager: LangSmithTraceManager = Depends(get_langsmith_trace_manager),
) -> IntakeDraftResponse:
    """Resume an interrupted intake workflow with a citizen clarification reply."""
    current_snap = graph.get_state({"configurable": {"thread_id": request_id}})
    current_ckpt_vals = getattr(current_snap, "values", None)
    checkpoint_turn = (
        int(current_ckpt_vals.get("clarification_turn_count") or 0)
        if isinstance(current_ckpt_vals, dict)
        else None
    )

    # Scope 1 (short locked DB transaction): verify ownership, reject stale/concurrent turns, and claim fenced lease
    grant = acquire_intake_clarification_lease(
        db,
        request_id=request_id,
        actor=actor,
        expected_turn=payload.expected_clarification_turn,
        checkpoint_turn=checkpoint_turn,
        lease_ttl_seconds=app_settings.intake_lease_ttl_seconds,
    )

    try:
        db_bind = db.get_bind()
        lease_session_factory = sessionmaker(bind=db_bind, autoflush=False, autocommit=False, future=True)
        official_categories = fetch_official_categories(db)
        db.close()

        # Scope 2 (external LLM / LangSmith network calls): DB session stays closed; fenced heartbeat renews lease
        with IntakeLeaseHeartbeat(
            lease_session_factory,
            request_id=request_id,
            lease_token=grant.lease_token,
            lease_ttl_seconds=app_settings.intake_lease_ttl_seconds,
            renew_interval_seconds=app_settings.intake_lease_renew_interval_seconds,
        ) as heartbeat:
            with trace_manager.trace_workflow(
                request_id=request_id,
                workflow_name="intake_clarify_workflow",
                agent_name="clarification_agent",
                language=grant.language_hint,
                text_for_screening=payload.response_text,
                existing_sensitive=grant.sensitive,
                existing_identity_hiding=grant.identity_hiding,
            ) as trace_handle:
                graph.invoke(
                    Command(resume={"action": "clarify", "citizen_response": payload.response_text}),
                    {
                        "configurable": {
                            "thread_id": request_id,
                            "db": db,
                            "official_categories": official_categories,
                            "actor": actor,
                            "llm_client": llm_client,
                            "app_settings": app_settings,
                            "commit_audit": True,
                            "lease_token": grant.lease_token,
                            "lease_expected_statuses": ("CLARIFYING",),
                            "lease_db_bind": db_bind,
                        }
                    },
                )
                db.close()

                if heartbeat.lease_lost_event.is_set():
                    raise IntakeLeaseLostError("Intake clarification lease was superseded during execution.")

                snapshot = graph.get_state({"configurable": {"thread_id": request_id}})
                state_values = dict(snapshot.values) if isinstance(snapshot.values, dict) else {}
                trace_url = trace_manager.finalize_handle_from_state(
                    trace_handle,
                    state=state_values,
                    agent_name="clarification_agent",
                )

        if heartbeat.lease_lost_event.is_set():
            raise IntakeLeaseLostError("Intake clarification lease was superseded during execution.")

        # Scope 3 (short locked DB write): verify exact lease_token ownership and commit synced state
        def _write_clarify_audit(audit_db: Session) -> None:
            write_audit_event(
                audit_db,
                actor_type=actor.actor_type,
                actor_id=actor.actor_id,
                agent_name="clarification_agent",
                model_version="langgraph-intake-v1",
                action="INTAKE_CLARIFICATION_APPLIED",
                entity_type="intake_session",
                entity_id=request_id,
                confidence=float(state_values.get("classification_confidence") or 0.0),
                reasoning_summary="Processed citizen clarification reply and re-evaluated classification and policy.",
                policy_rule=",".join(state_values.get("policy_reason_codes") or ["CLARIFICATION_TURN"]),
                input_ref=request_id,
                output_ref=str(state_values.get("status") or "CLARIFICATION_APPLIED"),
                result="PENDING_REVIEW",
            )

        session_row = commit_fenced_clarification_sync(
            db,
            request_id=request_id,
            actor=actor,
            lease_token=grant.lease_token,
            expected_round=grant.current_round,
            state_values=state_values,
            trace_enabled=bool(trace_url is not None),
            audit_fn=_write_clarify_audit,
        )
        response = _serialize_draft_response(
            session_row=session_row,
            state=state_values,
            trace_url=trace_url,
        )
        db.close()
        return response
    except IntakeLeaseLostError:
        raise
    except Exception:
        restore_intake_session_status_if_locked(
            db,
            request_id=request_id,
            lease_token=grant.lease_token,
            expected_inflight_status="CLARIFYING",
            restore_status=grant.prior_status,
        )
        raise


@router.post("/{request_id}/confirm", response_model=IntakeConfirmResponse)
def confirm_intake_submission(
    request_id: str,
    payload: IntakeConfirmRequest,
    idempotency_key: str | None = Header(default=None, alias="Idempotency-Key"),
    actor: ActorContext = Depends(require_roles("CITIZEN")),
    db: Session = Depends(get_db),
    graph: Any = Depends(get_intake_graph),
    llm_client: GeminiStructuredClient | None = Depends(get_intake_llm_client),
    app_settings: Settings = Depends(get_intake_settings),
    trace_manager: LangSmithTraceManager = Depends(get_langsmith_trace_manager),
) -> IntakeConfirmResponse:
    """Explicitly confirm the citizen-reviewed draft and persist the Grievance via Layer 2."""
    if not payload.confirmed:
        # Still validate session ownership/existence before returning 400
        verify_intake_session_ownership(db, request_id=request_id, actor=actor)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit citizen confirmation (confirmed=true) is required before grievance submission.",
        )

    # Scope 1 (short locked DB transaction): atomically acquire fenced confirmation lease or detect replay
    lease = acquire_intake_confirmation_lease(
        db,
        request_id=request_id,
        actor=actor,
        idempotency_key=idempotency_key,
        lease_ttl_seconds=app_settings.intake_lease_ttl_seconds,
    )

    if lease.lease_status == "ALREADY_CONFIRMED" and lease.existing_grievance_id is not None:
        try:
            existing = db.get(Grievance, lease.existing_grievance_id)
            session_row = verify_intake_session_ownership(db, request_id=request_id, actor=actor)
            if existing is None:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Confirmed grievance record could not be located.",
                )
            state_values = read_authorized_checkpoint_state(
                db,
                compiled_graph=graph,
                request_id=request_id,
                actor=actor,
            )
            return _serialize_confirm_response(
                db,
                grievance=existing,
                session_row=session_row,
                state=state_values,
                sla_model_path=app_settings.sla_model_path,
            )
        finally:
            db.close()

    assert lease.lease_token is not None
    db_bind = db.get_bind()
    lease_session_factory = sessionmaker(bind=db_bind, autoflush=False, autocommit=False, future=True)

    draft_dict = payload.draft.model_dump() if payload.draft is not None else {}
    screening_text = " ".join(
        str(v)
        for v in (
            draft_dict.get("description") or "",
            draft_dict.get("broad_location_locality") or "",
            draft_dict.get("broad_location_taluka") or "",
        )
        if v
    )

    try:
        with IntakeLeaseHeartbeat(
            lease_session_factory,
            request_id=request_id,
            lease_token=lease.lease_token,
            lease_ttl_seconds=app_settings.intake_lease_ttl_seconds,
            renew_interval_seconds=app_settings.intake_lease_renew_interval_seconds,
        ) as heartbeat:
            with trace_manager.trace_workflow(
                request_id=request_id,
                workflow_name="intake_confirm_workflow",
                agent_name="grievance_coordination_agent",
                language=payload.language or lease.language_hint,
                text_for_screening=screening_text,
                existing_sensitive=lease.sensitive,
                existing_identity_hiding=lease.identity_hiding,
            ) as trace_handle:
                graph.invoke(
                    Command(
                        resume={
                            "action": "confirm",
                            "confirmed": True,
                            "language": payload.language,
                            "draft": draft_dict,
                        }
                    ),
                    {
                        "configurable": {
                            "thread_id": request_id,
                            "db": db,
                            "actor": actor,
                            "llm_client": llm_client,
                            "app_settings": app_settings,
                            "chroma_persist_directory": app_settings.chroma_persist_directory,
                            "sla_model_path": app_settings.sla_model_path,
                            "lease_token": lease.lease_token,
                            "lease_expected_statuses": ("CONFIRMING", "SUBMITTED"),
                            "lease_db_bind": db_bind,
                        }
                    },
                )

                if heartbeat.lease_lost_event.is_set():
                    raise IntakeLeaseLostError("Intake confirmation lease was superseded during execution.")

                session_row = verify_intake_session_ownership(db, request_id=request_id, actor=actor)
                if not session_row.grievance_id:
                    raise HTTPException(
                        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                        detail="Confirmed grievance persistence did not complete cleanly.",
                    )
                grievance = db.get(Grievance, session_row.grievance_id)
                if grievance is None:
                    raise HTTPException(
                        status_code=status.HTTP_404_NOT_FOUND,
                        detail="Confirmed grievance record could not be located.",
                    )

                state_values = read_authorized_checkpoint_state(
                    db,
                    compiled_graph=graph,
                    request_id=request_id,
                    actor=actor,
                )
                if (
                    int(state_values.get("clarification_turn_count") or session_row.clarification_round or 0) > 0
                    or bool(state_values.get("clarification_history"))
                ) and not has_recent_notification(
                    db,
                    grievance_id=grievance.grievance_id,
                    event_type="CLARIFICATION_REQUESTED",
                    recipient_role="CITIZEN",
                ):
                    send_mock_notification(
                        db,
                        grievance=grievance,
                        event_type="CLARIFICATION_REQUESTED",
                        recipient_role="CITIZEN",
                        channel="SIMULATED_PORTAL_SINK",
                        message=(
                            f"Intake clarification completed prior to submission on {grievance.public_reference}."
                        ),
                    )
                    db.commit()

                trace_url = trace_manager.finalize_handle_from_state(
                    trace_handle,
                    state=state_values,
                    agent_name="grievance_coordination_agent",
                )
                response = _serialize_confirm_response(
                    db,
                    grievance=grievance,
                    session_row=session_row,
                    state=state_values,
                    trace_url=trace_url,
                    sla_model_path=app_settings.sla_model_path,
                )
                release_completed_confirmation_lease(
                    db,
                    request_id=request_id,
                    lease_token=lease.lease_token,
                )
                return response
    except IntakeLeaseLostError:
        raise
    except IntegrityError as exc:
        db.rollback()
        db.close()
        # Recover safely only when the conflicting transaction actually persisted this session's Grievance
        try:
            recovered_session = verify_intake_session_ownership(db, request_id=request_id, actor=actor)
            if recovered_session.grievance_id is not None:
                recovered_grievance = db.get(Grievance, recovered_session.grievance_id)
                if recovered_grievance is not None:
                    state_values = read_authorized_checkpoint_state(
                        db,
                        compiled_graph=graph,
                        request_id=request_id,
                        actor=actor,
                    )
                    return _serialize_confirm_response(
                        db,
                        grievance=recovered_grievance,
                        session_row=recovered_session,
                        state=state_values,
                        sla_model_path=app_settings.sla_model_path,
                    )
        except Exception:
            pass
        finally:
            db.close()
        restore_intake_session_status_if_locked(
            db,
            request_id=request_id,
            lease_token=lease.lease_token,
            expected_inflight_status="CONFIRMING",
            restore_status=lease.prior_status,
        )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Concurrent confirmation conflict occurred; no duplicate grievance was created.",
        ) from exc
    except Exception:
        restore_intake_session_status_if_locked(
            db,
            request_id=request_id,
            lease_token=lease.lease_token,
            expected_inflight_status="CONFIRMING",
            restore_status=lease.prior_status,
        )
        raise
