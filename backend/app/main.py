import logging
import os
from contextlib import asynccontextmanager
from fastapi import FastAPI, Depends, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy.orm import Session
from sqlalchemy import inspect, text

from backend.app.core.config import settings
from backend.app.db.base import Base
from backend.app.db.session import engine, get_db, SessionLocal
from backend.app.db.seed_data import seed_admin_user
import backend.app.models  # noqa: F401  (registers every ORM table on Base.metadata)
from backend.app.api.v1.router import api_router

logger = logging.getLogger("uvicorn.error")

# StaticFiles requires the directory to exist at import time.
os.makedirs(settings.UPLOAD_DIR, exist_ok=True)


def _ensure_ledger_columns() -> None:
    """Adds newer nullable ledger columns if an existing DB was created before they existed."""
    inspector = inspect(engine)
    if "blockchain_blocks" not in inspector.get_table_names():
        return
    existing = {col["name"] for col in inspector.get_columns("blockchain_blocks")}
    missing = [
        ("chain_mac", "VARCHAR(64)"),
        ("payload_json", "TEXT"),
    ]
    with engine.begin() as conn:
        for col_name, col_type in missing:
            if col_name not in existing:
                conn.execute(text(f"ALTER TABLE blockchain_blocks ADD COLUMN {col_name} {col_type}"))


@asynccontextmanager
async def lifespan(app: FastAPI):
    """Lifecycle startup handler: ensures storage exists, creates the schema and bootstraps the admin."""
    os.makedirs(settings.UPLOAD_DIR, exist_ok=True)

    # Fresh development/test databases get the full schema. Existing deployments should
    # upgrade with Alembic (see backend/migrations) instead of relying on create_all.
    Base.metadata.create_all(bind=engine)
    _ensure_ledger_columns()

    db = SessionLocal()
    try:
        seed_admin_user(db)
    finally:
        db.close()

    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description=(
        "Production-grade API for the AI, IoT & Blockchain-Based Real-Time Crop Insurance "
        "Claim Automation Platform. Implements parametric policy evaluation, in-situ IoT telemetry "
        "ingestion, and Hyperledger Fabric audit ledger anchoring."
    ),
    openapi_url=f"{settings.API_V1_PREFIX}/openapi.json",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan
)

# CORS configuration
if settings.CORS_ORIGINS or settings.CORS_ORIGIN_REGEX:
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.CORS_ORIGINS,
        allow_origin_regex=settings.CORS_ORIGIN_REGEX or None,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )


@app.exception_handler(Exception)
async def unhandled_exception_handler(request: Request, exc: Exception):
    """Returns structured JSON on unhandled 500s so CORSMiddleware still attaches CORS headers."""
    logger.exception("Unhandled error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        content={"detail": "Internal server error"},
    )

# Evidence documents and enrollment files written by core/storage.py are served from here.
app.mount("/uploads", StaticFiles(directory=settings.UPLOAD_DIR), name="uploads")

# Include API v1 Router
app.include_router(api_router, prefix=settings.API_V1_PREFIX)


@app.get("/", tags=["Root"])
def root_status():
    """Platform root endpoint providing service metadata."""
    return {
        "project": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
        "status": "operational",
        "docs_url": "/docs"
    }


@app.get(f"{settings.API_V1_PREFIX}/health", tags=["Health Diagnostics"])
def health_check(db: Session = Depends(get_db)):
    """Health diagnostic endpoint verifying database connectivity and environment status."""
    db_status = "connected"
    try:
        db.execute(text("SELECT 1"))
    except Exception as e:
        # Do not leak connection strings or driver internals to unauthenticated callers
        db_status = f"unhealthy: {e.__class__.__name__}"

    return {
        "status": "healthy" if db_status == "connected" else "degraded",
        "database": db_status,
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
        "database_backend": engine.dialect.name,
        "blockchain_channel": settings.FABRIC_CHANNEL_NAME
    }
