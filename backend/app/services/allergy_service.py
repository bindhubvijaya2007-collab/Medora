"""Allergy-check orchestration: consent, data, engine, persistence, escalation."""

from __future__ import annotations

from typing import Any

from app.core.ids import iso, utcnow
from app.database.repository import Repository
from app.services import (
    allergy_engine,
    audit_service,
    medicine_service,
    notification_service,
    prediction_service,
    profile_service,
    record_service,
)


def check(
    repo: Repository,
    user: dict[str, Any],
    medicine_id: str,
    *,
    allergy_payload: list[dict[str, Any]] | None = None,
    language: str = "en",
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    context = context or {}
    profile_service.require_health_consent(repo, user)
    medicine_row = medicine_service.get_row(repo, medicine_id)
    medicine = medicine_service.serialize_medicine(repo, medicine_row)

    stored_allergies = repo.list(
        "allergy_history",
        filters={"user_id": user["id"]},
        order_by="created_at",
        descending=True,
        limit=100,
    )
    if stored_allergies:
        allergies = [record_service.serialize_allergy(repo, row) for row in stored_allergies]
        allergy_source = "patient_record"
    elif allergy_payload:
        allergies = allergy_payload
        allergy_source = "client_supplied_for_this_check"
    else:
        allergies = []
        allergy_source = "no_allergy_history"

    result = allergy_engine.check_allergy(medicine, allergies, language=language)
    result["checkedAt"] = iso(utcnow())
    result["allergySource"] = allergy_source
    result["medicine"] = {
        "id": medicine["id"],
        "name": medicine["name"],
        "brand": medicine["brand"],
        "strength": medicine["strength"],
        "form": medicine["form"],
        "activeIngredients": medicine["activeIngredients"],
        "inactiveIngredients": medicine["inactiveIngredients"],
        "source": medicine["source"],
        "dataCompleteness": medicine["dataCompleteness"],
    }

    prediction_service.save(
        repo,
        user_id=user["id"],
        prediction_type="allergy_check",
        target=medicine.get("brand") or medicine.get("name"),
        result_label=result["category"],
        payload={"medicineId": medicine["id"], "medicineName": medicine.get("brand"), "result": result},
        rationale=result["body"],
        factors=result["matches"] + result["crossReactivity"],
        sources=result["sources"],
        uncertainty=result["uncertainty"],
        limitations=result["limitations"],
        model_name=allergy_engine.ENGINE_NAME,
    )

    if result["category"] == "known_conflict":
        notification_service.create(
            repo,
            user_id=user["id"],
            notification_type="allergy",
            title="Recorded allergy conflict identified",
            body=(
                f"A recorded allergy matches an ingredient in {medicine.get('brand') or medicine.get('name')}. "
                "Speak to a doctor or pharmacist before taking it."
            ),
            link="/app/medicine-checker",
        )

    audit_service.record(
        repo,
        actor=user,
        action="allergy_check.completed",
        target_type="medicine",
        target_id=medicine["id"],
        context=context,
        details={"category": result["category"], "allergySource": allergy_source, "engine": allergy_engine.ENGINE_VERSION},
    )

    return {
        "medicine": medicine,
        "result": result,
        "dataMode": "prototype",
        "notice": result["prototypeNotice"],
    }
