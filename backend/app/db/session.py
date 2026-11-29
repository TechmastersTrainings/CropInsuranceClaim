import os
import logging
from sqlalchemy import create_engine, text
from sqlalchemy.engine import Engine
from sqlalchemy.orm import sessionmaker
from backend.app.core.config import settings

logger = logging.getLogger("uvicorn.error")


def _build_engine(db_url: str) -> Engine:
    connect_args = {}
    if db_url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}
        db_file = db_url.replace("sqlite:///", "", 1)
        if db_file and db_file != ":memory:":
            os.makedirs(os.path.dirname(os.path.abspath(db_file)), exist_ok=True)
        return create_engine(db_url, connect_args=connect_args, pool_pre_ping=True)
    # Server databases (Neon in particular) suspend idle computes and drop idle connections:
    # pre-ping detects dead sockets and pool_recycle retires connections before the server does.
    return create_engine(
        db_url,
        pool_pre_ping=True,
        pool_recycle=300,
        pool_size=5,
        max_overflow=5,
    )


def _create_engine_with_fallback() -> Engine:
    """Creates the primary engine; outside production, falls back to SQLite when the server DB is unreachable."""
    primary_url = settings.DATABASE_URL
    try:
        engine = _build_engine(primary_url)
        if primary_url.startswith("sqlite"):
            return engine
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return engine
    except Exception as exc:
        if settings.is_production or not settings.ALLOW_SQLITE_FALLBACK:
            # Never silently write production data into a local file
            raise
        logger.warning(
            "Primary database unreachable (%s). Falling back to %s for development.",
            exc.__class__.__name__,
            settings.SQLITE_FALLBACK_URL,
        )
        return _build_engine(settings.SQLITE_FALLBACK_URL)


engine = _create_engine_with_fallback()

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db():
    """Dependency generator that yields a database session and safely closes it."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
