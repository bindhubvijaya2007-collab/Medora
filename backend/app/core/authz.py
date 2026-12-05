"""Authorisation rules enforced in the service layer.

Supabase RLS protects direct database access (see
``app/database/migrations/002_rls.sql``). The FastAPI service connects with a
dedicated role and therefore enforces the **same** ownership rules here, with
tests covering each rule.
"""

from __future__ import annotations

from typing import Any

from app.core.errors import Forbidden
from app.database.repository import Repository

PATIENT_ROLES = {"patient"}
PROFESSIONAL_ROLES = {"doctor", "pharmacist"}


def is_admin(user: dict[str, Any]) -> bool:
    return user.get("role") == "admin"


def is_verified_professional(user: dict[str, Any]) -> bool:
    return user.get("role") in PROFESSIONAL_ROLES and bool(user.get("professional_verified"))


def require_roles(user: dict[str, Any], *roles: str) -> None:
    if user.get("role") not in roles:
        raise Forbidden(code="role_required", details={"requiredRoles": list(roles)})


def require_verified_professional(user: dict[str, Any]) -> None:
    if user.get("role") not in PROFESSIONAL_ROLES:
        raise Forbidden(code="professional_role_required")
    if not user.get("professional_verified"):
        raise Forbidden("auth.professional_pending", code="professional_verification_required")


def patient_access_granted(repo: Repository, professional: dict[str, Any], patient_id: str) -> bool:
    """True when a verified professional holds an active patient grant."""
    if not is_verified_professional(professional):
        return False
    grant = repo.find_one(
        "patient_access_grants",
        patient_id=patient_id,
        professional_id=professional["id"],
        status="active",
    )
    return grant is not None


def require_patient_access(repo: Repository, actor: dict[str, Any], patient_id: str) -> None:
    """Allow the patient themselves, an admin, or a granted verified professional."""
    if actor.get("id") == patient_id:
        if actor.get("role") != "patient" and actor.get("role") != "admin":
            # Professionals may also be patients, but their own patient record is theirs.
            return
        return
    if is_admin(actor):
        return
    if patient_access_granted(repo, actor, patient_id):
        return
    raise Forbidden(code="patient_access_denied")


def require_self_or_admin(actor: dict[str, Any], user_id: str) -> None:
    if actor.get("id") == user_id or is_admin(actor):
        return
    raise Forbidden()
