from contextlib import asynccontextmanager
import logging

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker

from app.api.intake_routes import router as intake_router
from app.api.routes import router as api_router
from app.core.config import Settings, settings
from app.core.middleware import install_reliability_middleware
from app.db.checkpointer import CheckpointManager
from app.db.session import SessionLocal, engine as default_runtime_engine
from app.services.langsmith_service import LangSmithTraceManager
from app.services.rag_service import initialize_rag_store
from app.services.sla_service import SlaSweepScheduler, initialize_sla_model

logger = logging.getLogger(__name__)


def create_application(
    app_settings: Settings = settings,
    *,
    db_engine: Engine | None = None,
) -> FastAPI:
    """Build and configure the FastAPI application with fail-fast checks and reliability middleware."""
    owns_engine = db_engine is not None or app_settings is settings
    if db_engine is not None:
        runtime_engine: Engine | None = db_engine
        scheduler_session_factory = sessionmaker(
            bind=db_engine,
            autoflush=False,
            autocommit=False,
            future=True,
        )
    elif app_settings is settings:
        runtime_engine = SessionLocal.kw.get("bind") or default_runtime_engine
        scheduler_session_factory = SessionLocal
    else:
        # Custom-settings app instances (e.g. isolated test apps) must not dispose the shared global engine.
        runtime_engine = None
        scheduler_session_factory = SessionLocal

    @asynccontextmanager
    async def lifespan(application: FastAPI):
        """Validate production invariants, manage checkpoint pool, LangSmith, SLA, RAG, and scheduler cleanly."""
        manager: CheckpointManager | None = None
        scheduler: SlaSweepScheduler | None = None
        application.state.settings = app_settings
        application.state.db_engine = runtime_engine
        try:
            app_settings.validate_production_configuration()
            manager = CheckpointManager(
                app_settings=app_settings,
                allow_in_memory_fallback=not app_settings.is_production(),
            )
            if app_settings.is_production():
                manager.startup()
            sla_model_status = initialize_sla_model(app_settings.sla_model_path)
            rag_status = initialize_rag_store(app_settings)
            scheduler = SlaSweepScheduler(
                session_factory=scheduler_session_factory,
                app_settings=app_settings,
            )
            await scheduler.start()
            application.state.checkpoint_manager = manager
            application.state.langsmith_manager = LangSmithTraceManager(app_settings=app_settings)
            application.state.sla_model_status = sla_model_status
            application.state.rag_status = rag_status
            application.state.sla_scheduler = scheduler
            yield
        finally:
            if scheduler is not None:
                try:
                    await scheduler.stop()
                except Exception as exc:
                    logger.warning(
                        "SLA scheduler shutdown failed (%s); continuing lifespan cleanup.",
                        type(exc).__name__,
                    )
            if manager is not None:
                try:
                    manager.shutdown()
                except Exception as exc:
                    logger.warning(
                        "CheckpointManager shutdown failed (%s); continuing lifespan cleanup.",
                        type(exc).__name__,
                    )
            if owns_engine and runtime_engine is not None:
                try:
                    runtime_engine.dispose()
                except Exception as exc:
                    logger.warning(
                        "SQLAlchemy engine disposal failed (%s).",
                        type(exc).__name__,
                    )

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
