"""Drug-interaction orchestration (independent of allergy and duplication)."""

from __future__ import annotations

from typing import Any

from app.core.config import settings
from app.core.errors import NotFound
from app.core.ids import iso, utcnow
from app.database.repository import Repository
from app.services import (
    audit_service,
    interaction_engine,
    medicine_service,
    notification_service,
    prediction_service,
    profile_service,
)


def check(
    repo: Repository,
    user: dict[str, Any],
    medicine_ids: list[str],
    *,
    language: str = "en",
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    context = context or {}
    profile_service.require_health_consent(repo, user)

    # Preserve order, drop duplicates.
    ordered: list[str] = []
    for medicine_id in medicine_ids:
        if medicine_id not in ordered:
            ordered.append(medicine_id)

    missing = [medicine_id for medicine_id in ordered if not repo.get("medicines", medicine_id)]
    if missing:
        raise NotFound(detail="One or more selected medicines are not in the catalogue.")

    rows = [medicine_service.get_row(repo, medicine_id) for medicine_id in ordered]
    ingredient_map = repo.medicine_ingredients(ordered)
    medicines = [
        medicine_service.serialize_medicine(repo, row, ingredients=ingredient_map.get(row["id"], []))
        for row in rows
    ]

    evidence = medicine_service.load_interaction_evidence(repo)
    result = interaction_engine.check_interactions(
        medicines,
        evidence,
        language=language,
        allow_unverified_evidence=settings.allow_unverified_evidence,
    )
    result["checkedAt"] = iso(utcnow())

    medicine_names = [item.get("brand") or item.get("name") for item in medicines]
    prediction_service.save(
        repo,
        user_id=user["id"],
        prediction_type="interaction_check",
        target=",".join(ordered),
        result_label=result["overall"],
        payload={
            "medicineIds": ordered,
            "medicineNames": medicine_names,
            "overall": result["overall"],
            "findingCount": len(result["findings"]),
            "summary": result["summary"],
        },
        rationale=result["summary"],
        factors=[
            {
                "interactionId": finding["id"],
                "ingredients": finding["ingredients"],
                "severity": finding["severity"],
            }
            for finding in result["findings"]
        ],
        sources=result["sources"],
        uncertainty=result["uncertainty"],
        limitations=result["limitations"],
        model_name=interaction_engine.ENGINE_NAME,
    )

    if result["overall"] == "serious":
        notification_service.create(
            repo,
            user_id=user["id"],
            notification_type="interaction",
            title="Serious potential interaction identified",
            body=interaction_engine.SERIOUS_WARNING,
            link="/app/interactions",
        )
    elif result["overall"] == "insufficient":
        notification_service.create(
            repo,
            user_id=user["id"],
            notification_type="interaction",
            title="Interaction check could not be completed for every medicine",
            body=(
                "Some selected products have incomplete ingredient information. Do not assume the "
                "combination is safe; ask a pharmacist to review it."
            ),
            link="/app/interactions",
        )

    audit_service.record(
        repo,
        actor=user,
        action="interaction_check.completed",
        target_type="medication_list",
        target_id=None,
        context=context,
        details={
            "overall": result["overall"],
            "findingCount": len(result["findings"]),
            "engine": interaction_engine.ENGINE_VERSION,
            "evidenceMode": result["evidenceMode"],
        },
    )

    return {
        **result,
        "medicines": medicines,
        "disclaimer": (
            "This automated check cannot assess your full clinical situation. Never change a "
            "prescribed medicine based only on this result."
        ),
        "careSettingNotice": (
            "If a serious interaction is identified, contact your doctor or pharmacist promptly. "
            "Only an authorised healthcare professional can confirm a revised schedule."
        ),
        "dataMode": "prototype",
    }
