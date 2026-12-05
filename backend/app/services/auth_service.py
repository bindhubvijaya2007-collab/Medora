"""Authentication, session and account-security operations.

Security properties:

* Passwords are hashed with scrypt and never stored or returned in plain text.
* Access tokens are short-lived JWTs; refresh tokens are opaque and stored only
  as SHA-256 hashes, so a database leak does not expose usable tokens.
* Failed logins are rate limited and every attempt is audited.
* Roles ``admin`` and verified-professional status can never be self-assigned.
* Email verification and password reset tokens are single-use and expiring.
"""

from __future__ import annotations

import re
from datetime import timedelta
from typing import Any

from app.core.config import settings
from app.core.errors import Conflict, Forbidden, MedoraError, NotFound, Unauthorized, ValidationFailure
from app.core.ids import iso, new_id, utcnow
from app.core.ratelimit import limiter
from app.core.security import (
    create_access_token,
    create_verification_token,
    hash_password,
    hash_token,
    new_opaque_token,
    password_problems,
    verify_password,
)
from app.database.repository import Repository
from app.services import audit_service

PROFESSIONAL_ROLES = {"doctor", "pharmacist"}
SELF_SERVICE_ROLES = {"patient", "doctor", "pharmacist"}

CONSENT_DEFINITIONS = [
    {
        "type": "health_data_processing",
        "label": "Health data processing for medicine safety features",
        "required": True,
        "default_status": "granted",
    },
    {
        "type": "professional_sharing",
        "label": "Share selected records with verified professionals",
        "required": False,
        "default_status": "withdrawn",
    },
    {
        "type": "research_use",
        "label": "Optional anonymised research use (not used in this prototype)",
        "required": False,
        "default_status": "withdrawn",
    },
]


def normalise_email(value: str) -> str:
    return value.strip().lower()


def _safe_username(email: str) -> str:
    base = re.sub(r"[^a-z0-9._-]", "", email.split("@")[0].lower()) or "user"
    return base[:48]


def _unique_username(repo: Repository, email: str) -> str:
    base = _safe_username(email)
    candidate = base
    counter = 1
    while repo.find_one("users", username=candidate):
        counter += 1
        candidate = f"{base}{counter}"[:64]
    return candidate


def _find_user_by_identifier(repo: Repository, identifier: str) -> dict[str, Any] | None:
    needle = identifier.strip().lower()
    user = repo.find_one("users", email=needle)
    if user:
        return user
    return repo.find_one("users", username=needle)


def _professional_summary(repo: Repository, user: dict[str, Any]) -> dict[str, Any] | None:
    profile = repo.find_one("professional_profiles", user_id=user["id"])
    if not profile:
        return None
    return {
        "id": profile["id"],
        "name": user["full_name"],
        "role": user["role"],
        "specialty": profile.get("specialty"),
        "registration": profile.get("registration_number"),
        "facility": profile.get("facility"),
        "verified": bool(user.get("professional_verified")),
    }


def _subtitle(repo: Repository, user: dict[str, Any]) -> str:
    if user["role"] == "admin":
        return "Platform administrator"
    if user["role"] in PROFESSIONAL_ROLES:
        profile = repo.find_one("professional_profiles", user_id=user["id"])
        parts: list[str] = []
        if profile and profile.get("specialty"):
            parts.append(profile["specialty"])
        parts.append("Verified" if user.get("professional_verified") else "Verification pending")
        return " · ".join(parts)
    return "Patient"


def serialize_user(repo: Repository, user: dict[str, Any]) -> dict[str, Any]:
    if user["role"] in PROFESSIONAL_ROLES:
        verified = bool(user.get("professional_verified"))
    elif user["role"] == "admin":
        verified = True
    else:
        verified = bool(user.get("email_verified"))
    return {
        "id": user["id"],
        "name": user["full_name"],
        "email": user["email"],
        "username": user["username"],
        "role": user["role"],
        "verified": verified,
        "emailVerified": bool(user.get("email_verified")),
        "language": user.get("preferred_language") or "en",
        "subtitle": _subtitle(repo, user),
        "mobile": user.get("mobile"),
        "professional": _professional_summary(repo, user),
    }


def _issue_tokens(
    repo: Repository,
    user: dict[str, Any],
    *,
    context: dict[str, Any],
    session_id: str | None = None,
    refresh_token: str | None = None,
) -> dict[str, Any]:
    sid = session_id or new_id("ses")
    access_token, expires = create_access_token(
        subject=user["id"],
        role=user["role"],
        session_id=sid,
        language=user.get("preferred_language") or "en",
    )
    raw_refresh = refresh_token or new_opaque_token(48)
    now = utcnow()
    refresh_expires = now + timedelta(days=settings.refresh_token_days)
    repo.insert(
        "auth_sessions",
        {
            "id": sid,
            "user_id": user["id"],
            "refresh_token_hash": hash_token(raw_refresh),
            "device": (context.get("user_agent") or "Unknown device")[:200],
            "ip_hash": audit_service.hash_ip(context.get("ip")),
            "created_at": now,
            "expires_at": refresh_expires,
            "last_used_at": now,
            "revoked_at": None,
        },
    )
    return {
        "token": access_token,
        "refreshToken": raw_refresh,
        "tokenType": "bearer",
        "expiresIn": settings.access_token_minutes * 60,
        "expiresAt": iso(expires),
        "sessionId": sid,
    }


def register(repo: Repository, payload: dict[str, Any], *, context: dict[str, Any]) -> dict[str, Any]:
    email = normalise_email(payload["email"])
    role = payload.get("role") or "patient"

    if role not in SELF_SERVICE_ROLES:
        raise Forbidden("auth.role_not_self_assignable", code="role_not_self_assignable")

    if repo.find_one("users", email=email):
        raise Conflict("auth.account_exists", code="account_exists")

    problems = password_problems(payload["password"])
    if problems:
        raise ValidationFailure(details=[{"field": "password", "message": problem} for problem in problems])

    if not (payload.get("accept_privacy") and payload.get("accept_terms") and payload.get("accept_health")):
        raise MedoraError("auth.consent_required", status_code=400, code="consent_required")

    now = utcnow()
    user_id = new_id("usr")
    language = payload.get("language") or "en"
    user = {
        "id": user_id,
        "email": email,
        "username": _unique_username(repo, email),
        "full_name": payload["full_name"].strip(),
        "mobile": payload.get("mobile") or None,
        "password_hash": hash_password(payload["password"]),
        "role": role,
        "email_verified": False,
        "professional_verified": False,
        "preferred_language": language,
        "status": "active",
        "supabase_user_id": None,
        "last_login_at": None,
        "created_at": now,
        "updated_at": now,
        "deleted_at": None,
    }

    with repo.atomic():
        repo.insert("users", user)
        repo.insert(
            "profiles",
            {
                "id": new_id("prf"),
                "user_id": user_id,
                "date_of_birth": None,
                "gender": None,
                "blood_group": None,
                "address": None,
                "emergency_contact": {"name": "", "relation": "", "phone": ""},
                "preferences": {
                    "emailNotifications": True,
                    "smsNotifications": False,
                    "inAppNotifications": True,
                    "medicationReminders": True,
                    "productUpdates": False,
                    "lowDataMode": False,
                },
                "member_since": now.date(),
                "height_cm": None,
                "weight_kg": None,
                "created_at": now,
                "updated_at": now,
            },
        )
        for definition in CONSENT_DEFINITIONS:
            repo.insert(
                "consent_records",
                {
                    "id": new_id("cns"),
                    "user_id": user_id,
                    "consent_type": definition["type"],
                    "label": definition["label"],
                    "status": definition["default_status"],
                    "policy_version": "2026-01",
                    "is_required": definition["required"],
                    "evidence": {"acceptedAt": iso(now), "policyVersion": "2026-01", "source": "registration"},
                    "updated_on": now,
                    "created_at": now,
                },
            )
        if role in PROFESSIONAL_ROLES:
            repo.insert(
                "professional_profiles",
                {
                    "id": new_id("pro"),
                    "user_id": user_id,
                    "registration_number": payload.get("registration_number"),
                    "specialty": payload.get("specialty"),
                    "facility": payload.get("facility"),
                    "verification_status": "pending",
                    "submitted_at": now,
                    "reviewed_by": None,
                    "reviewed_at": None,
                    "rejection_reason": None,
                    "evidence_reference": None,
                    "created_at": now,
                    "updated_at": now,
                },
            )

        audit_service.record(
            repo,
            actor={"id": user_id, "role": role},
            action="auth.registration.created",
            target_type="user",
            target_id=user_id,
            context=context,
            details={"role": role, "language": language},
        )

    verification_token, verification_expires = create_verification_token(
        subject=user_id, purpose="email_verify"
    )
    repo.insert(
        "verification_tokens",
        {
            "id": new_id("vtk"),
            "user_id": user_id,
            "purpose": "email_verify",
            "token_hash": hash_token(verification_token),
            "created_at": now,
            "expires_at": verification_expires,
            "consumed_at": None,
        },
    )

    return {
        "user": serialize_user(repo, user),
        "verificationRequired": True,
        "emailDelivery": "simulated",
        "message": (
            "Account created. Email delivery is simulated in this prototype: "
            + (
                "a development verification token is included so the flow can be completed."
                if settings.expose_verification_token
                else "configure SMTP delivery before relying on email verification."
            )
        ),
        "verification": {
            "required": True,
            "expiresAt": iso(verification_expires),
            "token": verification_token if settings.expose_verification_token else None,
        },
    }


def login(repo: Repository, payload: dict[str, Any], *, context: dict[str, Any]) -> dict[str, Any]:
    identifier = payload["identifier"]
    key = f"login:{identifier.strip().lower()}:{context.get('ip') or 'unknown'}"
    retry_after = limiter.retry_after(
        key,
        limit=settings.auth_max_attempts,
        window_seconds=settings.auth_window_seconds,
        lockout_seconds=settings.auth_lockout_seconds,
    )
    if retry_after is not None:
        from app.core.errors import RateLimited

        raise RateLimited(retry_after)

    user = _find_user_by_identifier(repo, identifier)
    if not user or not verify_password(payload["password"], user["password_hash"]):
        audit_service.record(
            repo,
            actor={"id": user["id"] if user else None, "role": user["role"] if user else None},
            action="auth.login.failed",
            target_type="user",
            target_id=user["id"] if user else None,
            outcome="failure",
            context=context,
            details={"reason": "invalid_credentials"},
        )
        raise Unauthorized("auth.invalid_credentials", code="invalid_credentials")

    if user.get("status") in {"suspended", "deleted"}:
        raise Forbidden("errors.forbidden", code="account_unavailable")
    if not user.get("email_verified"):
        raise Forbidden("auth.email_unverified", code="email_unverified")

    limiter.clear(key)
    now = utcnow()
    tokens = _issue_tokens(repo, user, context=context)
    repo.update(
        "users",
        user["id"],
        {"last_login_at": now, "updated_at": now},
    )
    active_user = repo.get("users", user["id"]) or user
    audit_service.record(
        repo,
        actor=active_user,
        action="auth.login.succeeded",
        target_type="user",
        target_id=user["id"],
        context=context,
    )
    return {
        **tokens,
        "user": serialize_user(repo, active_user),
    }


def refresh(repo: Repository, refresh_token: str, *, context: dict[str, Any]) -> dict[str, Any]:
    token_hash = hash_token(refresh_token)
    session = repo.find_one("auth_sessions", refresh_token_hash=token_hash)
    if not session or session.get("revoked_at"):
        raise Unauthorized("auth.session_revoked", code="session_revoked")
    if session["expires_at"] <= utcnow():
        raise Unauthorized("auth.session_revoked", code="session_expired")

    user = repo.get("users", session["user_id"])
    if not user or user.get("status") in {"suspended", "deleted"}:
        raise Unauthorized("errors.unauthorized", code="account_unavailable")

    # Rotate the refresh token on every use.
    new_refresh = new_opaque_token(48)
    repo.update(
        "auth_sessions",
        session["id"],
        {"refresh_token_hash": hash_token(new_refresh), "last_used_at": utcnow()},
    )
    access_token, expires = create_access_token(
        subject=user["id"],
        role=user["role"],
        session_id=session["id"],
        language=user.get("preferred_language") or "en",
    )
    return {
        "token": access_token,
        "refreshToken": new_refresh,
        "tokenType": "bearer",
        "expiresIn": settings.access_token_minutes * 60,
        "expiresAt": iso(expires),
        "sessionId": session["id"],
        "user": serialize_user(repo, user),
    }


def logout(
    repo: Repository,
    *,
    user: dict[str, Any],
    session_id: str | None,
    all_sessions: bool = False,
    context: dict[str, Any],
) -> dict[str, Any]:
    now = utcnow()
    revoked = 0
    if all_sessions:
        for session in repo.list("auth_sessions", filters={"user_id": user["id"], "revoked_at": None}):
            repo.update("auth_sessions", session["id"], {"revoked_at": now})
            revoked += 1
    elif session_id:
        session = repo.get("auth_sessions", session_id)
        if session and session["user_id"] == user["id"]:
            repo.update("auth_sessions", session_id, {"revoked_at": now})
            revoked = 1
    audit_service.record(
        repo,
        actor=user,
        action="auth.logout",
        target_type="user",
        target_id=user["id"],
        context=context,
        details={"sessionsRevoked": revoked, "allSessions": all_sessions},
    )
    return {"ok": True, "sessionsRevoked": revoked}


def _consume_token(repo: Repository, token: str, purpose: str) -> dict[str, Any]:
    row = repo.find_one("verification_tokens", token_hash=hash_token(token), purpose=purpose)
    if not row or row.get("consumed_at"):
        raise MedoraError("auth.token_invalid", status_code=400, code="token_invalid")
    if row["expires_at"] <= utcnow():
        raise MedoraError("auth.token_invalid", status_code=400, code="token_expired")
    repo.update("verification_tokens", row["id"], {"consumed_at": utcnow()})
    return row


def verify_email(repo: Repository, code: str, *, context: dict[str, Any]) -> dict[str, Any]:
    row = _consume_token(repo, code, "email_verify")
    user = repo.get("users", row["user_id"])
    if not user:
        raise NotFound()
    repo.update("users", user["id"], {"email_verified": True, "updated_at": utcnow()})
    audit_service.record(
        repo,
        actor=user,
        action="auth.email.verified",
        target_type="user",
        target_id=user["id"],
        context=context,
    )
    return {"verified": True, "message": "Email verified."}


def resend_verification(repo: Repository, email: str, *, context: dict[str, Any]) -> dict[str, Any]:
    user = repo.find_one("users", email=normalise_email(email))
    token: str | None = None
    expires_at = None
    if user and not user.get("email_verified"):
        token, expires = create_verification_token(subject=user["id"], purpose="email_verify")
        expires_at = expires
        repo.insert(
            "verification_tokens",
            {
                "id": new_id("vtk"),
                "user_id": user["id"],
                "purpose": "email_verify",
                "token_hash": hash_token(token),
                "created_at": utcnow(),
                "expires_at": expires,
                "consumed_at": None,
            },
        )
    audit_service.record(
        repo,
        actor=user,
        action="auth.email.verification_requested",
        target_type="user",
        target_id=user["id"] if user else None,
        context=context,
    )
    return {
        "sent": True,
        "emailDelivery": "simulated",
        "expiresAt": iso(expires_at),
        "verificationToken": token if settings.expose_verification_token else None,
        "message": (
            "If an unverified account exists for that address, verification instructions were generated. "
            "Email delivery is simulated in this prototype."
        ),
    }


def forgot_password(repo: Repository, email: str, *, context: dict[str, Any]) -> dict[str, Any]:
    user = repo.find_one("users", email=normalise_email(email))
    reset_token: str | None = None
    expires_at = None
    if user and user.get("status") == "active":
        reset_token, expires = create_verification_token(subject=user["id"], purpose="password_reset")
        expires_at = expires
        repo.insert(
            "verification_tokens",
            {
                "id": new_id("vtk"),
                "user_id": user["id"],
                "purpose": "password_reset",
                "token_hash": hash_token(reset_token),
                "created_at": utcnow(),
                "expires_at": expires,
                "consumed_at": None,
            },
        )
    audit_service.record(
        repo,
        actor=user,
        action="auth.password.reset_requested",
        target_type="user",
        target_id=user["id"] if user else None,
        context=context,
    )
    return {
        "sent": True,
        "emailDelivery": "simulated",
        "expiresAt": iso(expires_at),
        "resetToken": reset_token if settings.expose_verification_token else None,
        "message": (
            "If an account exists for that address, password reset instructions have been generated. "
            "This prototype does not send real email."
        ),
    }


def reset_password(repo: Repository, token: str, new_password: str, *, context: dict[str, Any]) -> dict[str, Any]:
    problems = password_problems(new_password)
    if problems:
        raise ValidationFailure(details=[{"field": "password", "message": problem} for problem in problems])
    row = _consume_token(repo, token, "password_reset")
    user = repo.get("users", row["user_id"])
    if not user:
        raise NotFound()
    now = utcnow()
    with repo.atomic():
        repo.update("users", user["id"], {"password_hash": hash_password(new_password), "updated_at": now})
        for session in repo.list("auth_sessions", filters={"user_id": user["id"], "revoked_at": None}):
            repo.update("auth_sessions", session["id"], {"revoked_at": now})
        audit_service.record(
            repo,
            actor=user,
            action="auth.password.reset_completed",
            target_type="user",
            target_id=user["id"],
            context=context,
        )
    return {"ok": True, "message": "Password updated. All sessions were signed out."}


def change_password(
    repo: Repository,
    *,
    user: dict[str, Any],
    current_password: str,
    new_password: str,
    keep_session_id: str | None,
    context: dict[str, Any],
) -> dict[str, Any]:
    if not verify_password(current_password, user["password_hash"]):
        audit_service.record(
            repo,
            actor=user,
            action="auth.password.change_failed",
            target_type="user",
            target_id=user["id"],
            outcome="failure",
            context=context,
        )
        raise ValidationFailure(details=[{"field": "currentPassword", "message": "The current password is incorrect."}])
    problems = password_problems(new_password)
    if problems:
        raise ValidationFailure(details=[{"field": "newPassword", "message": problem} for problem in problems])
    now = utcnow()
    with repo.atomic():
        repo.update("users", user["id"], {"password_hash": hash_password(new_password), "updated_at": now})
        for session in repo.list("auth_sessions", filters={"user_id": user["id"], "revoked_at": None}):
            if session["id"] != keep_session_id:
                repo.update("auth_sessions", session["id"], {"revoked_at": now})
        audit_service.record(
            repo,
            actor=user,
            action="auth.password.changed",
            target_type="user",
            target_id=user["id"],
            context=context,
        )
    return {"ok": True, "message": "Password updated. Other sessions were signed out."}


def list_sessions(repo: Repository, *, user: dict[str, Any], current_session_id: str | None) -> list[dict[str, Any]]:
    sessions = repo.list(
        "auth_sessions",
        filters={"user_id": user["id"]},
        order_by="last_used_at",
        descending=True,
        limit=50,
    )
    return [
        {
            "id": session["id"],
            "device": session.get("device") or "Unknown device",
            "location": "Not recorded",
            "lastActive": iso(session.get("last_used_at") or session.get("created_at")),
            "current": session["id"] == current_session_id,
            "revoked": session.get("revoked_at") is not None,
            "expiresAt": iso(session.get("expires_at")),
        }
        for session in sessions
    ]


def revoke_session(repo: Repository, *, user: dict[str, Any], session_id: str, context: dict[str, Any]) -> dict[str, Any]:
    session = repo.get("auth_sessions", session_id)
    if not session or session["user_id"] != user["id"]:
        raise NotFound()
    repo.update("auth_sessions", session_id, {"revoked_at": utcnow()})
    audit_service.record(
        repo,
        actor=user,
        action="auth.session.revoked",
        target_type="auth_session",
        target_id=session_id,
        context=context,
    )
    return {"id": session_id, "revoked": True}
