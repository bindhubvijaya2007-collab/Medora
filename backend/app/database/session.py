"""Repository lifecycle: one process-wide instance, injectable in tests."""

from __future__ import annotations

import logging
import threading

from sqlalchemy import create_engine
from sqlalchemy.engine import Engine

from app.core.config import settings
from app.database.repository import MemoryRepository, PostgresRepository, Repository

logger = logging.getLogger("medora.database")

_lock = threading.Lock()
_repository: Repository | None = None
_engine: Engine | None = None


def build_engine(url: str) -> Engine:
    """Create a SQLAlchemy engine for Supabase PostgreSQL.

    Supabase requires TLS. The connection string supplied in
    ``MEDORA_DATABASE_URL`` must already include ``sslmode=require`` (or
    ``verify-full``) for hosted projects; this helper intentionally does not
    weaken TLS settings.
    """
    return create_engine(
        url,
        pool_pre_ping=True,
        pool_size=settings.database_pool_size,
        max_overflow=settings.database_pool_size,
        pool_recycle=settings.database_pool_recycle_seconds,
        future=True,
    )


def get_repository() -> Repository:
    global _repository, _engine
    if _repository is not None:
        return _repository
    with _lock:
        if _repository is not None:
            return _repository
        if settings.repository == "postgres":
            if not settings.database_url:
                raise RuntimeError(
                    "MEDORA_REPOSITORY_BACKEND=postgres requires MEDORA_DATABASE_URL to be set."
                )
            _engine = build_engine(settings.database_url)
            _repository = PostgresRepository(_engine)
            logger.info("repository_ready", extra={"context": {"backend": "postgres"}})
        else:
            _repository = MemoryRepository()
            logger.warning(
                "repository_ready",
                extra={
                    "context": {
                        "backend": "memory",
                        "note": "In-memory storage is for tests and local prototypes; data is lost on restart.",
                    }
                },
            )
    return _repository


def set_repository(repository: Repository) -> None:
    """Replace the repository (used by tests and the seeding CLI)."""
    global _repository
    with _lock:
        _repository = repository


def reset_repository() -> None:
    global _repository, _engine
    with _lock:
        _repository = None
        if _engine is not None:
            _engine.dispose()
        _engine = None


def dispose_engine() -> None:
    global _engine
    if _engine is not None:
        _engine.dispose()
        _engine = None
