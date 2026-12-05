"""Typed application errors and framework exception handlers.

Clients receive a stable envelope::

    {"code": "...", "message": "...", "details": {...}, "requestId": "...",
     "language": "kn", "translation": {...}}

Internal traces are logged but never returned to the caller.
"""

from __future__ import annotations

import logging
from typing import Any

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException

from app.core.i18n import localize, resolve_language

logger = logging.getLogger("medora.errors")


class MedoraError(Exception):
    """An expected error with a safe, localisable message."""

    def __init__(
        self,
        message_key: str,
        *,
        status_code: int = 400,
        code: str | None = None,
        details: Any = None,
        language: str | None = None,
    ) -> None:
        super().__init__(message_key)
        self.message_key = message_key
        self.status_code = status_code
        self.code = code or message_key.replace(".", "_")
        self.details = details
        self.language = language


class NotFound(MedoraError):
    def __init__(self, detail: str | None = None, *, language: str | None = None) -> None:
        super().__init__("errors.not_found", status_code=404, code="not_found", details=detail, language=language)


class Unauthorized(MedoraError):
    def __init__(self, message_key: str = "errors.unauthorized", *, code: str = "unauthorized") -> None:
        super().__init__(message_key, status_code=401, code=code)


class Forbidden(MedoraError):
    def __init__(self, message_key: str = "errors.forbidden", *, code: str = "forbidden", details: Any = None) -> None:
        super().__init__(message_key, status_code=403, code=code, details=details)


class Conflict(MedoraError):
    def __init__(self, message_key: str, *, code: str, details: Any = None, status_code: int = 409) -> None:
        super().__init__(message_key, status_code=status_code, code=code, details=details)


class ValidationFailure(MedoraError):
    def __init__(self, details: Any = None, *, code: str = "validation_failed") -> None:
        super().__init__("errors.validation", status_code=422, code=code, details=details)


class RateLimited(MedoraError):
    def __init__(self, retry_after_seconds: int) -> None:
        super().__init__(
            "errors.rate_limited",
            status_code=429,
            code="rate_limited",
            details={"retryAfterSeconds": retry_after_seconds},
        )


def _request_language(request: Request) -> str:
    user = getattr(request.state, "user", None)
    preferred = (user or {}).get("preferred_language") if isinstance(user, dict) else None
    return resolve_language(preferred or request.headers.get("accept-language"))


def _payload(request: Request, *, code: str, message_key: str, details: Any = None) -> dict[str, Any]:
    language = _request_language(request)
    message = localize(message_key, language)
    return {
        "code": code,
        "message": message["text"],
        "details": details,
        "requestId": getattr(request.state, "request_id", None),
        "language": language,
        "translation": message,
    }


def register_exception_handlers(app: FastAPI) -> None:
    @app.exception_handler(MedoraError)
    async def _medora_error(request: Request, exc: MedoraError) -> JSONResponse:  # noqa: ANN001
        return JSONResponse(
            status_code=exc.status_code,
            content=_payload(request, code=exc.code, message_key=exc.message_key, details=exc.details),
        )

    @app.exception_handler(RequestValidationError)
    async def _validation_error(request: Request, exc: RequestValidationError) -> JSONResponse:  # noqa: ANN001
        fields = [
            {
                "field": ".".join(str(part) for part in error.get("loc", ()) if part not in ("body", "query", "path")),
                "message": error.get("msg", "Invalid value"),
                "type": error.get("type", "value_error"),
            }
            for error in exc.errors()
        ]
        return JSONResponse(
            status_code=422,
            content=_payload(request, code="validation_failed", message_key="errors.validation", details=fields),
        )

    @app.exception_handler(StarletteHTTPException)
    async def _http_error(request: Request, exc: StarletteHTTPException) -> JSONResponse:  # noqa: ANN001
        mapping = {
            401: "errors.unauthorized",
            403: "errors.forbidden",
            404: "errors.not_found",
            413: "errors.payload_too_large",
            429: "errors.rate_limited",
        }
        message_key = mapping.get(exc.status_code, "errors.internal")
        code = {
            401: "unauthorized",
            403: "forbidden",
            404: "not_found",
            413: "payload_too_large",
            429: "rate_limited",
        }.get(exc.status_code, "http_error")
        return JSONResponse(
            status_code=exc.status_code,
            content=_payload(request, code=code, message_key=message_key, details=None),
            headers=getattr(exc, "headers", None),
        )

    @app.exception_handler(Exception)
    async def _unexpected(request: Request, exc: Exception) -> JSONResponse:  # noqa: ANN001
        logger.exception(
            "unhandled_error",
            extra={"request_id": getattr(request.state, "request_id", None), "path": request.url.path},
        )
        return JSONResponse(
            status_code=500,
            content=_payload(request, code="internal_error", message_key="errors.internal", details=None),
        )
