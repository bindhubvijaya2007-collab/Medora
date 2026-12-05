"""Request dependencies: repository, authentication, language and context."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any, Iterator

from fastapi import Depends, Request
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer

from app.core.authz import is_admin, is_verified_professional
from app.core.errors import Forbidden, Unauthorized
from app.core.i18n import resolve_language
from app.core.ids import utcnow
from app.core.security import TokenError, decode_token
from app.database.repository import Repository
from app.database.session import get_repository

bearer_scheme = HTTPBearer(auto_error=False, description="MEDORA access token (JWT)")


@dataclass(frozen=True)
class AuthContext:
    user: dict[str, Any]
    session_id: str | None
    token_payload: dict[str, Any]


def get_db() -> Repository:
    return get_repository()


def client_context(request: Request) -> dict[str, Any]:
    client = request.client
    return {
        "ip": client.host if client else None,
        "user_agent": request.headers.get("user-agent"),
        "request_id": getattr(request.state, "request_id", None),
        "path": request.url.path,
        "method": request.method,
    }


def optional_auth(
    request: Request,
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    repo: Repository = Depends(get_db),
) -> AuthContext | None:
    if credentials is None:
        return None
    try:
        payload = decode_token(credentials.credentials, expected_type="access")
    except TokenError as exc:
        raise Unauthorized("auth.token_invalid", code="token_invalid") from exc

    user = repo.get("users", payload["sub"])
    if not user or user.get("status") in {"suspended", "deleted", "pending_deletion"}:
        raise Unauthorized("errors.unauthorized", code="account_unavailable")

    session_id = payload.get("sid")
    if session_id:
        session = repo.get("auth_sessions", session_id)
        if not session or session.get("revoked_at") is not None:
            raise Unauthorized("auth.session_revoked", code="session_revoked")
        if session["expires_at"] <= utcnow():
            raise Unauthorized("auth.session_revoked", code="session_expired")

    request.state.user = user
    return AuthContext(user=user, session_id=session_id, token_payload=payload)


def require_auth(auth: AuthContext | None = Depends(optional_auth)) -> AuthContext:
    if auth is None:
        raise Unauthorized()
    return auth


def current_user(auth: AuthContext = Depends(require_auth)) -> dict[str, Any]:
    return auth.user


def require_admin(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    if not is_admin(user):
        raise Forbidden(code="admin_required")
    return user


def require_professional(user: dict[str, Any] = Depends(current_user)) -> dict[str, Any]:
    if not is_verified_professional(user):
        raise Forbidden("auth.professional_pending", code="professional_verification_required")
    return user


def language_for(
    request: Request, auth: AuthContext | None = Depends(optional_auth)
) -> str:
    # An explicit request header wins for this call (the frontend language
    # switcher sends it); the stored preference is the fallback.
    preferred = request.headers.get("accept-language") or (
        auth.user.get("preferred_language") if auth else None
    )
    language = resolve_language(preferred, fallback=request.state.language if hasattr(request.state, "language") else "en")
    request.state.language = language
    return language


def pagination(limit: int = 25, offset: int = 0) -> tuple[int, int]:
    return (max(1, min(limit, 100)), max(0, offset))
