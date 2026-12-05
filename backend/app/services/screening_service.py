"""Symptom-screening orchestration with consent, storage and escalation."""

from __future__ import annotations

from typing import Any

from app.core.errors import NotFound
from app.core.ids import iso, new_id, utcnow
from app.database.repository import Repository
from app.services import (
    audit_service,
    notification_service,
    prediction_service,
    profile_service,
    record_service,
    screening_engine,
)


def run(
    repo: Repository,
    user: dict[str, Any],
    payload: dict[str, Any],
    *,
    language: str = "en",
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    context = context or {}
    health_consent = profile_service.require_health_consent(repo, user)

    result = screening_engine.screen_symptoms(payload, language=language)
    now = utcnow()
    result["generatedAt"] = iso(now)

    screening_row = repo.insert(
        "health_screenings",
        {
            "id": new_id("scr"),
            "user_id": user["id"],
            "symptoms": result["reportedSymptoms"],
            "duration_text": result["duration"],
            "duration_days": result["durationDays"],
            "severity": result["severity"],
            "history": result["history"],
            "area": ", ".join(result["areas"]),
            "level": result["level"],
            "criteria_version": screening_engine.CRITERIA_VERSION,
            "result": result,
            "consent_record_id": (health_consent or {}).get("id"),
            "created_at": now,
        },
    )

    prediction_service.save(
        repo,
        user_id=user["id"],
        prediction_type="screening",
        target="symptom_screening",
        result_label=result["level"],
        payload={
            "screeningId": screening_row["id"],
            "level": result["level"],
            "areas": result["areas"],
            "criteriaVersion": result["criteriaVersion"],
            "nextStep": result["nextStep"],
        },
        rationale=" ".join(result["rationale"]),
        factors=result["criteriaUsed"],
        sources=result["sources"],
        uncertainty=result["uncertainty"],
        limitations=result["limitations"],
        model_name=screening_engine.ENGINE_NAME,
    )

    if result["level"] == "urgent":
        notification_service.create(
            repo,
            user_id=user["id"],
            notification_type="screening",
            title="Urgent screening result recorded",
            body=result["emergencyGuidance"]["text"],
            link="/app/screening",
        )
    elif result["level"] == "high":
        notification_service.create(
            repo,
            user_id=user["id"],
            notification_type="screening",
            title="Screening recommends a same-day medical assessment",
            body=result["nextStep"],
            link="/app/screening",
        )

    audit_service.record(
        repo,
        actor=user,
        action="screening.completed",
        target_type="health_screening",
        target_id=screening_row["id"],
        context=context,
        details={"level": result["level"], "criteriaVersion": result["criteriaVersion"]},
    )

    return {**result, "screeningId": screening_row["id"], "dataMode": "prototype"}


def history(repo: Repository, user: dict[str, Any]) -> list[dict[str, Any]]:
    rows = repo.list(
        "health_screenings",
        filters={"user_id": user["id"]},
        order_by="created_at",
        descending=True,
        limit=100,
    )
    return [
        {
            "id": row["id"],
            "date": record_service._text_date(row.get("created_at")),
            "symptoms": (row.get("result") or {}).get("reportedSymptoms") or row.get("symptoms") or [],
            "duration": row.get("duration_text") or "",
            "severity": row.get("severity") or "",
            "result": row.get("level"),
            "areas": (row.get("result") or {}).get("areas") or [],
            "nextStep": (row.get("result") or {}).get("nextStep") or "",
            "professionalAssessmentAdvised": bool(
                (row.get("result") or {}).get("professionalAssessmentAdvised")
            ),
            "criteriaVersion": row.get("criteria_version"),
        }
        for row in rows
    ]


def get(repo: Repository, user: dict[str, Any], screening_id: str) -> dict[str, Any]:
    row = repo.get("health_screenings", screening_id)
    if not row or row["user_id"] != user["id"]:
        raise NotFound()
    return row.get("result") or {}
