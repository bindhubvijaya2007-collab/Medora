"""Authentication and session endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request, Response, status

from app.api.deps import AuthContext, client_context, get_db, require_auth
from app.schemas.auth import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    RegisterRequest,
    ResendVerificationRequest,
    ResetPasswordRequest,
    VerifyEmailRequest,
)
from app.services import auth_service
from app.database.repository import Repository

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", status_code=status.HTTP_201_CREATED, summary="Register a patient or professional account")
def register(
    payload: RegisterRequest,
    request: Request,
    repo: Repository = Depends(get_db),
) -> dict:
    """
    Create an account. Administrator and verified-professional status can never
    be self-assigned. Professional accounts start unverified and require an
    administrator decision. Privacy, terms and health-data consent are required.
    Email delivery is simulated in the prototype; in non-production environments
    a verification token is returned so the flow can be completed.
    """
    return auth_service.register(repo, payload.model_dump(), context=client_context(request))


@router.post("/login", summary="Sign in with email or username")
def login(
    payload: LoginRequest,
    request: Request,
    repo: Repository = Depends(get_db),
) -> dict:
    """Authenticate and return a short-lived access token plus a rotating refresh token."""
    return auth_service.login(repo, payload.model_dump(), context=client_context(request))


@router.post("/refresh", summary="Rotate a refresh token and issue a new access token")
def refresh(
    payload: RefreshRequest,
    request: Request,
    repo: Repository = Depends(get_db),
) -> dict:
    return auth_service.refresh(repo, payload.refresh_token, context=client_context(request))


@router.post("/logout", summary="Sign out the current session or all sessions")
def logout(
    payload: LogoutRequest,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return auth_service.logout(
        repo,
        user=auth.user,
        session_id=auth.session_id,
        all_sessions=payload.all_sessions,
        context=client_context(request),
    )


@router.get("/me", summary="Return the authenticated user")
def me(auth: AuthContext = Depends(require_auth), repo: Repository = Depends(get_db)) -> dict:
    return auth_service.serialize_user(repo, auth.user)


@router.post("/email/verify", summary="Verify an email address with a single-use token")
def verify_email(
    payload: VerifyEmailRequest,
    request: Request,
    repo: Repository = Depends(get_db),
) -> dict:
    return auth_service.verify_email(repo, payload.code, context=client_context(request))


@router.post("/email/resend", summary="Request a new email-verification token")
def resend_verification(
    payload: ResendVerificationRequest,
    request: Request,
    repo: Repository = Depends(get_db),
) -> dict:
    return auth_service.resend_verification(repo, payload.email, context=client_context(request))


@router.post("/password/forgot", summary="Request password-reset instructions")
def forgot_password(
    payload: ForgotPasswordRequest,
    request: Request,
    repo: Repository = Depends(get_db),
) -> dict:
    """Always returns a generic response so account existence is not disclosed."""
    return auth_service.forgot_password(repo, payload.email, context=client_context(request))


@router.post("/password/reset", summary="Reset a password with a single-use token")
def reset_password(
    payload: ResetPasswordRequest,
    request: Request,
    repo: Repository = Depends(get_db),
) -> dict:
    return auth_service.reset_password(repo, payload.token, payload.password, context=client_context(request))


@router.post("/password/change", summary="Change the password of the signed-in user")
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return auth_service.change_password(
        repo,
        user=auth.user,
        current_password=payload.current_password,
        new_password=payload.new_password,
        keep_session_id=auth.session_id,
        context=client_context(request),
    )


@router.get("/sessions", summary="List the signed-in user's sessions")
def sessions(
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> list[dict]:
    return auth_service.list_sessions(repo, user=auth.user, current_session_id=auth.session_id)


@router.delete("/sessions/{session_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Revoke a session")
def revoke_session(
    session_id: str,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> Response:
    auth_service.revoke_session(repo, user=auth.user, session_id=session_id, context=client_context(request))
    return Response(status_code=status.HTTP_204_NO_CONTENT)
