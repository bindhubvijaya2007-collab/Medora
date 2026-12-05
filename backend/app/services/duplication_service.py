"""Medication duplication orchestration (independent of other engines)."""

from __future__ import annotations

from typing import Any

from app.core.errors import ValidationFailure
from app.core.ids import iso, utcnow
from app.database.repository import Repository
from app.services import (
    audit_service,
    duplication_engine,
    medicine_service,
    notification_service,
    prediction_service,
    profile_service,
)


def check(
    repo: Repository,
    user: dict[str, Any],
    first_id: str,
    second_id: str,
    *,
    language: str = "en",
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    context = context or {}
    profile_service.require_health_consent(repo, user)
    if first_id == second_id:
        raise ValidationFailure(details=[{"field": "secondId", "message": "Select two different products to compare."}])

    first_row = medicine_service.get_row(repo, first_id)
    second_row = medicine_service.get_row(repo, second_id)
    ingredient_map = repo.medicine_ingredients([first_id, second_id])
    first = medicine_service.serialize_medicine(repo, first_row, ingredients=ingredient_map.get(first_id, []))
    second = medicine_service.serialize_medicine(repo, second_row, ingredients=ingredient_map.get(second_id, []))

    result = duplication_engine.check_duplication(first, second, language=language)
    result["checkedAt"] = iso(utcnow())

    repo.insert(
        "medication_duplication_checks",
        {
            "id": f"dpc-{utcnow().strftime('%Y%m%d%H%M%S%f')}",
            "user_id": user["id"],
            "first_medicine_id": first_id,
            "second_medicine_id": second_id,
            "category": result["category"],
            "shared_ingredients": {
                "firstBrand": first.get("brand") or first.get("name"),
                "secondBrand": second.get("brand") or second.get("name"),
                "shared": [item["ingredient"] for item in result["sharedDetail"]],
            },
            "strengths_differ": result["strengthsDiffer"],
            "explanation": result["explanation"],
            "source": result["evidence"]["source"],
            "requires_review": result["requiresProfessionalReview"],
            "created_at": utcnow(),
        },
    )

    prediction_service.save(
        repo,
        user_id=user["id"],
        prediction_type="duplication_check",
        target=f"{first.get('brand')} / {second.get('brand')}",
        result_label=result["category"],
        payload={
            "firstId": first_id,
            "secondId": second_id,
            "category": result["category"],
            "shared": result["shared"],
        },
        rationale=result["explanation"],
        factors=result["sharedDetail"],
        sources=result["sources"],
        uncertainty=result["uncertainty"],
        limitations=result["limitations"],
        model_name=duplication_engine.ENGINE_NAME,
    )

    if result["category"] == "confirmed":
        notification_service.create(
            repo,
            user_id=user["id"],
            notification_type="duplication",
            title="Possible medication duplication",
            body=(
                f"{first.get('brand') or first.get('name')} and {second.get('brand') or second.get('name')} "
                f"both appear to contain {', '.join(result['shared'])}. Ask a pharmacist to confirm the "
                "combined exposure before taking both."
            ),
            link="/app/duplication",
        )

    audit_service.record(
        repo,
        actor=user,
        action="duplication_check.completed",
        target_type="medicine_pair",
        target_id=None,
        context=context,
        details={"category": result["category"], "shared": result["shared"], "engine": duplication_engine.ENGINE_VERSION},
    )

    return {
        **result,
        "first": first,
        "second": second,
        "source": result["evidence"]["source"],
        "dataMode": "prototype",
    }
