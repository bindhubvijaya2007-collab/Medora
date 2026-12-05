"""Offline synchronisation schemas."""

from __future__ import annotations

from typing import Any, Literal

from pydantic import Field

from app.schemas.common import CamelModel

RecordType = Literal[
    "report",
    "allergies",
    "medications",
    "allergy_checks",
    "interaction_checks",
    "duplication_checks",
    "reviews",
    "profile",
    "screening",
]


class SyncRecordIn(CamelModel):
    record_type: RecordType
    record_id: str = Field(min_length=1, max_length=64)
    client_version: int = Field(default=1, ge=1)
    checksum: str | None = Field(default=None, max_length=64)
    payload: dict[str, Any] = Field(default_factory=dict)


class SyncPushRequest(CamelModel):
    records: list[SyncRecordIn] = Field(default_factory=list, max_length=200)
    last_sync: str | None = None
