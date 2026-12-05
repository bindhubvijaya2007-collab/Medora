"""Expert review workflow: patient requests, professional queue and decisions."""

from __future__ import annotations

from datetime import date
from typing import Any

from app.core.authz import (
    is_admin,
    is_verified_professional,
    require_patient_access,
    require_verified_professional,
)
from app.core.errors import Conflict, Forbidden, NotFound
from app.core.ids import date_only, iso, new_id, utcnow
from app.database.repository import Repository
from app.services import audit_service, notification_service, profile_service, record_service


def create(
    repo: Repository,
    user: dict[str, Any],
    payload: dict[str, Any],
    *,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    context = context or {}
    profile_service.require_health_consent(repo, user)
    now = utcnow()
    review = repo.insert(
        "expert_reviews",
        {
            "id": new_id("rev"),
            "patient_id": user["id"],
            "professional_id": None,
            "subject": payload["subject"],
            "component": payload["component"],
            "severity": payload.get("severity") or "moderate",
            "status": "pending",
            "automated_finding": payload.get("automated_finding")
            or (payload.get("findings")[0].get("summary") if payload.get("findings") else None),
            "patient_message": payload.get("patient_message") or payload.get("message"),
            "professional_decision": None,
            "notes": None,
            "source": payload.get("source") or "Patient request",
            "evidence_reviewed": [],
            "assigned_to": None,
            "requested_on": now,
            "completed_on": None,
            "created_at": now,
            "updated_at": now,
        },
    )

    professionals = repo.list(
        "users", filters={"role": "doctor", "professional_verified": True}, limit=50
    ) + repo.list("users", filters={"role": "pharmacist", "professional_verified": True}, limit=50)
    for professional in professionals:
        notification_service.create(
            repo,
            user_id=professional["id"],
            notification_type="review",
            title="New expert review request",
            body=f"{payload['subject']} — a patient review request is waiting in the professional queue.",
            link="/app/professional/reviews",
        )

    audit_service.record(
        repo,
        actor=user,
        action="review.requested",
        target_type="expert_review",
        target_id=review["id"],
        context=context,
        details={"component": payload["component"]},
    )
    return record_service.serialize_review(repo, review)


def queue_for_professional(
    repo: Repository, professional: dict[str, Any], *, include_completed: bool = True
) -> list[dict[str, Any]]:
    require_verified_professional(professional)
    rows = repo.list("expert_reviews", order_by="requested_on", descending=True, limit=200)
    queue: list[dict[str, Any]] = []
    for row in rows:
        if row["status"] == "cancelled":
            continue
        if row.get("assigned_to") and row["assigned_to"] != professional["id"]:
            continue
        if row["status"] == "completed" and not include_completed:
            continue
        patient = repo.get("users", row["patient_id"]) or {}
        queue.append(
            {
                "id": row["id"],
                "patientId": row["patient_id"],
                "patientName": patient.get("full_name"),
                "subject": row.get("subject"),
                "component": row.get("component"),
                "severity": row.get("severity"),
                "status": row.get("status"),
                "requestedOn": date_only(row.get("requested_on")),
                "completedOn": date_only(row.get("completed_on")),
                "automatedFinding": row.get("automated_finding"),
                "patientMessage": row.get("patient_message"),
                "professionalDecision": row.get("professional_decision"),
                "notes": row.get("notes"),
                "source": row.get("source"),
                "assignedTo": row.get("assigned_to"),
                "evidenceReviewed": row.get("evidence_reviewed") or [],
            }
        )
    return queue


def list_for_patient(repo: Repository, user: dict[str, Any]) -> list[dict[str, Any]]:
    rows = repo.list(
        "expert_reviews",
        filters={"patient_id": user["id"]},
        order_by="requested_on",
        descending=True,
        limit=100,
    )
    return [record_service.serialize_review(repo, row) for row in rows]


def get(repo: Repository, review_id: str) -> dict[str, Any]:
    row = repo.get("expert_reviews", review_id)
    if not row:
        raise NotFound()
    return row


def decide(
    repo: Repository,
    professional: dict[str, Any],
    review_id: str,
    payload: dict[str, Any],
    *,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    context = context or {}
    require_verified_professional(professional)
    review = get(repo, review_id)
    if review["status"] == "completed":
        raise Conflict("review.decision_recorded", code="review_already_completed", status_code=409)
    if review.get("assigned_to") and review["assigned_to"] != professional["id"]:
        raise Forbidden(code="review_assigned_to_another_professional")

    now = utcnow()
    updated = repo.update(
        "expert_reviews",
        review_id,
        {
            "professional_id": professional["id"],
            "assigned_to": professional["id"],
            "status": "completed",
            "professional_decision": payload["decision"],
            "notes": payload.get("notes"),
            "evidence_reviewed": payload.get("evidence_reviewed") or [],
            "completed_on": now,
            "updated_at": now,
        },
    )
    notification_service.create(
        repo,
        user_id=review["patient_id"],
        notification_type="review",
        title="Allergy review completed" if review.get("component") == "allergy" else "Expert review completed",
        body=f"{professional['full_name']} recorded a professional decision on: {review['subject']}.",
        link="/app/reviews",
    )
    audit_service.record(
        repo,
        actor=professional,
        action="review.decision.recorded",
        target_type="expert_review",
        target_id=review_id,
        context=context,
        details={"component": review.get("component")},
    )
    return record_service.serialize_review(repo, updated or review)


def assign(
    repo: Repository,
    admin: dict[str, Any],
    review_id: str,
    professional_id: str,
    *,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    if not is_admin(admin):
        raise Forbidden()
    professional = repo.get("users", professional_id)
    if not professional or not is_verified_professional(professional):
        raise NotFound(detail="The selected professional was not found or is not verified.")
    review = get(repo, review_id)
    updated = repo.update(
        "expert_reviews",
        review_id,
        {"assigned_to": professional_id, "status": "in_progress", "updated_at": utcnow()},
    )
    audit_service.record(
        repo,
        actor=admin,
        action="review.assigned",
        target_type="expert_review",
        target_id=review_id,
        context=context or {},
        details={"professionalId": professional_id},
    )
    return record_service.serialize_review(repo, updated or review)


# ------------------------------------------------------- professional patients
def _age(dob_value: Any) -> int | None:
    if not dob_value:
        return None
    try:
        if isinstance(dob_value, date):
            dob = dob_value
        else:
            dob = date.fromisoformat(str(dob_value)[:10])
    except ValueError:
        return None
    today = date.today()
    return today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))


def patients_for_professional(repo: Repository, professional: dict[str, Any]) -> list[dict[str, Any]]:
    require_verified_professional(professional)
    grants = repo.list(
        "patient_access_grants",
        filters={"professional_id": professional["id"], "status": "active"},
        order_by="granted_at",
        descending=True,
        limit=200,
    )
    patients: list[dict[str, Any]] = []
    for grant in grants:
        patient = repo.get("users", grant["patient_id"])
        if not patient or patient.get("role") != "patient":
            continue
        profile = repo.find_one("profiles", user_id=patient["id"]) or {}
        conditions = repo.list(
            "medical_history", filters={"user_id": patient["id"], "status": "active"}, limit=50
        )
        allergies = repo.count("allergy_history", {"user_id": patient["id"]})
        medications = repo.list(
            "medication_records", filters={"user_id": patient["id"], "active": True}, limit=100
        )
        reviews = repo.list("expert_reviews", filters={"patient_id": patient["id"]}, limit=100)
        open_reviews = sum(1 for row in reviews if row["status"] in {"pending", "in_progress"})
        completed = [row for row in reviews if row["status"] == "completed"]
        last_review = max((row.get("completed_on") for row in completed if row.get("completed_on")), default=None)
        patients.append(
            {
                "id": patient["id"],
                "name": patient["full_name"],
                "age": _age(profile.get("date_of_birth")),
                "sex": profile.get("gender") or "Not recorded",
                "conditions": [row["condition_name"] for row in conditions],
                "allergyCount": allergies,
                "medicationCount": len(medications),
                "openFindings": open_reviews,
                "lastReview": date_only(last_review),
                "authorization": "Patient-shared record",
                "sharedAt": iso(grant.get("granted_at")),
            }
        )
    return patients


def patient_record(repo: Repository, professional: dict[str, Any], patient_id: str) -> dict[str, Any]:
    require_verified_professional(professional)
    require_patient_access(repo, professional, patient_id)
    patient = repo.get("users", patient_id)
    if not patient:
        raise NotFound()
    return record_service.build_record(repo, patient)


def all_reviews(repo: Repository, *, limit: int = 200) -> list[dict[str, Any]]:
    rows = repo.list("expert_reviews", order_by="requested_on", descending=True, limit=limit)
    return [
        {
            **record_service.serialize_review(repo, row),
            "patientId": row["patient_id"],
            "patientName": (repo.get("users", row["patient_id"]) or {}).get("full_name"),
        }
        for row in rows
    ]
