"""Shared SQLAlchemy table metadata and column helpers.

Production uses Supabase PostgreSQL. Table definitions here are the single
source of truth that the hand-written Supabase migration
(``app/database/migrations``) mirrors. The in-memory repository used by tests
implements the same table/column contract.
"""

from __future__ import annotations

from sqlalchemy import JSON, Column, DateTime, MetaData, String
from sqlalchemy.dialects.postgresql import JSONB

metadata = MetaData()

#: Portable JSON: JSONB on PostgreSQL, plain JSON elsewhere (tests/tools).
JsonType = JSON().with_variant(JSONB, "postgresql")


def id_column() -> Column:
    return Column("id", String(36), primary_key=True)


def created_column() -> Column:
    return Column("created_at", DateTime(timezone=True), nullable=False)


def updated_column() -> Column:
    return Column("updated_at", DateTime(timezone=True), nullable=False)


def fk_column(name: str, target: str, *, nullable: bool = True, ondelete: str = "SET NULL") -> Column:
    from sqlalchemy import ForeignKey

    return Column(name, String(36), ForeignKey(target, ondelete=ondelete), nullable=nullable)
