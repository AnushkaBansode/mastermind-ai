from __future__ import annotations

import hashlib
import logging
import threading
from typing import Any, Callable, TypeVar

from google import genai
from google.genai import types
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from app.core.config import Settings, settings

logger = logging.getLogger(__name__)

T = TypeVar("T", bound=BaseModel)


class GeminiTranscriptionSchema(BaseModel):
    """Strict structured response for audio speech-to-text transcription."""

    model_config = ConfigDict(extra="forbid")

    transcript: str = Field(min_length=1, max_length=5000)
    detected_language: str = "en"
    confidence: float = Field(default=0.85, ge=0.0, le=1.0)


class GeminiUnavailableError(RuntimeError):
    """Raised when Gemini credentials are unavailable or external processing is disallowed."""


class GeminiInvocationError(RuntimeError):
    """Raised when the Gemini API call fails due to timeout, network, or provider error."""


class GeminiMalformedResponseError(ValueError):
    """Raised when the Gemini API returns empty, unparseable, or schema-invalid output."""


_GEMINI_CLIENT_LOCK = threading.Lock()
_GEMINI_CLIENT_CACHE: dict[tuple[bytes, int], Any] = {}


def clear_gemini_client_cache() -> None:
    """Clear process-cached Gemini API clients (for isolated testing)."""
    with _GEMINI_CLIENT_LOCK:
        _GEMINI_CLIENT_CACHE.clear()


class GeminiStructuredClient:
    """Controlled wrapper around google-genai for Pydantic-validated structured JSON outputs."""

    def __init__(
        self,
        app_settings: Settings = settings,
        *,
        client_factory: Callable[[str, int], Any] | None = None,
    ) -> None:
        self._settings = app_settings
        self._client_factory = client_factory
        self._instance_lock = threading.Lock()
        self._factory_client_cache: dict[tuple[bytes, int], Any] = {}

    def is_configured(self) -> bool:
        """Return True only when a non-empty Gemini API key is configured."""
        return bool(self._settings.gemini_api_key.strip())

    def _build_client(self) -> Any:
        api_key = self._settings.gemini_api_key.strip()
        if not api_key:
            raise GeminiUnavailableError("GEMINI_API_KEY is not configured.")
        timeout_ms = max(1000, int(self._settings.gemini_timeout_seconds * 1000))
        cache_key = (hashlib.sha256(api_key.encode("utf-8")).digest(), timeout_ms)

        if self._client_factory is not None:
            with self._instance_lock:
                cached = self._factory_client_cache.get(cache_key)
                if cached is not None:
                    return cached
                try:
                    client = self._client_factory(api_key, timeout_ms)
                except GeminiUnavailableError:
                    raise
                except Exception as exc:
                    logger.warning("Gemini custom client initialization failed (%s).", type(exc).__name__)
                    raise GeminiInvocationError(
                        f"Gemini client initialization failed: {type(exc).__name__}"
                    ) from exc
                self._factory_client_cache[cache_key] = client
                return client

        with _GEMINI_CLIENT_LOCK:
            cached = _GEMINI_CLIENT_CACHE.get(cache_key)
            if cached is not None:
                return cached
            try:
                client = genai.Client(
                    api_key=api_key,
                    http_options=types.HttpOptions(timeout=timeout_ms),
                )
            except GeminiUnavailableError:
                raise
            except Exception as exc:
                logger.warning("Gemini client initialization failed (%s).", type(exc).__name__)
                raise GeminiInvocationError(
                    f"Gemini client initialization failed: {type(exc).__name__}"
                ) from exc
            _GEMINI_CLIENT_CACHE[cache_key] = client
            return client

    def generate_structured(
        self,
        *,
        system_instruction: str,
        prompt: str,
        response_schema: type[T],
        allow_external: bool = True,
        temperature: float = 0.0,
    ) -> T:
        """Invoke Gemini to produce a Pydantic-validated JSON object.

        Never logs API keys or raw user text, and refuses external calls if allow_external is False.
        """
        if not allow_external:
            raise GeminiUnavailableError(
                "External Gemini processing is disabled for sensitive or identity-hiding input."
            )

        client = self._build_client()
        config = types.GenerateContentConfig(
            system_instruction=system_instruction,
            temperature=temperature,
            response_mime_type="application/json",
            response_schema=response_schema,
        )

        try:
            response = client.models.generate_content(
                model=self._settings.gemini_model,
                contents=prompt,
                config=config,
            )
        except GeminiUnavailableError:
            raise
        except Exception as exc:
            logger.warning("Gemini API call failed (%s); switching to fallback.", type(exc).__name__)
            raise GeminiInvocationError(f"Gemini request failed: {type(exc).__name__}") from exc

        parsed = getattr(response, "parsed", None)
        if parsed is not None:
            try:
                return response_schema.model_validate(parsed)
            except ValidationError as exc:
                raise GeminiMalformedResponseError("Gemini parsed payload failed schema validation.") from exc

        raw_text = (getattr(response, "text", None) or "").strip()
        if not raw_text:
            raise GeminiMalformedResponseError("Gemini returned an empty response.")

        try:
            return response_schema.model_validate_json(raw_text)
        except ValidationError as exc:
            raise GeminiMalformedResponseError("Gemini JSON response failed schema validation.") from exc

    def transcribe_audio(
        self,
        *,
        audio_bytes: bytes,
        mime_type: str,
        language_hint: str = "en",
        allow_external: bool = True,
    ) -> GeminiTranscriptionSchema:
        """Transcribe multilingual speech (Marathi, Hindi, English) via Gemini audio input.

        Never persists or logs raw audio bytes, and blocks external upload when allow_external=False.
        """
        if not allow_external:
            raise GeminiUnavailableError(
                "External audio transcription is blocked for sensitive or identity-hiding complaints."
            )
        if not audio_bytes:
            raise ValueError("Audio payload cannot be empty.")

        client = self._build_client()
        audio_part = types.Part.from_bytes(data=audio_bytes, mime_type=mime_type)
        instruction = (
            "You are a faithful multilingual speech-to-text transcriber supporting Marathi, Hindi, English, "
            "and code-mixed speech. Transcribe verbatim only what was spoken. Never invent locations, dates, "
            "names, phone numbers, or details not heard in the audio. Return JSON matching GeminiTranscriptionSchema."
        )
        prompt = (
            f"Transcribe the attached citizen grievance audio accurately. "
            f"Preferred script hint (use native script or spoken words as appropriate): {language_hint}."
        )
        config = types.GenerateContentConfig(
            system_instruction=instruction,
            temperature=0.0,
            response_mime_type="application/json",
            response_schema=GeminiTranscriptionSchema,
        )

        try:
            response = client.models.generate_content(
                model=self._settings.gemini_model,
                contents=[audio_part, prompt],
                config=config,
            )
        except GeminiUnavailableError:
            raise
        except Exception as exc:
            logger.warning("Gemini audio STT call failed (%s); fallback required.", type(exc).__name__)
            raise GeminiInvocationError(f"Gemini audio transcription failed: {type(exc).__name__}") from exc

        parsed = getattr(response, "parsed", None)
        if parsed is not None:
            try:
                return GeminiTranscriptionSchema.model_validate(parsed)
            except ValidationError as exc:
                raise GeminiMalformedResponseError("Gemini transcription payload failed validation.") from exc

        raw_text = (getattr(response, "text", None) or "").strip()
        if not raw_text:
            raise GeminiMalformedResponseError("Gemini returned an empty transcription.")

        try:
            return GeminiTranscriptionSchema.model_validate_json(raw_text)
        except ValidationError as exc:
            raise GeminiMalformedResponseError("Gemini transcription JSON failed validation.") from exc
