from __future__ import annotations

from contextlib import contextmanager
from dataclasses import dataclass
from datetime import datetime, timezone
import logging
import os
import re
from typing import Any, Callable, Iterator
from uuid import uuid4

from langsmith import Client, tracing_context
from pydantic import BaseModel

from app.agents.intake_state import (
    IntakeState,
    mask_pii_text,
    sanitize_state_for_trace,
    should_disable_external_tracing,
)
from app.agents.language_agent import (
    detect_protected_complaint_flags,
    mask_text_for_external_llm,
)
from app.core.config import Settings, settings

logger = logging.getLogger(__name__)

# Keys that must never be exported externally in trace spans or metadata
_STRIPPED_KEYS = frozenset(
    {
        "original_text",
        "transcript",
        "citizen_session_id",
        "owner_actor_id",
        "clarification_history",
        "confirmed_draft_overrides",
        "database_url",
        "migration_database_url",
        "checkpoint_encryption_key",
        "raw_audio",
        "chain_of_thought",
        "private_reasoning",
        "thought",
    }
)

_PROTECTED_TEXT_KEYS = frozenset(
    {
        "normalised_text",
        "description",
        "grievance_description",
        "location",
        "affected_area",
        "broad_location_locality",
        "broad_location_taluka",
        "clarification_questions",
        "follow_up_questions",
        "citizen_response",
        "response_text",
        "draft",
        "ai_summary",
        "redacted_preview",
        "text",
    }
)

_ADDRESS_HINT_RE = re.compile(
    r"\b(?:house\s*no\.?|flat\s*no\.?|plot\s*no\.?|apartment|bldg|street\s*address)\s*[:#-]?\s*[A-Za-z0-9/-]+",
    re.IGNORECASE,
)


def _contains_protected_flag(obj: Any) -> bool:
    if isinstance(obj, dict):
        if obj.get("sensitive") is True or obj.get("identity_hiding") is True:
            return True
        return any(_contains_protected_flag(v) for v in obj.values())
    if isinstance(obj, (list, tuple)):
        return any(_contains_protected_flag(item) for item in obj)
    return False


def sanitize_string_for_langsmith(value: str, *, protected: bool = False) -> str:
    """Scrub PII, name intros, and explicit street/house identifiers before trace export."""
    if not value:
        return ""
    if protected:
        return "[REDACTED_PROTECTED_CASE]"
    masked = mask_text_for_external_llm(value)
    masked = _ADDRESS_HINT_RE.sub("[REDACTED_ADDRESS]", masked)
    return masked[:400]


def sanitize_payload_for_langsmith(payload: Any, *, protected: bool = False) -> Any:
    """Recursively redact PII, raw complaint fields, secrets, and protected cases for LangSmith."""
    if payload is None or isinstance(payload, (bool, int, float)):
        return payload

    if isinstance(payload, BaseModel):
        return sanitize_payload_for_langsmith(payload.model_dump(), protected=protected)

    if isinstance(payload, str):
        return sanitize_string_for_langsmith(payload, protected=protected)

    if isinstance(payload, (list, tuple)):
        return [sanitize_payload_for_langsmith(item, protected=protected) for item in payload]

    if isinstance(payload, dict):
        is_protected = protected or _contains_protected_flag(payload)
        sanitized: dict[str, Any] = {}
        for key, val in payload.items():
            key_lower = str(key).lower()
            if key_lower in _STRIPPED_KEYS:
                sanitized[key] = "[REDACTED_INTERNAL]"
                continue
            if is_protected and key_lower in _PROTECTED_TEXT_KEYS:
                sanitized[key] = "[REDACTED_PROTECTED_CASE]"
                continue
            if "secret" in key_lower or "password" in key_lower or "token" in key_lower or "api_key" in key_lower:
                sanitized[key] = "[REDACTED_SECRET]"
                continue
            sanitized[key] = sanitize_payload_for_langsmith(val, protected=is_protected)
        return sanitized

    return sanitize_string_for_langsmith(str(payload), protected=protected)


def build_workflow_trace_metadata(
    *,
    workflow_run_id: str,
    request_id: str | None = None,
    agent_name: str = "intake_orchestrator",
    model_name: str = "langgraph-intake-v1",
    language: str = "en",
    classification_confidence: float | None = None,
    policy_decision: str | None = None,
    execution_status: str = "STARTED",
    sensitive: bool = False,
    identity_hiding: bool = False,
) -> dict[str, Any]:
    """Build strictly non-PII, non-secret metadata attached to LangSmith workflow traces."""
    return {
        "workflow_run_id": workflow_run_id,
        "request_id": request_id,
        "agent_name": agent_name,
        "model_name": model_name,
        "language": language,
        "classification_confidence": classification_confidence,
        "policy_decision": policy_decision,
        "sensitive": sensitive,
        "identity_hiding": identity_hiding,
        "execution_status": execution_status,
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }


def _non_blocking_trace_error_handler(exc: Exception) -> None:
    """Suppress trace export exceptions safely without logging API keys or citizen PII."""
    logger.warning("LangSmith background trace export failed (%s); workflow unaffected.", type(exc).__name__)


def create_sanitized_langsmith_client(app_settings: Settings = settings) -> Client:
    """Instantiate a LangSmith Client enforcing input/output/metadata PII redaction."""
    return Client(
        api_url=app_settings.resolved_langsmith_endpoint(),
        api_key=app_settings.resolved_langsmith_api_key(),
        hide_inputs=sanitize_payload_for_langsmith,
        hide_outputs=sanitize_payload_for_langsmith,
        hide_metadata=sanitize_payload_for_langsmith,
        anonymizer=sanitize_payload_for_langsmith,
        tracing_error_callback=_non_blocking_trace_error_handler,
    )


@dataclass
class WorkflowTraceHandle:
    """Result handle exposing safe trace status and URL (never secrets or raw PII)."""

    run_id: str | None = None
    trace_url: str | None = None
    enabled: bool = False
    suppressed_reason: str | None = None
    metadata: dict[str, Any] | None = None

    def suppress(self, reason: str) -> None:
        """Disable external URL/run exposure when downstream steps detect sensitive/protected cases."""
        self.enabled = False
        self.run_id = None
        self.trace_url = None
        self.suppressed_reason = reason


class LangSmithTraceManager:
    """Manages privacy-safe, non-blocking LangSmith tracing for LangGraph intake execution."""

    def __init__(
        self,
        app_settings: Settings = settings,
        *,
        client_factory: Callable[[Settings], Any] | None = None,
    ) -> None:
        self._settings = app_settings
        self._client_factory = client_factory

    def is_enabled(self) -> bool:
        return self._settings.is_langsmith_tracing_enabled()

    def _build_client(self) -> Any:
        if self._client_factory is not None:
            return self._client_factory(self._settings)
        return create_sanitized_langsmith_client(self._settings)

    def _safe_trace_url(self, run_id: str) -> str:
        project = self._settings.resolved_langsmith_project()
        return f"https://smith.langchain.com/o/default/projects/p/{project}/r/{run_id}"

    @contextmanager
    def trace_workflow(
        self,
        *,
        request_id: str,
        workflow_name: str,
        agent_name: str = "intake_orchestrator",
        language: str = "en",
        text_for_screening: str = "",
        existing_sensitive: bool = False,
        existing_identity_hiding: bool = False,
        initial_state_snapshot: IntakeState | None = None,
    ) -> Iterator[WorkflowTraceHandle]:
        """Run a workflow block under LangSmith tracing when enabled and non-sensitive.

        Completely disables external tracing if LangSmith is unconfigured, disabled, or
        the complaint matches sensitive/identity-hiding safety criteria.
        """
        screened_sensitive, screened_identity = detect_protected_complaint_flags(
            text_for_screening,
            existing_sensitive=existing_sensitive,
            existing_identity_hiding=existing_identity_hiding,
        )
        is_protected = screened_sensitive or screened_identity or (
            initial_state_snapshot is not None and should_disable_external_tracing(initial_state_snapshot)
        )

        if is_protected:
            handle = WorkflowTraceHandle(
                run_id=None,
                trace_url=None,
                enabled=False,
                suppressed_reason="PROTECTED_SENSITIVE_OR_IDENTITY_HIDING",
            )
            with tracing_context(enabled=False):
                yield handle
            return

        if not self.is_enabled():
            handle = WorkflowTraceHandle(
                run_id=None,
                trace_url=None,
                enabled=False,
                suppressed_reason="LANGSMITH_DISABLED_OR_UNCONFIGURED",
            )
            with tracing_context(enabled=False):
                yield handle
            return

        run_id = str(uuid4())
        project = self._settings.resolved_langsmith_project()
        model_label = (
            self._settings.gemini_model if self._settings.gemini_api_key.strip() else "deterministic-fallback"
        )
        metadata = build_workflow_trace_metadata(
            workflow_run_id=run_id,
            request_id=request_id,
            agent_name=agent_name,
            model_name=model_label,
            language=language,
            execution_status="STARTED",
            sensitive=False,
            identity_hiding=False,
        )

        handle = WorkflowTraceHandle(
            run_id=run_id,
            trace_url=self._safe_trace_url(run_id),
            enabled=True,
            metadata=metadata,
        )

        client: Any | None = None
        root_created = False
        safe_inputs = sanitize_payload_for_langsmith(
            sanitize_state_for_trace(initial_state_snapshot) if initial_state_snapshot else {"request_id": request_id}
        )

        try:
            client = self._build_client()
            if hasattr(client, "create_run"):
                client.create_run(
                    id=run_id,
                    name=workflow_name,
                    run_type="chain",
                    project_name=project,
                    inputs=safe_inputs,
                    tags=["mastermind-ai", "layer3-intake", workflow_name],
                    extra={"metadata": metadata},
                )
                root_created = True
        except Exception as exc:
            logger.warning("LangSmith client init/start failed (%s); disabling trace cleanly.", type(exc).__name__)
            handle.suppress(f"LANGSMITH_UNAVAILABLE:{type(exc).__name__}")
            client = None

        if not handle.enabled or client is None:
            with tracing_context(enabled=False):
                yield handle
            return

        # Propagate sanitized tracing context to LangGraph execution without mutating process secrets
        os.environ.setdefault("LANGCHAIN_PROJECT", project)
        try:
            with tracing_context(
                enabled=True,
                project_name=project,
                client=client,
                tags=["mastermind-ai", "layer3-intake", workflow_name],
                metadata=metadata,
            ):
                yield handle
        finally:
            if root_created and client is not None and handle.enabled and hasattr(client, "update_run"):
                try:
                    final_meta = sanitize_payload_for_langsmith(handle.metadata or metadata)
                    client.update_run(
                        run_id,
                        end_time=datetime.now(timezone.utc),
                        outputs={"status": final_meta.get("execution_status", "COMPLETED")},
                        extra={"metadata": final_meta},
                    )
                except Exception as exc:
                    logger.warning(
                        "LangSmith run completion update failed (%s); workflow unaffected.",
                        type(exc).__name__,
                    )
                    handle.suppress(f"LANGSMITH_UPDATE_FAILED:{type(exc).__name__}")

    def finalize_handle_from_state(
        self,
        handle: WorkflowTraceHandle,
        *,
        state: dict[str, Any],
        agent_name: str,
    ) -> str | None:
        """Update sanitized metadata from workflow state or suppress trace URL if protected."""
        sensitive = bool(state.get("sensitive"))
        identity_hiding = bool(state.get("identity_hiding"))
        if sensitive or identity_hiding:
            handle.suppress("PROTECTED_SENSITIVE_OR_IDENTITY_HIDING")
            return None

        if not handle.enabled or not handle.run_id:
            return None

        handle.metadata = build_workflow_trace_metadata(
            workflow_run_id=handle.run_id,
            request_id=state.get("request_id"),
            agent_name=agent_name,
            model_name=(
                self._settings.gemini_model
                if self._settings.gemini_api_key.strip() and not state.get("classification_fallback_used")
                else "deterministic-fallback"
            ),
            language=str(state.get("detected_language") or state.get("language_hint") or "en"),
            classification_confidence=state.get("classification_confidence"),
            policy_decision=state.get("policy_decision"),
            execution_status=str(state.get("status") or "COMPLETED"),
            sensitive=False,
            identity_hiding=False,
        )
        return handle.trace_url
