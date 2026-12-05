"""Patient profile, allergy, medication, document and record endpoints."""

from __future__ import annotations

import hashlib
import mimetypes
import os
import re
from pathlib import Path
from typing import Any

from fastapi import APIRouter, Depends, File, Request, Response, UploadFile, status

from app.api.deps import AuthContext, client_context, current_user, get_db, require_auth
from app.core.authz import require_patient_access
from app.core.config import settings
from app.core.errors import Forbidden, NotFound, ValidationFailure
from app.core.i18n import localize
from app.core.ids import date_only, iso, new_id, today, utcnow
from app.database.repository import Repository
from app.schemas.clinical import AllergyCreate, AllergyUpdate, MedicationCreate, ReminderCreate
from app.schemas.profile import ConsentUpdate, DeletionRequest, PreferencesUpdate, ProfileUpdate
from app.services import (
    audit_service,
    notification_service,
    profile_service,
    record_service,
)

router = APIRouter(tags=["Patient records"])


# ------------------------------------------------------------------- profile
@router.get("/profile", summary="Get the signed-in user's profile, preferences and consents")
def get_profile(user: dict = Depends(current_user), repo: Repository = Depends(get_db)) -> dict:
    return profile_service.get_profile(repo, user)


@router.patch("/profile", summary="Update profile fields or language preference")
def update_profile(
    payload: ProfileUpdate,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return profile_service.update_profile(
        repo, auth.user, payload.model_dump(exclude_unset=True), context=client_context(request)
    )


@router.get("/profile/consents", summary="List consent records")
def list_consents(user: dict = Depends(current_user), repo: Repository = Depends(get_db)) -> list[dict]:
    return profile_service.get_profile(repo, user)["consents"]


@router.patch("/profile/consents/{consent_id}", summary="Grant or withdraw a consent")
def update_consent(
    consent_id: str,
    payload: ConsentUpdate,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return profile_service.update_consent(
        repo, auth.user, consent_id, payload.status, context=client_context(request)
    )


@router.post("/profile/deletion-request", summary="Submit an account-deletion request")
def request_deletion(
    payload: DeletionRequest,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return profile_service.request_deletion(repo, auth.user, payload.reason, context=client_context(request))


@router.get("/profile/export", summary="Export all authorised records as structured JSON")
def export_record(
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return profile_service.export_all(repo, auth.user, context=client_context(request))


# ------------------------------------------------------------------- records
# -------------------------------------------------------------- notifications
@router.get("/notifications", summary="List in-app notifications")
def list_notifications(user: dict = Depends(current_user), repo: Repository = Depends(get_db)) -> list[dict]:
    return notification_service.list_for_user(repo, user)


@router.post("/notifications/read-all", summary="Mark all notifications as read")
def mark_all_notifications_read(
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return notification_service.mark_all_read(repo, auth.user)


@router.post("/notifications/{notification_id}/read", summary="Mark a notification as read")
def mark_notification_read(
    notification_id: str,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return notification_service.mark_read(repo, auth.user, notification_id)


@router.get("/notifications/preferences", summary="Get notification preferences")
def get_notification_preferences(
    user: dict = Depends(current_user), repo: Repository = Depends(get_db)
) -> dict:
    return notification_service.get_preferences(repo, user)


@router.patch("/notifications/preferences", summary="Update notification preferences")
def update_notification_preferences(
    payload: PreferencesUpdate,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return notification_service.update_preferences(
        repo,
        auth.user,
        payload.model_dump(by_alias=True, exclude_unset=True),
        context=client_context(request),
    )


@router.get("/records/me", summary="Get the signed-in patient's full record")
def my_record(
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return record_service.build_record(repo, auth.user, current_session_id=auth.session_id)


@router.get("/records/{patient_id}", summary="Get a patient record (owner, authorised professional or admin)")
def patient_record(
    patient_id: str,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    require_patient_access(repo, auth.user, patient_id)
    patient = repo.get("users", patient_id)
    if not patient:
        raise NotFound()
    return record_service.build_record(repo, patient, current_session_id=auth.session_id)


# ----------------------------------------------------------------- allergies
@router.get("/allergies", summary="List recorded allergies")
def list_allergies(user: dict = Depends(current_user), repo: Repository = Depends(get_db)) -> list[dict]:
    rows = repo.list(
        "allergy_history",
        filters={"user_id": user["id"], "deleted_at": None},
        order_by="created_at",
        descending=True,
        limit=200,
    )
    return [record_service.serialize_allergy(repo, row) for row in rows]


@router.post("/allergies", status_code=status.HTTP_201_CREATED, summary="Record an allergy")
def create_allergy(
    payload: AllergyCreate,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    profile_service.require_health_consent(repo, auth.user)
    now = utcnow()
    row = repo.insert(
        "allergy_history",
        {
            "id": new_id("alg"),
            "user_id": auth.user["id"],
            "allergen": payload.allergen,
            "snomed_code": payload.snomed_code,
            "umls_cui": payload.umls_cui,
            "allergy_type": payload.type,
            "reaction": payload.reaction,
            "severity": payload.severity,
            "date_of_reaction": payload.date_of_reaction,
            "medicine_or_substance": payload.medicine_or_substance,
            # Patients cannot mark their own allergy as professionally confirmed.
            "professional_confirmed": False,
            "confirmed_by_user_id": None,
            "notes": payload.notes,
            "document_ref": payload.document,
            "created_at": now,
            "updated_at": now,
            "deleted_at": None,
        },
    )
    audit_service.record(
        repo,
        actor=auth.user,
        action="allergy.created",
        target_type="allergy_history",
        target_id=row["id"],
        context=client_context(request),
        details={"type": payload.type, "severity": payload.severity},
    )
    return record_service.serialize_allergy(repo, row)


@router.patch("/allergies/{allergy_id}", summary="Update an allergy record")
def update_allergy(
    allergy_id: str,
    payload: AllergyUpdate,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    row = repo.get("allergy_history", allergy_id)
    if not row or row["user_id"] != auth.user["id"] or row.get("deleted_at"):
        raise NotFound()
    updates: dict[str, Any] = {}
    mapping = {
        "allergen": "allergen",
        "type": "allergy_type",
        "reaction": "reaction",
        "severity": "severity",
        "date_of_reaction": "date_of_reaction",
        "medicine_or_substance": "medicine_or_substance",
        "notes": "notes",
        "document": "document_ref",
    }
    for field, column in mapping.items():
        value = payload.model_dump(exclude_unset=True).get(field)
        if value is not None:
            updates[field] = value
    updates["updated_at"] = utcnow()
    # Professional confirmation cannot be self-assigned through this endpoint.
    for field, column in mapping.items():
        if field in updates:
            updates[column] = updates.pop(field)
    updated = repo.update("allergy_history", allergy_id, updates) or row
    audit_service.record(
        repo,
        actor=auth.user,
        action="allergy.updated",
        target_type="allergy_history",
        target_id=allergy_id,
        context=client_context(request),
    )
    return record_service.serialize_allergy(repo, updated)


@router.delete("/allergies/{allergy_id}", summary="Archive an allergy record")
def delete_allergy(
    allergy_id: str,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    row = repo.get("allergy_history", allergy_id)
    if not row or row["user_id"] != auth.user["id"] or row.get("deleted_at"):
        raise NotFound()
    repo.update("allergy_history", allergy_id, {"deleted_at": utcnow(), "updated_at": utcnow()})
    audit_service.record(
        repo,
        actor=auth.user,
        action="allergy.archived",
        target_type="allergy_history",
        target_id=allergy_id,
        context=client_context(request),
    )
    return {"id": allergy_id, "removed": True, "archived": True}


@router.post("/allergies/{allergy_id}/documents", summary="Attach document metadata to an allergy record")
def attach_allergy_document(
    allergy_id: str,
    payload: dict,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    """The React client sends filename/size metadata here. Real files use POST /documents."""
    filename = str(payload.get("filename") or "document")[:240]
    size = int(payload.get("size") or 0)
    if allergy_id not in {"pending", ""}:
        row = repo.get("allergy_history", allergy_id)
        if not row or row["user_id"] != auth.user["id"]:
            raise NotFound()
        repo.update("allergy_history", allergy_id, {"document_ref": filename, "updated_at": utcnow()})
    audit_service.record(
        repo,
        actor=auth.user,
        action="allergy.document_metadata_attached",
        target_type="allergy_history",
        target_id=None if allergy_id == "pending" else allergy_id,
        context=client_context(request),
        details={"filename": filename, "size": size},
    )
    return {
        "id": new_id("docref"),
        "name": filename,
        "size": size,
        "uploadedOn": today().isoformat(),
        "storedLocally": False,
        "note": "Only metadata was recorded. Use the secure document upload endpoint to store a file.",
    }


# --------------------------------------------------------------- medications
@router.get("/medications", summary="List current and historical medicines")
def list_medications(user: dict = Depends(current_user), repo: Repository = Depends(get_db)) -> dict:
    rows = repo.list(
        "medication_records",
        filters={"user_id": user["id"], "deleted_at": None},
        order_by="started_on",
        descending=True,
        limit=300,
    )
    current = [record_service.serialize_medication(row) for row in rows if row.get("active")]
    previous = [record_service.serialize_medication(row, previous=True) for row in rows if not row.get("active")]
    return {"current": current, "previous": previous}


@router.post("/medications", status_code=status.HTTP_201_CREATED, summary="Record a medicine")
def add_medication(
    payload: MedicationCreate,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    profile_service.require_health_consent(repo, auth.user)
    now = utcnow()
    row = repo.insert(
        "medication_records",
        {
            "id": new_id("med"),
            "user_id": auth.user["id"],
            "medicine_id": payload.medicine_id,
            "name": payload.name,
            "brand": payload.brand,
            "strength": payload.strength,
            "form": payload.form,
            "dosage": payload.dosage,
            "frequency": payload.frequency,
            "times": payload.times,
            "started_on": payload.started_on or today(),
            "ended_on": None,
            "prescribed_by": payload.prescribed_by,
            "source": payload.source,
            "reason": payload.reason,
            "active": True,
            "created_at": now,
            "updated_at": now,
            "deleted_at": None,
        },
    )
    audit_service.record(
        repo,
        actor=auth.user,
        action="medication.created",
        target_type="medication_record",
        target_id=row["id"],
        context=client_context(request),
        details={"source": payload.source},
    )
    return record_service.serialize_medication(row)


@router.delete("/medications/{medication_id}", summary="Stop a recorded medicine")
def remove_medication(
    medication_id: str,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    row = repo.get("medication_records", medication_id)
    if not row or row["user_id"] != auth.user["id"] or row.get("deleted_at"):
        raise NotFound()
    repo.update(
        "medication_records",
        medication_id,
        {"active": False, "ended_on": today(), "updated_at": utcnow()},
    )
    audit_service.record(
        repo,
        actor=auth.user,
        action="medication.stopped",
        target_type="medication_record",
        target_id=medication_id,
        context=client_context(request),
    )
    return {"id": medication_id, "removed": True, "active": False}


@router.get("/reminders", summary="List medication reminders")
def list_reminders(user: dict = Depends(current_user), repo: Repository = Depends(get_db)) -> list[dict]:
    return notification_service.list_reminders(repo, user)


@router.post("/reminders", status_code=status.HTTP_201_CREATED, summary="Create a patient-confirmed reminder")
def create_reminder(
    payload: ReminderCreate,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    notification_service.forbid_patient_schedule_invention(payload.model_dump())
    return notification_service.create_reminder(
        repo, auth.user, payload.model_dump(), context=client_context(request), created_by="patient"
    )


# ----------------------------------------------------------------- documents
def _storage_root() -> Path:
    root = Path(settings.private_storage_dir)
    if not root.is_absolute():
        root = Path(__file__).resolve().parents[2] / root
    root.mkdir(parents=True, exist_ok=True)
    return root


@router.post("/documents", status_code=status.HTTP_201_CREATED, summary="Securely upload a clinical document")
async def upload_document(
    request: Request,
    file: UploadFile = File(...),
    category: str = "other",
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    content_type = (file.content_type or "application/octet-stream").lower()
    if content_type not in settings.allowed_upload_type_list:
        raise ValidationFailure(
            details=[{"field": "file", "message": f"Unsupported file type. Allowed: {', '.join(settings.allowed_upload_type_list)}"}]
        )
    data = await file.read(settings.max_upload_bytes + 1)
    if len(data) > settings.max_upload_bytes:
        raise ValidationFailure(details=[{"field": "file", "message": "The file is larger than the configured limit."}])
    if not data:
        raise ValidationFailure(details=[{"field": "file", "message": "The file is empty."}])

    allowed_categories = {"laboratory", "prescription", "clinical_note", "allergy_evidence", "other"}
    if category not in allowed_categories:
        category = "other"

    document_id = new_id("doc")
    extension = {
        "application/pdf": ".pdf",
        "image/jpeg": ".jpg",
        "image/png": ".png",
    }.get(content_type) or Path(file.filename or "").suffix
    extension = re.sub(r"[^A-Za-z0-9.]", "", extension)[:10]
    user_dir = _storage_root() / auth.user["id"]
    user_dir.mkdir(parents=True, exist_ok=True)
    path = user_dir / f"{document_id}{extension}"
    path.write_bytes(data)

    now = utcnow()
    row = repo.insert(
        "documents",
        {
            "id": document_id,
            "user_id": auth.user["id"],
            "name": (file.filename or "document")[:240],
            "category": category,
            "content_type": content_type,
            "size_bytes": len(data),
            "storage_path": str(path.relative_to(_storage_root())),
            "checksum": hashlib.sha256(data).hexdigest(),
            "source": "imported",
            "uploaded_on": today(),
            "deleted_at": None,
            "created_at": now,
        },
    )
    audit_service.record(
        repo,
        actor=auth.user,
        action="document.uploaded",
        target_type="document",
        target_id=document_id,
        context=client_context(request),
        details={"contentType": content_type, "size": len(data)},
    )
    return {
        "id": row["id"],
        "name": row["name"],
        "category": row["category"],
        "type": content_type,
        "size": row["size_bytes"],
        "uploadedOn": date_only(row["uploaded_on"]),
        "downloadUrl": f"{settings.api_prefix}/documents/{document_id}/download",
    }


@router.get("/documents", summary="List uploaded documents")
def list_documents(user: dict = Depends(current_user), repo: Repository = Depends(get_db)) -> list[dict]:
    rows = repo.list(
        "documents",
        filters={"user_id": user["id"], "deleted_at": None},
        order_by="uploaded_on",
        descending=True,
        limit=200,
    )
    return [
        {
            "id": row["id"],
            "name": row["name"],
            "category": row["category"],
            "type": row["content_type"],
            "size": row["size_bytes"],
            "uploadedOn": date_only(row["uploaded_on"]),
            "downloadUrl": f"{settings.api_prefix}/documents/{row['id']}/download",
        }
        for row in rows
    ]


@router.get("/documents/{document_id}/download", summary="Download an uploaded document (owner or authorised professional)")
def download_document(
    document_id: str,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> Response:
    row = repo.get("documents", document_id)
    if not row or row.get("deleted_at"):
        raise NotFound()
    require_patient_access(repo, auth.user, row["user_id"])
    path = _storage_root() / row["storage_path"]
    if not path.exists():
        raise NotFound(details={"message": "The stored file is no longer available."})
    data = path.read_bytes()
    filename = re.sub(r"[^A-Za-z0-9._-]", "_", row["name"])[:120] or "document"
    return Response(
        content=data,
        media_type=row["content_type"],
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@router.delete("/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT, summary="Delete an uploaded document")
def delete_document(
    document_id: str,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> Response:
    row = repo.get("documents", document_id)
    if not row or row["user_id"] != auth.user["id"]:
        raise NotFound()
    repo.update("documents", document_id, {"deleted_at": utcnow()})
    try:
        path = _storage_root() / row["storage_path"]
        if path.exists():
            os.remove(path)
    except OSError:
        pass
    audit_service.record(
        repo,
        actor=auth.user,
        action="document.deleted",
        target_type="document",
        target_id=document_id,
        context=client_context(request),
    )
    return Response(status_code=status.HTTP_204_NO_CONTENT)
