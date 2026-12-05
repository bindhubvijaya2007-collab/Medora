"""Notifications, preferences and medication reminders.

Reminders are only ever created from a schedule entered or confirmed by the
patient or an authorised healthcare professional. MEDORA never invents a dose
or schedule.
"""

from __future__ import annotations

from typing import Any

from app.core.errors import Forbidden, NotFound
from app.core.ids import iso, new_id, utcnow
from app.database.repository import Repository
from app.services import audit_service, profile_service, record_service


def create(
    repo: Repository,
    *,
    user_id: str,
    notification_type: str,
    title: str,
    body: str,
    link: str | None = None,
    channel: str = "in_app",
) -> dict[str, Any]:
    return repo.insert(
        "notifications",
        {
            "id": new_id("ntf"),
            "user_id": user_id,
            "type": notification_type,
            "title": title,
            "body": body,
            "link": link,
            "is_read": False,
            "channel": channel,
            "created_at": utcnow(),
        },
    )


def list_for_user(repo: Repository, user: dict[str, Any], *, limit: int = 100) -> list[dict[str, Any]]:
    rows = repo.list(
        "notifications",
        filters={"user_id": user["id"]},
        order_by="created_at",
        descending=True,
        limit=limit,
    )
    return [record_service.serialize_notification(row) for row in rows]


def mark_read(repo: Repository, user: dict[str, Any], notification_id: str) -> dict[str, Any]:
    row = repo.get("notifications", notification_id)
    if not row or row["user_id"] != user["id"]:
        raise NotFound()
    repo.update("notifications", notification_id, {"is_read": True})
    return {"id": notification_id, "read": True}


def mark_all_read(repo: Repository, user: dict[str, Any]) -> dict[str, Any]:
    updated = 0
    for row in repo.list("notifications", filters={"user_id": user["id"], "is_read": False}, limit=500):
        repo.update("notifications", row["id"], {"is_read": True})
        updated += 1
    return {"updated": updated}


def get_preferences(repo: Repository, user: dict[str, Any]) -> dict[str, Any]:
    profile = repo.find_one("profiles", user_id=user["id"]) or {}
    return {**record_service.DEFAULT_PREFERENCES, **(profile.get("preferences") or {})}


def update_preferences(
    repo: Repository, user: dict[str, Any], patch: dict[str, Any], *, context: dict[str, Any]
) -> dict[str, Any]:
    return profile_service.update_preferences(repo, user, patch, context=context)


# ------------------------------------------------------------------ reminders
def list_reminders(repo: Repository, user: dict[str, Any]) -> list[dict[str, Any]]:
    rows = repo.list(
        "medication_reminders",
        filters={"user_id": user["id"]},
        order_by="created_at",
        descending=True,
        limit=100,
    )
    return [record_service.serialize_reminder(row) for row in rows]


def create_reminder(
    repo: Repository,
    user: dict[str, Any],
    payload: dict[str, Any],
    *,
    context: dict[str, Any],
    created_by: str = "patient",
    confirmed_by: str | None = None,
) -> dict[str, Any]:
    profile_service.require_health_consent(repo, user)
    now = utcnow()
    reminder = repo.insert(
        "medication_reminders",
        {
            "id": new_id("rem"),
            "user_id": user["id"],
            "medicine_id": payload.get("medicine_id"),
            "medicine_name": payload["medicine_name"],
            "dose": payload.get("dose"),
            "frequency": payload.get("frequency"),
            "times": payload.get("times") or [],
            "start_date": payload.get("start_date"),
            "end_date": payload.get("end_date"),
            "status": "active",
            "notes": payload.get("notes"),
            "confirmed_by": confirmed_by,
            "created_by": created_by,
            "created_at": now,
            "updated_at": now,
        },
    )
    audit_service.record(
        repo,
        actor=user,
        action="reminder.created",
        target_type="medication_reminder",
        target_id=reminder["id"],
        context=context,
        details={"createdBy": created_by, "hasConfirmedBy": bool(confirmed_by)},
    )
    return record_service.serialize_reminder(reminder)


def update_reminder(
    repo: Repository,
    user: dict[str, Any],
    reminder_id: str,
    payload: dict[str, Any],
    *,
    context: dict[str, Any],
) -> dict[str, Any]:
    row = repo.get("medication_reminders", reminder_id)
    if not row or row["user_id"] != user["id"]:
        raise NotFound()
    allowed = {"dose", "frequency", "times", "start_date", "end_date", "status", "notes", "medicine_name"}
    updates = {key: value for key, value in payload.items() if key in allowed and value is not None}
    if updates:
        updates["updated_at"] = utcnow()
        row = repo.update("medication_reminders", reminder_id, updates) or row
    audit_service.record(
        repo,
        actor=user,
        action="reminder.updated",
        target_type="medication_reminder",
        target_id=reminder_id,
        context=context,
        details={"fields": sorted(updates)},
    )
    return record_service.serialize_reminder(row)


def delete_reminder(repo: Repository, user: dict[str, Any], reminder_id: str, *, context: dict[str, Any]) -> dict[str, Any]:
    row = repo.get("medication_reminders", reminder_id)
    if not row or row["user_id"] != user["id"]:
        raise NotFound()
    repo.update("medication_reminders", reminder_id, {"status": "stopped", "updated_at": utcnow()})
    audit_service.record(
        repo,
        actor=user,
        action="reminder.stopped",
        target_type="medication_reminder",
        target_id=reminder_id,
        context=context,
    )
    return {"id": reminder_id, "status": "stopped"}


def serialize_schedule(row: dict[str, Any]) -> dict[str, Any]:
    return {
        **record_service.serialize_reminder(row),
        "scheduleSource": "patient_entered" if row.get("created_by") == "patient" else "professional_entered",
        "professionalConfirmation": row.get("confirmed_by"),
    }


def ensure_can_manage_professional_reminder(user: dict[str, Any]) -> None:
    from app.core.authz import require_verified_professional

    require_verified_professional(user)


def notification_summary(repo: Repository, user_id: str) -> dict[str, Any]:
    rows = repo.list("notifications", filters={"user_id": user_id}, limit=500)
    return {
        "total": len(rows),
        "unread": sum(1 for row in rows if not row.get("is_read")),
        "lastNotificationAt": iso(max((row["created_at"] for row in rows), default=None)),
    }


def forbid_patient_schedule_invention(payload: dict[str, Any]) -> None:
    """Reminders require an explicit dose or schedule; nothing is inferred."""
    if not payload.get("times") and not payload.get("frequency"):
        raise Forbidden(code="schedule_required", details={"message": "Enter the schedule confirmed by the patient or professional."})
