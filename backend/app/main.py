from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.intake_routes import router as intake_router
from app.api.routes import router as api_router
from app.core.config import Settings, settings
from app.core.middleware import install_reliability_middleware
from app.db.checkpointer import CheckpointManager
from app.db.session import SessionLocal
from app.services.langsmith_service import LangSmithTraceManager
from app.services.sla_service import SlaSweepScheduler


def create_application(app_settings: Settings = settings) -> FastAPI:
    """Build and configure the FastAPI application with fail-fast checks and reliability middleware."""

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        """Validate production invariants, manage checkpoint pool, LangSmith, and SLA scheduler cleanly."""
        app_settings.validate_production_configuration()
        manager = CheckpointManager(
            app_settings=app_settings,
            allow_in_memory_fallback=not app_settings.is_production(),
        )
        if app_settings.is_production():
            manager.startup()
        scheduler = SlaSweepScheduler(session_factory=SessionLocal, app_settings=app_settings)
        await scheduler.start()
        application.state.settings = app_settings
        application.state.checkpoint_manager = manager
        application.state.langsmith_manager = LangSmithTraceManager(app_settings=app_settings)
        application.state.sla_scheduler = scheduler
        try:
            yield
        finally:
            await scheduler.stop()
            manager.shutdown()

    application = FastAPI(
        title="MASTERmind AI Backend",
        description="Agentic AI-powered Grievance Redressal Ecosystem — Hardened API & Policy Core",
        version="0.5.1",
        lifespan=lifespan,
    )

    install_reliability_middleware(application, app_settings=app_settings)

    application.add_middleware(
        CORSMiddleware,
        allow_origins=app_settings.cors_origins,
        allow_credentials=True,
        allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
        allow_headers=["Authorization", "Content-Type", "Idempotency-Key", "X-Request-ID"],
    )

    application.include_router(api_router)
    application.include_router(intake_router)
    return application


app = create_application(settings)
