"""Persistence of automated results and their explanations.

Every automated clinical result is stored with an explanation record so that
any alert can be reconstructed: what rule/model produced it, which factors
matched, which sources were used, what the uncertainty and limitations were,
and when it ran.
"""

from __future__ import annotations

from typing import Any

from app.core.ids import new_id, utcnow
from app.database.repository import Repository
from app.services import medicine_service


def save(
    repo: Repository,
    *,
    user_id: str,
    prediction_type: str,
    target: str | None,
    result_label: str,
    payload: dict[str, Any],
    rationale: str,
    factors: list[Any],
    sources: list[Any],
    uncertainty: str | None,
    limitations: list[str] | None,
    model_name: str,
) -> dict[str, Any]:
    now = utcnow()
    prediction_id = new_id("prd")
    prediction = repo.insert(
        "predictions",
        {
            "id": prediction_id,
            "user_id": user_id,
            "model_version_id": medicine_service.model_version_id(repo, model_name),
            "prediction_type": prediction_type,
            "target": target,
            "result_label": result_label,
            "payload": payload,
            "created_at": now,
        },
    )
    repo.insert(
        "prediction_explanations",
        {
            "id": new_id("pex"),
            "prediction_id": prediction_id,
            "rationale": rationale,
            "factors": factors,
            "sources": sources,
            "uncertainty": uncertainty,
            "limitations": "; ".join(limitations or []),
            "created_at": now,
        },
    )
    return prediction
