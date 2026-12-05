"""Profile, preferences, consent and account-lifecycle operations."""

from __future__ import annotations

from typing import Any

from app.core.errors import Forbidden, NotFound
from app.core.ids import iso, new_id, utcnow
from app.database.repository import Repository
from app.services import audit_service, record_service


def require_health_consent(repo: Repository, user: dict[str, Any]) -> dict[str, Any]:
    """Block clinical processing once health-data consent is withdrawn."""
    consent = repo.find_one(
        "consent_records", user_id=user["id"], consent_type="health_data_processing"
    )
    if consent and consent.get("status") != "granted":
        raise Forbidden("consent.health_withdrawn", code="consent_withdrawn")
    return consent or {}


def _consents(repo: Repository, user_id: str) -> list[dict[str, Any]]:
    rows = repo.list(
        "consent_records", filters={"user_id": user_id}, order_by="created_at", descending=False, limit=50
    )
    return [
        {
            "id": row["id"],
            "label": row["label"],
            "status": row["status"],
            "updatedOn": record_service._text_date(row.get("updated_on")),
            "required": bool(row.get("is_required")),
            "consentType": row.get("consent_type"),
            "policyVersion": row.get("policy_version"),
        }
        for row in rows
    ]


def get_profile(repo: Repository, user: dict[str, Any]) -> dict[str, Any]:
    patient = record_service.patient_payload(repo, user)
    profile = repo.find_one("profiles", user_id=user["id"]) or {}
    return {
        **patient,
        "preferences": {**record_service.DEFAULT_PREFERENCES, **(profile.get("preferences") or {})},
        "consents": _consents(repo, user["id"]),
    }


def update_profile(
    repo: Repository, user: dict[str, Any], patch: dict[str, Any], *, context: dict[str, Any]
) -> dict[str, Any]:
    now = utcnow()
    user_updates: dict[str, Any] = {}
    profile_updates: dict[str, Any] = {}

    if patch.get("name") is not None:
        user_updates["full_name"] = patch["name"]
    if patch.get("mobile") is not None:
        user_updates["mobile"] = patch["mobile"]
    if patch.get("language") is not None:
        user_updates["preferred_language"] = patch["language"]

    if patch.get("dob") is not None:
        profile_updates["date_of_birth"] = patch["dob"]
    if patch.get("gender") is not None:
        profile_updates["gender"] = patch["gender"]
    if patch.get("blood_group") is not None:
        profile_updates["blood_group"] = patch["blood_group"]
    if patch.get("address") is not None:
        profile_updates["address"] = patch["address"]
    if patch.get("emergency_contact") is not None:
        profile_updates["emergency_contact"] = {
            "name": patch["emergency_contact"].get("name", ""),
            "relation": patch["emergency_contact"].get("relation", ""),
            "phone": patch["emergency_contact"].get("phone", ""),
        }

    if user_updates:
        user_updates["updated_at"] = now
    if profile_updates:
        profile_updates["updated_at"] = now

    with repo.atomic():
        if user_updates:
            repo.update("users", user["id"], user_updates)
        profile = repo.find_one("profiles", user_id=user["id"])
        if profile:
            repo.update("profiles", profile["id"], profile_updates)
        audit_service.record(
            repo,
            actor=user,
            action="profile.updated",
            target_type="user",
            target_id=user["id"],
            context=context,
            details={"fields": sorted(set(user_updates) | set(profile_updates))},
        )

    refreshed = repo.get("users", user["id"]) or user
    return get_profile(repo, refreshed)


def update_consent(
    repo: Repository, user: dict[str, Any], consent_id: str, status: str, *, context: dict[str, Any]
) -> dict[str, Any]:
    consent = repo.get("consent_records", consent_id)
    if not consent or consent["user_id"] != user["id"]:
        raise NotFound()
    now = utcnow()
    repo.update(
        "consent_records",
        consent_id,
        {
            "status": status,
            "updated_on": now,
            "evidence": {
                "changedAt": iso(now),
                "source": "patient_settings",
                "policyVersion": consent.get("policy_version"),
            },
        },
    )

    # Withdrawing sharing consent must immediately revoke professional access.
    if consent.get("consent_type") == "professional_sharing" and status == "withdrawn":
        for grant in repo.list("patient_access_grants", filters={"patient_id": user["id"], "status": "active"}):
            repo.update(
                "patient_access_grants",
                grant["id"],
                {"status": "revoked", "revoked_at": now},
            )
        for share in repo.list("report_shares", filters={"patient_id": user["id"], "revoked_at": None}):
            repo.update("report_shares", share["id"], {"revoked_at": now})

    audit_service.record(
        repo,
        actor=user,
        action="consent.updated",
        target_type="consent_record",
        target_id=consent_id,
        context=context,
        details={"consentType": consent.get("consent_type"), "status": status},
    )
    return {
        "id": consent_id,
        "status": status,
        "updatedOn": record_service._text_date(now),
        "consentType": consent.get("consent_type"),
    }


def update_preferences(
    repo: Repository, user: dict[str, Any], patch: dict[str, Any], *, context: dict[str, Any]
) -> dict[str, Any]:
    profile = repo.find_one("profiles", user_id=user["id"])
    if not profile:
        raise NotFound()
    current = {**record_service.DEFAULT_PREFERENCES, **(profile.get("preferences") or {})}
    merged = {**current, **{key: value for key, value in patch.items() if value is not None}}
    repo.update("profiles", profile["id"], {"preferences": merged, "updated_at": utcnow()})
    audit_service.record(
        repo,
        actor=user,
        action="notifications.preferences.updated",
        target_type="profile",
        target_id=profile["id"],
        context=context,
        details={"changed": sorted(key for key, value in patch.items() if value is not None)},
    )
    return merged


def request_deletion(
    repo: Repository, user: dict[str, Any], reason: str | None, *, context: dict[str, Any]
) -> dict[str, Any]:
    now = utcnow()
    request = repo.insert(
        "deletion_requests",
        {
            "id": new_id("del"),
            "user_id": user["id"],
            "reason": reason,
            "status": "submitted",
            "requested_at": now,
            "processed_at": None,
        },
    )
    audit_service.record(
        repo,
        actor=user,
        action="account.deletion.requested",
        target_type="deletion_request",
        target_id=request["id"],
        context=context,
    )
    return {
        "requestId": request["id"],
        "status": "submitted",
        "submittedAt": iso(now),
        "message": (
            "Deletion request recorded. The prototype does not delete records automatically; "
            "an administrator must review the request and the applicable retention obligations."
        ),
    }


def export_all(repo: Repository, user: dict[str, Any], *, context: dict[str, Any]) -> dict[str, Any]:
    record = record_service.build_record(repo, user)
    audit_service.record(
        repo,
        actor=user,
        action="account.record_exported",
        target_type="user",
        target_id=user["id"],
        context=context,
    )
    provenance = repo.list("data_source_provenance", order_by="retrieved_at", descending=True, limit=20)
    return {
        "exportedAt": iso(utcnow()),
        "subject": user["id"],
        "record": record,
        "provenance": [
            {
                "source": row.get("source_name"),
                "sourceIdentifier": row.get("source_identifier"),
                "retrievedAt": iso(row.get("retrieved_at")),
                "licence": row.get("licence"),
                "permittedUse": row.get("permitted_use"),
            }
            for row in provenance
        ],
        "notices": [
            "This export contains patient-entered, imported and automated information; origins are labelled in the record.",
            "Automated findings have not been confirmed by a clinician unless a professional decision is recorded.",
            "No missing results, diagnoses or history have been fabricated.",
        ],
    }
