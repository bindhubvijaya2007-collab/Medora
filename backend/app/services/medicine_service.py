"""Medicine catalogue access and normalisation.

Records always keep their source, source identifier, retrieval date and
completeness so a result can be traced to permitted data.
"""

from __future__ import annotations

from typing import Any

from app.core.errors import NotFound
from app.core.ids import date_only, iso
from app.database.repository import Repository


def _ingredient_payload(ingredients: list[dict[str, Any]], role: str) -> list[dict[str, Any]]:
    return [
        {
            "id": item["id"],
            "name": item.get("canonical_name"),
            "role": item.get("role"),
            "strength": (
                f"{item.get('strengthValue')} {item.get('strengthUnit')}".strip()
                if item.get("strengthValue") is not None
                else None
            ),
            "rxcui": item.get("rxcui"),
            "unii": item.get("unii"),
            "snomedCode": item.get("snomed_code"),
            "umlsCui": item.get("umls_cui"),
            "ingredientClass": item.get("ingredient_class"),
        }
        for item in ingredients
        if item.get("role") == role
    ]


def serialize_medicine(
    repo: Repository,
    row: dict[str, Any],
    *,
    ingredients: list[dict[str, Any]] | None = None,
    include_provenance: bool = False,
) -> dict[str, Any]:
    if ingredients is None:
        ingredients = repo.medicine_ingredients([row["id"]]).get(row["id"], [])
    active = [item.get("canonical_name") for item in ingredients if item.get("role") == "active"]
    inactive = [item.get("canonical_name") for item in ingredients if item.get("role") == "inactive"]
    warnings = row.get("label_warnings") or {}
    warning_text: list[str] = []
    if isinstance(warnings, dict):
        for key in ("warnings", "boxedWarning", "precautions"):
            value = warnings.get(key)
            if isinstance(value, list):
                warning_text.extend(str(item) for item in value)
            elif value:
                warning_text.append(str(value))
    elif isinstance(warnings, list):
        warning_text = [str(item) for item in warnings]

    completeness = row.get("data_completeness") or "complete"
    if not active:
        completeness = "ingredients_missing"

    payload: dict[str, Any] = {
        "id": row["id"],
        "name": row["name"],
        "brand": row.get("brand"),
        "strength": row.get("strength"),
        "form": row.get("form"),
        "manufacturer": row.get("manufacturer"),
        "activeIngredients": active,
        "inactiveIngredients": inactive,
        "localNames": row.get("local_names") or {},
        "source": row.get("source"),
        "sourceId": row.get("source_id"),
        "rxnormCui": row.get("rxnorm_cui"),
        "updatedAt": date_only(row.get("updated_at")),
        "retrievedAt": iso(row.get("retrieved_at")),
        "prescriptionOnly": row.get("prescription_only"),
        "dataCompleteness": completeness,
        "incompleteData": completeness in {"partial", "ingredients_missing"},
        "warnings": warning_text,
        "ingredients": _ingredient_payload(ingredients, "active") + _ingredient_payload(ingredients, "inactive"),
    }
    if include_provenance and row.get("provenance_id"):
        provenance = repo.get("data_source_provenance", row["provenance_id"])
        if provenance:
            payload["provenance"] = {
                "source": provenance.get("source_name"),
                "sourceUrl": provenance.get("source_url"),
                "sourceIdentifier": provenance.get("source_identifier"),
                "retrievedAt": iso(provenance.get("retrieved_at")),
                "licence": provenance.get("licence"),
                "permittedUse": provenance.get("permitted_use"),
                "termsUrl": provenance.get("terms_url"),
            }
    return payload


def search(repo: Repository, query: str, *, limit: int = 25) -> list[dict[str, Any]]:
    rows = repo.search_medicines(query, limit=limit)
    ingredient_map = repo.medicine_ingredients([row["id"] for row in rows])
    return [
        serialize_medicine(repo, row, ingredients=ingredient_map.get(row["id"], []))
        for row in rows
    ]


def list_catalogue(
    repo: Repository, *, limit: int = 100, offset: int = 0, query: str | None = None
) -> dict[str, Any]:
    if query:
        rows = repo.search_medicines(query, limit=limit)
        total = len(rows)
    else:
        rows = repo.list(
            "medicines",
            filters={"is_active": True},
            order_by="brand",
            descending=False,
            limit=limit,
            offset=offset,
        )
        total = repo.count("medicines", {"is_active": True})
    ingredient_map = repo.medicine_ingredients([row["id"] for row in rows])
    return {
        "items": [
            serialize_medicine(repo, row, ingredients=ingredient_map.get(row["id"], []))
            for row in rows
        ],
        "total": total,
        "limit": limit,
        "offset": offset,
        "hasMore": offset + len(rows) < total,
    }


def get(repo: Repository, medicine_id: str) -> dict[str, Any]:
    row = repo.get("medicines", medicine_id)
    if not row or row.get("is_active") is False:
        raise NotFound(detail="The requested medicine is not in the catalogue.")
    return serialize_medicine(repo, row, include_provenance=True)


def get_row(repo: Repository, medicine_id: str) -> dict[str, Any]:
    row = repo.get("medicines", medicine_id)
    if not row or row.get("is_active") is False:
        raise NotFound(detail="The requested medicine is not in the catalogue.")
    return row


def ingredients_payload(repo: Repository, medicine_id: str) -> dict[str, Any]:
    row = get_row(repo, medicine_id)
    ingredients = repo.medicine_ingredients([medicine_id]).get(medicine_id, [])
    payload = serialize_medicine(repo, row, ingredients=ingredients, include_provenance=True)
    active = _ingredient_payload(ingredients, "active")
    inactive = _ingredient_payload(ingredients, "inactive")
    return {
        "medicineId": medicine_id,
        "active": active,
        "inactive": inactive,
        "incomplete": not active or not inactive,
        "completeness": payload["dataCompleteness"],
        "source": row.get("source"),
        "sourceId": row.get("source_id"),
        "retrievedAt": iso(row.get("retrieved_at")),
        "updatedAt": date_only(row.get("updated_at")),
        "provenance": payload.get("provenance"),
        "notice": (
            "Inactive ingredient data can be incomplete in source labelling. Missing data is reported, not invented."
            if not inactive
            else None
        ),
    }


def load_interaction_evidence(repo: Repository) -> list[dict[str, Any]]:
    """Flatten interaction records and their evidence into engine input rows."""
    interactions = repo.list("drug_interactions", order_by="severity", descending=True, limit=1000)
    evidence_rows = repo.list("interaction_evidence", limit=5000)
    ingredient_map = {row["id"]: row for row in repo.list("ingredients", limit=5000)}

    by_interaction: dict[str, list[dict[str, Any]]] = {}
    for evidence in evidence_rows:
        by_interaction.setdefault(evidence["interaction_id"], []).append(evidence)

    records: list[dict[str, Any]] = []
    for interaction in interactions:
        evidence_list = by_interaction.get(interaction["id"]) or [None]
        for evidence in evidence_list:
            a = ingredient_map.get((evidence or {}).get("ingredient_a_id"))
            b = ingredient_map.get((evidence or {}).get("ingredient_b_id"))
            records.append(
                {
                    "id": interaction["id"],
                    "interactionCode": interaction.get("interaction_code"),
                    "ingredients": [
                        (a or {}).get("canonical_name"),
                        (b or {}).get("canonical_name"),
                    ]
                    if a and b
                    else [],
                    "severity": interaction.get("severity"),
                    "description": interaction.get("description"),
                    "explanation": interaction.get("explanation"),
                    "effects": interaction.get("effects"),
                    "source": interaction.get("source"),
                    "sourceIdentifier": interaction.get("source_identifier"),
                    "evidenceLevel": interaction.get("evidence_level"),
                    "lastVerifiedAt": date_only(interaction.get("last_verified_at")),
                    "clinicalReviewStatus": interaction.get("clinical_review_status"),
                    "permittedUse": interaction.get("permitted_use"),
                    "isDemo": bool(interaction.get("is_demo")),
                    "limitations": interaction.get("limitations"),
                    "referenceUrl": (evidence or {}).get("reference_url"),
                }
            )
    return records


def model_version_id(repo: Repository, name: str) -> str | None:
    row = repo.find_one("model_versions", name=name, status="active")
    return row["id"] if row else None
