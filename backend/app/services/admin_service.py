"""Administration, professional verification and governance dashboards."""

from __future__ import annotations

from typing import Any

from app.core.authz import is_admin, is_verified_professional
from app.core.config import settings
from app.core.errors import Conflict, Forbidden, NotFound, ValidationFailure
from app.core.i18n import (
    DEFAULT_LANGUAGE,
    MEDICALLY_VERIFIED_LANGUAGES,
    RESOURCES,
    SUPPORTED_LANGUAGES,
    language_catalogue,
)
from app.core.ids import date_only, iso, new_id, utcnow
from app.database.repository import Repository
from app.services import audit_service, notification_service


def _require_admin(admin: dict[str, Any]) -> None:
    if not is_admin(admin):
        raise Forbidden(code="admin_required")


def translation_coverage() -> list[dict[str, Any]]:
    total = len(RESOURCES)
    rows: list[dict[str, Any]] = []
    for code in SUPPORTED_LANGUAGES:
        translated = sum(1 for entry in RESOURCES.values() if code in entry["translations"])
        verified = (
            total
            if code == DEFAULT_LANGUAGE
            else sum(
                1
                for entry in RESOURCES.values()
                if code in entry["translations"] and not entry["clinical"] and code in MEDICALLY_VERIFIED_LANGUAGES
            )
        )
        meta = next(item for item in language_catalogue() if item["code"] == code)
        rows.append(
            {
                "code": code,
                "label": meta["native"],
                "english": meta["english"],
                "locale": meta["locale"],
                "coverage": round((translated / total) * 100) if total else 0,
                "translatedKeys": translated,
                "totalKeys": total,
                "verifiedKeys": verified,
                "medicallyVerified": meta["medicallyVerified"],
                "clinicalTranslationAvailable": code in MEDICALLY_VERIFIED_LANGUAGES,
            }
        )
    return rows


def overview(repo: Repository, admin: dict[str, Any]) -> dict[str, Any]:
    _require_admin(admin)
    users = repo.list("users", limit=5000)
    professionals = [user for user in users if user["role"] in {"doctor", "pharmacist"}]
    runs = repo.list("ingestion_runs", order_by="started_at", descending=True, limit=20)
    patients = [user for user in users if user["role"] == "patient"]
    return {
        "users": len(users),
        "patients": len(patients),
        "verifiedProfessionals": sum(1 for user in professionals if user.get("professional_verified")),
        "pendingVerifications": sum(1 for user in professionals if not user.get("professional_verified")),
        "translationCoverage": translation_coverage(),
        "lastIngest": iso(runs[0]["started_at"]) if runs else None,
        "uptime": None,
        "openErrors": sum(1 for run in runs if run.get("status") == "failed"),
        "environment": settings.environment,
        "dataMode": "prototype",
        "repository": settings.repository,
        "demoDataEnabled": settings.demo_seed,
        "allowUnverifiedEvidence": settings.allow_unverified_evidence,
        "prototype": True,
    }


def users(repo: Repository, admin: dict[str, Any]) -> list[dict[str, Any]]:
    _require_admin(admin)
    rows = repo.list("users", order_by="created_at", descending=True, limit=1000)
    professional_profiles = {
        row["user_id"]: row for row in repo.list("professional_profiles", limit=2000)
    }
    result = []
    for user in rows:
        profile = professional_profiles.get(user["id"])
        verified = (
            bool(user.get("professional_verified"))
            if user["role"] in {"doctor", "pharmacist"}
            else user["role"] == "admin" or bool(user.get("email_verified"))
        )
        result.append(
            {
                "id": user["id"],
                "name": user["full_name"],
                "email": user["email"],
                "role": user["role"],
                "verified": verified,
                "emailVerified": bool(user.get("email_verified")),
                "professionalStatus": (profile or {}).get("verification_status"),
                "registration": (profile or {}).get("registration_number"),
                "specialty": (profile or {}).get("specialty"),
                "facility": (profile or {}).get("facility"),
                "joined": date_only(user.get("created_at")),
                "lastActive": date_only(user.get("last_login_at")),
                "status": user.get("status") or "active",
                "language": user.get("preferred_language"),
            }
        )
    return result


def verify_professional(
    repo: Repository,
    admin: dict[str, Any],
    user_id: str,
    *,
    approved: bool,
    reason: str | None = None,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    _require_admin(admin)
    if user_id == admin["id"]:
        raise Conflict("auth.role_not_self_assignable", code="self_verification_forbidden")
    target = repo.get("users", user_id)
    if not target:
        raise NotFound()
    if target["role"] not in {"doctor", "pharmacist"}:
        raise ValidationFailure(details=[{"field": "userId", "message": "Only doctor or pharmacist accounts require verification."}])
    profile = repo.find_one("professional_profiles", user_id=user_id)
    if not profile:
        raise NotFound(details={"message": "Professional profile not found."})

    now = utcnow()
    with repo.atomic():
        repo.update(
            "users",
            user_id,
            {"professional_verified": approved, "updated_at": now},
        )
        repo.update(
            "professional_profiles",
            profile["id"],
            {
                "verification_status": "verified" if approved else "rejected",
                "reviewed_by": admin["id"],
                "reviewed_at": now,
                "rejection_reason": None if approved else reason,
                "updated_at": now,
            },
        )
        notification_service.create(
            repo,
            user_id=user_id,
            notification_type="account",
            title="Professional verification approved" if approved else "Professional verification not approved",
            body=(
                "Your professional account is verified. Clinical review features are now available."
                if approved
                else f"Your verification was not approved. {reason or 'Contact support for details.'}"
            ),
            link="/app/professional",
        )
        audit_service.record(
            repo,
            actor=admin,
            action="professional.verification.approved" if approved else "professional.verification.rejected",
            target_type="user",
            target_id=user_id,
            context=context or {},
            details={"reason": reason},
        )
    return {
        "userId": user_id,
        "verified": approved,
        "verificationStatus": "verified" if approved else "rejected",
        "reviewedAt": iso(now),
    }


def update_role(
    repo: Repository,
    admin: dict[str, Any],
    user_id: str,
    role: str,
    *,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    _require_admin(admin)
    if role not in {"patient", "doctor", "pharmacist", "admin"}:
        raise ValidationFailure(details=[{"field": "role", "message": "Unsupported role."}])
    if user_id == admin["id"] and role != "admin":
        raise Conflict("auth.role_not_self_assignable", code="self_role_change_forbidden")
    target = repo.get("users", user_id)
    if not target:
        raise NotFound()

    now = utcnow()
    updates: dict[str, Any] = {"role": role, "updated_at": now}
    if role not in {"doctor", "pharmacist"}:
        updates["professional_verified"] = False

    with repo.atomic():
        repo.update("users", user_id, updates)
        if role in {"doctor", "pharmacist"}:
            profile = repo.find_one("professional_profiles", user_id=user_id)
            if not profile:
                repo.insert(
                    "professional_profiles",
                    {
                        "id": new_id("pro"),
                        "user_id": user_id,
                        "registration_number": None,
                        "specialty": None,
                        "facility": None,
                        "verification_status": "pending",
                        "submitted_at": now,
                        "reviewed_by": admin["id"],
                        "reviewed_at": now,
                        "rejection_reason": None,
                        "evidence_reference": None,
                        "created_at": now,
                        "updated_at": now,
                    },
                )
        audit_service.record(
            repo,
            actor=admin,
            action="user.role.updated",
            target_type="user",
            target_id=user_id,
            context=context or {},
            details={"from": target["role"], "to": role},
        )
    return {"userId": user_id, "role": role, "professionalVerified": updates.get("professional_verified")}


def sources(repo: Repository, admin: dict[str, Any]) -> list[dict[str, Any]]:
    _require_admin(admin)
    datasets = repo.list("datasets", order_by="name", descending=False, limit=200)
    provenance = repo.list("data_source_provenance", order_by="retrieved_at", descending=True, limit=200)
    result = []
    for dataset in datasets:
        related = [row for row in provenance if row.get("dataset_id") == dataset["id"]]
        result.append(
            {
                "id": dataset["id"],
                "name": dataset["name"],
                "type": "Dataset",
                "status": dataset.get("verification_status"),
                "records": dataset.get("row_count") or 0,
                "updated": date_only(dataset.get("last_ingested_at")),
                "note": (dataset.get("meta") or {}).get("note"),
                "licence": dataset.get("licence"),
                "permittedUse": dataset.get("permitted_use"),
                "sources": sorted({row.get("source_name") for row in related if row.get("source_name")}),
                "retrievedAt": iso(max((row["retrieved_at"] for row in related), default=None)),
            }
        )
    return result


def ingestion_runs(repo: Repository, admin: dict[str, Any]) -> list[dict[str, Any]]:
    _require_admin(admin)
    rows = repo.list("ingestion_runs", order_by="started_at", descending=True, limit=100)
    return [
        {
            "id": row["id"],
            "dataset": row.get("dataset_name"),
            "started": iso(row.get("started_at")),
            "status": row.get("status"),
            "records": row.get("records") or 0,
            "rejected": row.get("rejected") or 0,
            "duration": f"{row.get('duration_seconds'):.0f} s" if row.get("duration_seconds") is not None else "—",
            "message": row.get("message"),
        }
        for row in rows
    ]


def audit_logs(repo: Repository, admin: dict[str, Any], *, limit: int = 100) -> list[dict[str, Any]]:
    _require_admin(admin)
    rows = audit_service.list_logs(repo, limit=limit)
    result = []
    for row in rows:
        actor = repo.get("users", row["actor_id"]) if row.get("actor_id") else None
        result.append(
            {
                "id": row["id"],
                "actor": actor["full_name"] if actor else "System",
                "actorRole": row.get("actor_role"),
                "action": row.get("action"),
                "target": f"{row.get('target_type') or ''} {row.get('target_id') or ''}".strip() or None,
                "outcome": row.get("outcome"),
                "timestamp": iso(row.get("created_at")),
                "session": (row.get("user_agent") or "")[:80] or None,
            }
        )
    return result


def errors(repo: Repository, admin: dict[str, Any]) -> list[dict[str, Any]]:
    _require_admin(admin)
    rows = repo.list("ingestion_runs", filters={"status": "failed"}, order_by="started_at", descending=True, limit=50)
    return [
        {
            "id": row["id"],
            "service": "ingestion",
            "message": row.get("message") or "Ingestion run failed.",
            "count": row.get("rejected") or 0,
            "status": "open",
            "lastSeen": iso(row.get("started_at")),
        }
        for row in rows
    ]


def activity(repo: Repository, admin: dict[str, Any], *, limit: int = 20) -> list[dict[str, Any]]:
    _require_admin(admin)
    return [
        {
            "id": row["id"],
            "label": row["action"],
            "detail": f"{row.get('actor') or 'System'} · {row.get('outcome')}",
            "time": row["timestamp"],
        }
        for row in audit_logs(repo, admin, limit=limit)
    ]


def consent_summary(repo: Repository, admin: dict[str, Any]) -> dict[str, Any]:
    _require_admin(admin)
    users = repo.list("users", filters={"role": "patient"}, limit=5000)
    consents = repo.list("consent_records", limit=20000)
    def granted(consent_type: str) -> int:
        return sum(
            1
            for row in consents
            if row.get("consent_type") == consent_type and row.get("status") == "granted"
        )
    return {
        "totalUsers": len(users),
        "healthConsentGranted": granted("health_data_processing"),
        "sharingConsentGranted": granted("professional_sharing"),
        "researchConsentGranted": granted("research_use"),
        "deletionRequestsOpen": repo.count("deletion_requests", {"status": "submitted"}),
        "note": "Aggregated counts only; no patient-level data is exposed in this view.",
    }


def feedback_list(repo: Repository, admin: dict[str, Any], *, limit: int = 100) -> list[dict[str, Any]]:
    _require_admin(admin)
    rows = repo.list("feedback", order_by="created_at", descending=True, limit=limit)
    return [
        {
            "id": row["id"],
            "userId": row["user_id"],
            "targetType": row.get("target_type"),
            "rating": row.get("rating"),
            "comment": row.get("comment"),
            "createdAt": iso(row.get("created_at")),
        }
        for row in rows
    ]


def create_source(
    repo: Repository,
    admin: dict[str, Any],
    payload: dict[str, Any],
    *,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    _require_admin(admin)
    now = utcnow()
    row = repo.insert(
        "data_source_provenance",
        {
            "id": new_id("src"),
            "dataset_id": None,
            "source_name": payload["source_name"],
            "source_url": payload["source_url"],
            "source_identifier": None,
            "retrieved_at": now,
            "licence": payload.get("licence"),
            "permitted_use": payload.get("permitted_use"),
            "terms_url": payload.get("terms_url"),
            "meta": {"recordedBy": admin["id"]},
            "created_at": now,
        },
    )
    audit_service.record(
        repo,
        actor=admin,
        action="datasource.created",
        target_type="data_source_provenance",
        target_id=row["id"],
        context=context or {},
        details={"source": payload["source_name"]},
    )
    return {"id": row["id"], "source": row["source_name"]}


def create_dataset(
    repo: Repository,
    admin: dict[str, Any],
    payload: dict[str, Any],
    *,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    _require_admin(admin)
    now = utcnow()
    row = repo.insert(
        "datasets",
        {
            "id": new_id("ds"),
            "name": payload["name"],
            "data_source_id": None,
            "licence": payload.get("licence"),
            "permitted_use": payload.get("permitted_use"),
            "row_count": 0,
            "verification_status": payload.get("verification_status") or "unverified",
            "last_ingested_at": None,
            "meta": {"createdBy": admin["id"]},
            "created_at": now,
        },
    )
    audit_service.record(
        repo,
        actor=admin,
        action="dataset.created",
        target_type="dataset",
        target_id=row["id"],
        context=context or {},
        details={"name": payload["name"]},
    )
    return {"id": row["id"], "name": row["name"], "verificationStatus": row["verification_status"]}


def professional_verifications_pending(repo: Repository, admin: dict[str, Any]) -> list[dict[str, Any]]:
    _require_admin(admin)
    rows = repo.list("professional_profiles", filters={"verification_status": "pending"}, limit=200)
    result = []
    for row in rows:
        user = repo.get("users", row["user_id"]) or {}
        result.append(
            {
                "userId": row["user_id"],
                "name": user.get("full_name"),
                "email": user.get("email"),
                "role": user.get("role"),
                "registration": row.get("registration_number"),
                "specialty": row.get("specialty"),
                "facility": row.get("facility"),
                "submittedAt": iso(row.get("submitted_at")),
            }
        )
    return result


def ensure_verified_professional_or_admin(user: dict[str, Any]) -> None:
    if not (is_verified_professional(user) or is_admin(user)):
        raise Forbidden("auth.professional_pending", code="professional_verification_required")
