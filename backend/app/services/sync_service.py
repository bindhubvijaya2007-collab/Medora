"""Offline record downloads and synchronisation with conflict detection.

Downloads are authenticated, versioned and checksummed. The client keeps its
own copy; synchronisation compares client and server versions and reports
conflicts instead of silently overwriting newer server data.
"""

from __future__ import annotations

from datetime import datetime
from typing import Any

from app.core.ids import checksum, iso, new_id, utcnow
from app.database.repository import Repository
from app.services import audit_service, record_service

BUNDLE_KEYS: dict[str, list[str]] = {
    "report": ["patient", "conditions", "allergies", "medications", "measurements", "documents"],
    "allergies": ["allergies"],
    "medications": ["medications", "previousMedications", "reminders"],
    "allergy_checks": ["allergyChecks"],
    "interaction_checks": ["interactionChecks"],
    "duplication_checks": ["duplicationChecks"],
    "reviews": ["reviews"],
    "screening": ["screeningHistory"],
    "profile": ["patient"],
}

SUPPORTED_TYPES = tuple(BUNDLE_KEYS)


def bundle(
    repo: Repository,
    user: dict[str, Any],
    *,
    types: list[str] | None = None,
    current_session_id: str | None = None,
) -> dict[str, Any]:
    selected = [item for item in (types or list(BUNDLE_KEYS)) if item in BUNDLE_KEYS]
    record = record_service.build_record(repo, user, current_session_id=current_session_id)
    data: dict[str, Any] = {}
    for item in selected:
        for key in BUNDLE_KEYS[item]:
            data[key] = record.get(key)
    now = utcnow()
    payload = {
        "bundleVersion": 1,
        "generatedAt": iso(now),
        "patientId": user["id"],
        "recordTypes": selected,
        "data": data,
        "checksum": checksum(data),
        "notices": [
            "This download is a snapshot. It is not updated automatically while offline.",
            "Pharmacy stock and new clinical checks require an internet connection.",
            "Downloaded files contain sensitive health information. Store them securely and delete them when no longer needed.",
        ],
        "verification": {
            "automatedFindings": "not clinically confirmed unless a professional decision is recorded",
            "sourceStatus": "each item retains its source label where available",
        },
    }
    return payload


def status(repo: Repository, user: dict[str, Any]) -> dict[str, Any]:
    rows = repo.list("offline_sync_records", filters={"user_id": user["id"]}, order_by="last_synced_at", descending=True, limit=200)
    last_sync = next((row["last_synced_at"] for row in rows if row.get("last_synced_at")), None)
    conflicts = [row for row in rows if row.get("status") == "conflict"]
    return {
        "lastSync": iso(last_sync),
        "pending": sum(1 for row in rows if row.get("status") == "pending"),
        "conflicts": len(conflicts),
        "trackedRecords": len(rows),
        "serverTime": iso(utcnow()),
        "online": True,
        "notices": [
            "Synchronisation requires an internet connection.",
            "Conflicting records are never overwritten silently; the newer server version is reported for review.",
        ],
    }


def sync(
    repo: Repository,
    user: dict[str, Any],
    payload: dict[str, Any],
    *,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    context = context or {}
    now = utcnow()
    results: list[dict[str, Any]] = []
    conflicts: list[dict[str, Any]] = []

    with repo.atomic():
        for incoming in payload.get("records") or []:
            record_type = incoming["record_type"]
            record_id = incoming["record_id"]
            client_version = int(incoming.get("client_version") or 1)
            incoming_checksum = incoming.get("checksum") or checksum(incoming.get("payload") or {})

            existing = repo.find_one(
                "offline_sync_records",
                user_id=user["id"],
                record_type=record_type,
                record_id=record_id,
            )
            if existing is None:
                repo.insert(
                    "offline_sync_records",
                    {
                        "id": new_id("osr"),
                        "user_id": user["id"],
                        "record_type": record_type,
                        "record_id": record_id,
                        "client_version": client_version,
                        "server_version": client_version,
                        "checksum": incoming_checksum,
                        "last_synced_at": now,
                        "status": "synced",
                        "conflict": None,
                        "created_at": now,
                    },
                )
                results.append(
                    {"recordType": record_type, "recordId": record_id, "status": "created", "serverVersion": client_version}
                )
                continue

            if int(existing.get("server_version") or 1) > client_version:
                conflict = {
                    "recordType": record_type,
                    "recordId": record_id,
                    "clientVersion": client_version,
                    "serverVersion": existing.get("server_version"),
                    "serverChecksum": existing.get("checksum"),
                    "clientChecksum": incoming_checksum,
                    "resolution": "Re-download the server version and merge your offline edits before retrying.",
                }
                repo.update(
                    "offline_sync_records",
                    existing["id"],
                    {"status": "conflict", "conflict": conflict},
                )
                conflicts.append(conflict)
                results.append({"recordType": record_type, "recordId": record_id, "status": "conflict"})
                continue

            if existing.get("checksum") == incoming_checksum:
                repo.update(
                    "offline_sync_records",
                    existing["id"],
                    {"last_synced_at": now, "status": "synced"},
                )
                results.append(
                    {"recordType": record_type, "recordId": record_id, "status": "unchanged", "serverVersion": existing.get("server_version")}
                )
                continue

            server_version = int(existing.get("server_version") or 1) + 1
            repo.update(
                "offline_sync_records",
                existing["id"],
                {
                    "client_version": client_version,
                    "server_version": server_version,
                    "checksum": incoming_checksum,
                    "last_synced_at": now,
                    "status": "synced",
                    "conflict": None,
                },
            )
            results.append(
                {"recordType": record_type, "recordId": record_id, "status": "updated", "serverVersion": server_version}
            )

        audit_service.record(
            repo,
            actor=user,
            action="offline.sync.completed",
            target_type="user",
            target_id=user["id"],
            context=context,
            details={
                "records": len(payload.get("records") or []),
                "conflicts": len(conflicts),
            },
        )

    return {
        "syncedAt": iso(now),
        "pending": 0,
        "results": results,
        "conflicts": conflicts,
        "message": "Synchronisation completed.",
        "notices": [
            "Conflicts are reported for review; server data was not overwritten.",
            "Records downloaded earlier remain available offline in the client and may be out of date.",
        ],
    }


def last_sync_for_user(repo: Repository, user_id: str) -> str | None:
    rows = repo.list("offline_sync_records", filters={"user_id": user_id}, order_by="last_synced_at", descending=True, limit=1)
    if not rows:
        return None
    value = rows[0].get("last_synced_at")
    if isinstance(value, datetime):
        return iso(value)
    return str(value) if value else None
