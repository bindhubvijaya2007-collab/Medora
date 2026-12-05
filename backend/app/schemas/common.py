"""Shared schema base classes and small envelopes."""

from __future__ import annotations

from typing import Any

from pydantic import BaseModel, ConfigDict
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """Accept both camelCase and snake_case; serialise as camelCase."""

    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        str_strip_whitespace=True,
        extra="ignore",
    )


class MessageOut(CamelModel):
    message: str
    code: str | None = None
    details: Any = None


class PageMeta(CamelModel):
    total: int
    limit: int
    offset: int
    has_more: bool = False


class LanguageNotice(CamelModel):
    key: str
    text: str
    english: str
    language: str
    source_language: str
    clinical: bool
    verified: bool
    translation_status: str
    notice: str | None = None
