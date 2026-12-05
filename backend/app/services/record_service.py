"""Patient record aggregation.

Builds the single record document the React application already consumes, from
normalised database tables. Every item keeps its origin (patient-entered,
imported, automated, clinician-confirmed) and its source/verification status.
"""

from __future__ import annotations

from datetime import date, datetime
from typing import Any, Iterable

from app.core.ids import date_only, iso
from app.core.i18n import clinical_text
from app.database.repository import Repository

DEFAULT_PREFERENCES = {
    "emailNotifications": True,
    "smsNotifications": False,
    "inAppNotifications": True,
    "medicationReminders": True,
    "productUpdates": False,
    "lowDataMode": False,
}

ALERT_NOTIFICATION_TYPES = {"interaction", "duplication", "allergy", "review", "screening"}


def _text_date(value: Any) -> str:
    if value is None:
        return ""
    if isinstance(value, (datetime, date)):
        return date_only(value) or ""
    return str(value)[:10]


def _text_iso(value: Any) -> str | None:
    if value is None:
        return None
    if isinstance(value, (datetime, date)):
        return iso(value)
    return str(value)


def _within(value: Any, from_date: date | None, to_date: date | None) -> bool:
    if value is None:
        return True
    text = _text_date(value)
    if not text:
        return True
    try:
        parsed = date.fromisoformat(text[:10])
    except ValueError:
        return True
    if from_date and parsed < from_date:
        return False
    if to_date and parsed > to_date:
        return False
    return True


def patient_payload(repo: Repository, user: dict[str, Any]) -> dict[str, Any]:
    profile = repo.find_one("profiles", user_id=user["id"]) or {}
    emergency = profile.get("emergency_contact") or {}
    member_since = profile.get("member_since") or _text_date(user.get("created_at"))
    return {
        "id": user["id"],
        "name": user.get("full_name"),
        "email": user.get("email"),
        "mobile": user.get("mobile") or "",
        "dob": _text_date(profile.get("date_of_birth")),
        "gender": profile.get("gender") or "",
        "bloodGroup": profile.get("blood_group") or "",
        "address": profile.get("address") or "",
        "memberSince": _text_date(member_since),
        "emailVerified": bool(user.get("email_verified")),
        "language": user.get("preferred_language") or "en",
        "emergencyContact": {
            "name": emergency.get("name") or "",
            "relation": emergency.get("relation") or "",
            "phone": emergency.get("phone") or "",
        },
    }


def serialize_allergy(repo: Repository, row: dict[str, Any]) -> dict[str, Any]:
    confirmed_by = None
    if row.get("confirmed_by_user_id"):
        confirmer = repo.get("users", row["confirmed_by_user_id"])
        confirmed_by = confirmer["full_name"] if confirmer else None
    return {
        "id": row["id"],
        "allergen": row["allergen"],
        "type": row.get("allergy_type") or "known",
        "reaction": row.get("reaction"),
        "severity": row.get("severity") or "unknown",
        "dateOfReaction": _text_date(row.get("date_of_reaction")) or None,
        "medicineOrSubstance": row.get("medicine_or_substance"),
        "professionalConfirmed": bool(row.get("professional_confirmed")),
        "confirmedBy": confirmed_by,
        "notes": row.get("notes"),
        "document": row.get("document_ref"),
        "snomedCode": row.get("snomed_code"),
        "umlsCui": row.get("umls_cui"),
        "origin": "clinician" if row.get("professional_confirmed") else "patient",
    }


def serialize_medication(row: dict[str, Any], *, previous: bool = False) -> dict[str, Any]:
    payload = {
        "id": row["id"],
        "medicineId": row.get("medicine_id"),
        "name": row["name"],
        "brand": row.get("brand") or "",
        "strength": row.get("strength") or "",
        "form": row.get("form") or "",
        "dosage": row.get("dosage") or "",
        "frequency": row.get("frequency") or "",
        "times": row.get("times") or [],
        "startedOn": _text_date(row.get("started_on")),
        "prescribedBy": row.get("prescribed_by") or "",
        "source": row.get("source") or "patient",
        "active": bool(row.get("active")),
    }
    if previous:
        payload["endedOn"] = _text_date(row.get("ended_on"))
        payload["reason"] = row.get("reason") or ""
    return payload


def serialize_reminder(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "medicineId": row.get("medicine_id"),
        "medicineName": row["medicine_name"],
        "dose": row.get("dose") or "",
        "frequency": row.get("frequency") or "",
        "times": row.get("times") or [],
        "startDate": _text_date(row.get("start_date")),
        "endDate": _text_date(row.get("end_date")),
        "status": row.get("status") or "active",
        "notes": row.get("notes") or "",
        "confirmedBy": row.get("confirmed_by"),
        "createdBy": row.get("created_by") or "patient",
    }


def serialize_notification(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "type": row.get("type"),
        "title": row.get("title"),
        "body": row.get("body"),
        "date": _text_iso(row.get("created_at")),
        "read": bool(row.get("is_read")),
        "link": row.get("link"),
    }


def serialize_review(repo: Repository, row: dict[str, Any]) -> dict[str, Any]:
    reviewer = repo.get("users", row["professional_id"]) if row.get("professional_id") else None
    return {
        "id": row["id"],
        "subject": row.get("subject"),
        "component": row.get("component"),
        "status": row.get("status"),
        "requestedOn": _text_date(row.get("requested_on")),
        "completedOn": _text_date(row.get("completed_on")) or None,
        "reviewer": reviewer["full_name"] if reviewer else None,
        "reviewerRole": reviewer["role"] if reviewer else None,
        "automatedFinding": row.get("automated_finding"),
        "professionalDecision": row.get("professional_decision"),
        "notes": row.get("notes"),
        "patientMessage": row.get("patient_message"),
        "severity": row.get("severity"),
        "source": row.get("source"),
        "evidenceReviewed": row.get("evidence_reviewed") or [],
    }


def _consents(repo: Repository, user_id: str) -> list[dict[str, Any]]:
    rows = repo.list(
        "consent_records",
        filters={"user_id": user_id},
        order_by="created_at",
        descending=False,
        limit=50,
    )
    return [
        {
            "id": row["id"],
            "label": row["label"],
            "status": row["status"],
            "updatedOn": _text_date(row.get("updated_on")),
            "required": bool(row.get("is_required")),
            "consentType": row.get("consent_type"),
            "policyVersion": row.get("policy_version"),
        }
        for row in rows
    ]


def _predictions(repo: Repository, user_id: str, prediction_type: str) -> list[dict[str, Any]]:
    return repo.list(
        "predictions",
        filters={"user_id": user_id, "prediction_type": prediction_type},
        order_by="created_at",
        descending=True,
        limit=100,
    )


def build_record(
    repo: Repository, user: dict[str, Any], *, current_session_id: str | None = None
) -> dict[str, Any]:
    user_id = user["id"]
    profile = repo.find_one("profiles", user_id=user_id) or {}

    conditions = repo.list(
        "medical_history",
        filters={"user_id": user_id},
        order_by="recorded_on",
        descending=True,
        limit=100,
    )
    allergies = repo.list(
        "allergy_history",
        filters={"user_id": user_id},
        order_by="created_at",
        descending=True,
        limit=200,
    )
    medications = [
        row
        for row in repo.list(
            "medication_records",
            filters={"user_id": user_id},
            order_by="started_on",
            descending=True,
            limit=200,
        )
        if row.get("active")
    ]
    previous = [
        row
        for row in repo.list(
            "medication_records",
            filters={"user_id": user_id},
            order_by="started_on",
            descending=True,
            limit=200,
        )
        if not row.get("active")
    ]
    measurements = repo.list(
        "health_measurements",
        filters={"user_id": user_id},
        order_by="measured_on",
        descending=True,
        limit=200,
    )
    documents = repo.list(
        "documents",
        filters={"user_id": user_id},
        order_by="uploaded_on",
        descending=True,
        limit=200,
    )
    screenings = repo.list(
        "health_screenings",
        filters={"user_id": user_id},
        order_by="created_at",
        descending=True,
        limit=100,
    )
    reminders = repo.list(
        "medication_reminders",
        filters={"user_id": user_id},
        order_by="created_at",
        descending=True,
        limit=100,
    )
    notifications = repo.list(
        "notifications",
        filters={"user_id": user_id},
        order_by="created_at",
        descending=True,
        limit=200,
    )
    reviews = repo.list(
        "expert_reviews",
        filters={"patient_id": user_id},
        order_by="requested_on",
        descending=True,
        limit=100,
    )
    duplication_checks = repo.list(
        "medication_duplication_checks",
        filters={"user_id": user_id},
        order_by="created_at",
        descending=True,
        limit=100,
    )
    sessions = repo.list(
        "auth_sessions",
        filters={"user_id": user_id},
        order_by="last_used_at",
        descending=True,
        limit=20,
    )

    allergy_payload = [serialize_allergy(repo, row) for row in allergies]
    notification_payload = [serialize_notification(row) for row in notifications]

    allergy_checks = []
    for prediction in _predictions(repo, user_id, "allergy_check"):
        result = (prediction.get("payload") or {}).get("result") or {}
        allergy_checks.append(
            {
                "id": prediction["id"],
                "date": _text_date(prediction.get("created_at")),
                "medicineId": (prediction.get("payload") or {}).get("medicineId"),
                "medicineName": (prediction.get("payload") or {}).get("medicineName"),
                "category": result.get("category") or prediction.get("result_label"),
                "summary": result.get("summary") or result.get("body") or "",
                "requiresProfessionalReview": result.get("requiresProfessionalReview", False),
            }
        )

    interaction_checks = []
    for prediction in _predictions(repo, user_id, "interaction_check"):
        payload = prediction.get("payload") or {}
        interaction_checks.append(
            {
                "id": prediction["id"],
                "date": _text_date(prediction.get("created_at")),
                "medicineNames": payload.get("medicineNames") or [],
                "overall": payload.get("overall") or prediction.get("result_label"),
                "findingCount": payload.get("findingCount") or 0,
                "summary": payload.get("summary") or "",
            }
        )

    alerts = [
        {
            "id": item["id"],
            "type": item["type"],
            "severity": "moderate" if item["type"] in {"interaction", "duplication"} else "info",
            "title": item["title"],
            "body": item["body"],
            "date": _text_date(item["date"]),
            "resolved": bool(item["read"]),
        }
        for item in notification_payload
        if item.get("type") in ALERT_NOTIFICATION_TYPES
    ]

    preferences = {**DEFAULT_PREFERENCES, **(profile.get("preferences") or {})}

    return {
        "patient": patient_payload(repo, user),
        "conditions": [
            {
                "id": row["id"],
                "name": row["condition_name"],
                "type": row.get("condition_type") or "patient",
                "recordedBy": row.get("recorded_by") or "Patient",
                "recordedOn": _text_date(row.get("recorded_on")),
                "notes": row.get("notes") or "",
                "status": row.get("status") or "active",
                "source": row.get("source") or "patient",
            }
            for row in conditions
        ],
        "allergies": allergy_payload,
        "medications": [serialize_medication(row) for row in medications],
        "previousMedications": [serialize_medication(row, previous=True) for row in previous],
        "measurements": [
            {
                "id": row["id"],
                "label": row["label"],
                "value": row["value"],
                "unit": row.get("unit") or "",
                "measuredOn": _text_date(row.get("measured_on")),
                "source": row.get("source") or "Patient reported",
            }
            for row in measurements
        ],
        "documents": [
            {
                "id": row["id"],
                "name": row["name"],
                "category": row.get("category") or "other",
                "uploadedOn": _text_date(row.get("uploaded_on")),
                "type": (row.get("content_type") or "").split("/")[-1].upper() or "FILE",
                "size": row.get("size_bytes") or 0,
                "source": row.get("source") or "imported",
                "downloadUrl": (
                    f"/api/v1/documents/{row['id']}/download" if row.get("storage_path") else None
                ),
                "downloadable": bool(row.get("storage_path")),
                "note": (
                    None
                    if row.get("storage_path")
                    else "Record reference only: the original file is not stored in this prototype deployment."
                ),
            }
            for row in documents
        ],
        "screeningHistory": [
            {
                "id": row["id"],
                "date": _text_date(row.get("created_at")),
                "symptoms": (row.get("result") or {}).get("reportedSymptoms") or row.get("symptoms") or [],
                "duration": row.get("duration_text") or "",
                "severity": row.get("severity") or "",
                "result": row.get("level"),
                "areas": (row.get("result") or {}).get("areas") or [],
                "nextStep": (row.get("result") or {}).get("nextStep") or "",
                "professionalAssessmentAdvised": bool(
                    (row.get("result") or {}).get("professionalAssessmentAdvised")
                ),
            }
            for row in screenings
        ],
        "allergyChecks": allergy_checks,
        "interactionChecks": interaction_checks,
        "duplicationChecks": [
            {
                "id": row["id"],
                "date": _text_date(row.get("created_at")),
                "first": (row.get("shared_ingredients") or {}).get("firstBrand"),
                "second": (row.get("shared_ingredients") or {}).get("secondBrand"),
                "category": row.get("category"),
                "shared": (row.get("shared_ingredients") or {}).get("shared") or [],
            }
            for row in duplication_checks
        ],
        "reminders": [serialize_reminder(row) for row in reminders],
        "notifications": notification_payload,
        "reviews": [serialize_review(repo, row) for row in reviews],
        "alerts": alerts,
        "consents": _consents(repo, user_id),
        "sessions": [
            {
                "id": row["id"],
                "device": row.get("device") or "Unknown device",
                "location": "Not recorded",
                "lastActive": _text_iso(row.get("last_used_at") or row.get("created_at")),
                "current": row["id"] == current_session_id,
            }
            for row in sessions
            if not row.get("revoked_at")
        ],
        "preferences": preferences,
        "dataMode": "prototype",
        "generatedAt": iso(datetime.now().astimezone()),
    }


def _filter(items: Iterable[dict[str, Any]], key: str, from_date: date | None, to_date: date | None) -> list[dict[str, Any]]:
    return [item for item in items if _within(item.get(key), from_date, to_date)]


def build_report(
    repo: Repository,
    user: dict[str, Any],
    *,
    from_date: date | None = None,
    to_date: date | None = None,
    report_id: str | None = None,
    version: int = 1,
) -> dict[str, Any]:
    """Build a consolidated, date-filtered report from authorised records."""
    record = build_record(repo, user)

    allergies = _filter(record["allergies"], "dateOfReaction", from_date, to_date)
    measurements = _filter(record["measurements"], "measuredOn", from_date, to_date)
    documents = _filter(record["documents"], "uploadedOn", from_date, to_date)
    screenings = _filter(record["screeningHistory"], "date", from_date, to_date)
    allergy_checks = _filter(record["allergyChecks"], "date", from_date, to_date)
    interaction_checks = _filter(record["interactionChecks"], "date", from_date, to_date)
    duplication_checks = _filter(record["duplicationChecks"], "date", from_date, to_date)
    reviews = _filter(record["reviews"], "requestedOn", from_date, to_date)
    previous = _filter(record["previousMedications"], "endedOn", from_date, to_date)
    conditions = _filter(record["conditions"], "recordedOn", from_date, to_date)

    provenance = repo.list(
        "data_source_provenance",
        order_by="retrieved_at",
        descending=True,
        limit=25,
    )

    sources = sorted(
        {
            row.get("source_name")
            for row in provenance
            if row.get("source_name")
        }
    )
    if not sources:
        sources = ["MEDORA patient record (patient-entered)"]

    prototype = clinical_text("report.prototype_label", user.get("preferred_language") or "en")

    return {
        "reportId": report_id,
        "version": version,
        "generatedAt": iso(datetime.now().astimezone()),
        "period": {
            "from": from_date.isoformat() if from_date else None,
            "to": to_date.isoformat() if to_date else None,
        },
        "language": user.get("preferred_language") or "en",
        "patient": record["patient"],
        "conditions": conditions,
        "allergies": allergies,
        "reactions": [item for item in allergies if item.get("reaction")],
        "medications": record["medications"],
        "previousMedications": previous,
        "measurements": measurements,
        "documents": documents,
        "screeningHistory": screenings,
        "allergyChecks": allergy_checks,
        "interactionChecks": interaction_checks,
        "duplicationChecks": duplication_checks,
        "reviews": reviews,
        "alerts": [item for item in record["alerts"] if not item["resolved"]],
        "pendingAlerts": [item for item in record["alerts"] if not item["resolved"]],
        "counts": {
            "allergies": len(allergies),
            "medications": len(record["medications"]),
            "documents": len(documents),
            "reviews": len(reviews),
            "screenings": len(screenings),
            "allergyChecks": len(allergy_checks),
            "interactionChecks": len(interaction_checks),
            "duplicationChecks": len(duplication_checks),
        },
        "dataSources": [
            {
                "name": name,
                "retrievedAt": None,
                "licence": None,
                "permittedUse": "Patient-authorised clinical record",
            }
            for name in sources
        ],
        "provenance": [
            {
                "source": row.get("source_name"),
                "sourceIdentifier": row.get("source_identifier"),
                "retrievedAt": _text_iso(row.get("retrieved_at")),
                "licence": row.get("licence"),
                "permittedUse": row.get("permitted_use"),
                "termsUrl": row.get("terms_url"),
            }
            for row in provenance
        ],
        "dataClassification": {
            "patientEntered": ["allergies reported by the patient", "medications added by the patient", "symptom screening entries"],
            "imported": ["uploaded documents", "medicine catalogue records"],
            "automated": ["allergy checks", "interaction checks", "duplication checks", "screening classifications"],
            "clinicianConfirmed": [
                item["reaction"] for item in allergies if item.get("professionalConfirmed")
            ]
            + [item["subject"] for item in reviews if item.get("professionalDecision")],
        },
        "verificationStatus": {
            "clinicianConfirmedAllergies": sum(1 for item in allergies if item.get("professionalConfirmed")),
            "unconfirmedAllergies": sum(1 for item in allergies if not item.get("professionalConfirmed")),
            "clinicianReviewedItems": sum(1 for item in reviews if item.get("professionalDecision")),
            "automatedFindingsNotClinicallyConfirmed": len(allergy_checks)
            + len(interaction_checks)
            + len(duplication_checks),
        },
        "notices": [
            prototype["text"],
            "Automated findings are clearly separated from clinician-confirmed information.",
            "Missing information is not filled in: absent results, diagnoses and history remain absent.",
        ],
        "prototypeLabel": prototype,
        "sharedWith": [],
    }
