"""Medication duplication detection engine.

Independent from the allergy and interaction engines. Its only question is
whether two products may contain the same active ingredient. It deliberately
does not conclude that duplication is inappropriate: some treatment plans use
the same ingredient in different formulations intentionally, so every finding
recommends professional verification before any change.
"""

from __future__ import annotations

from typing import Any

from app.core.i18n import clinical_text
from app.services.clinical_common import (
    CATEGORY_LABELS,
    PROTOTYPE_NOTICE,
    base_ingredient,
    engine_metadata,
    has_ingredient_data,
    ingredient_names,
    normalise,
)

ENGINE_NAME = "medora-duplication-engine"
ENGINE_VERSION = "1.1.0"

#: Recognised equivalent ingredient names / bases. Used to surface *possible*
#: duplication when terminology differs between sources.
EQUIVALENT_INGREDIENTS: dict[str, set[str]] = {
    "paracetamol": {"paracetamol", "acetaminophen", "acetylamino phenol"},
    "amoxicillin": {"amoxicillin", "amoxycillin"},
    "clavulanate": {"clavulanate", "clavulanic acid"},
    "metformin": {"metformin"},
    "ibuprofen": {"ibuprofen"},
    "aspirin": {"aspirin", "acetylsalicylic acid"},
    "cetirizine": {"cetirizine", "cetirizine dihydrochloride"},
    "omeprazole": {"omeprazole"},
    "amlodipine": {"amlodipine", "amlodipine besylate"},
    "atorvastatin": {"atorvastatin", "atorvastatin calcium"},
    "warfarin": {"warfarin", "warfarin sodium"},
    "diclofenac": {"diclofenac", "diclofenac sodium", "diclofenac potassium"},
    "chlorpheniramine": {"chlorpheniramine", "chlorphenamine"},
}


def _equivalence_group(ingredient: str) -> str:
    key = base_ingredient(ingredient)
    for canonical, members in EQUIVALENT_INGREDIENTS.items():
        if key in {normalise(member) for member in members}:
            return canonical
    return key


def check_duplication(first: dict[str, Any], second: dict[str, Any], *, language: str = "en") -> dict[str, Any]:
    """Compare two products for shared or equivalent active ingredients."""
    first_active = ingredient_names(first, "active")
    second_active = ingredient_names(second, "active")

    shared_exact: list[dict[str, Any]] = []
    shared_possible: list[dict[str, Any]] = []
    missing: list[str] = []

    if not first_active:
        missing.append(f"Active ingredient information is missing for {first.get('brand') or first.get('name')}.")
    if not second_active:
        missing.append(f"Active ingredient information is missing for {second.get('brand') or second.get('name')}.")

    if first_active and second_active:
        for ingredient in first_active:
            for other in second_active:
                if normalise(ingredient) == normalise(other):
                    shared_exact.append(
                        {
                            "ingredient": ingredient,
                            "matchType": "exact",
                            "firstIngredient": ingredient,
                            "secondIngredient": other,
                        }
                    )
                elif _equivalence_group(ingredient) == _equivalence_group(other):
                    shared_possible.append(
                        {
                            "ingredient": _equivalence_group(ingredient),
                            "matchType": "equivalent_name",
                            "firstIngredient": ingredient,
                            "secondIngredient": other,
                            "note": (
                                f"'{ingredient}' and '{other}' refer to the same active substance "
                                "under different naming conventions; confirm with the product label."
                            ),
                        }
                    )

    category = "insufficient" if missing else "confirmed" if shared_exact else "possible" if shared_possible else "none"

    strengths_differ = bool(
        first.get("strength") and second.get("strength") and first.get("strength") != second.get("strength")
    )
    formulations_differ = bool(
        first.get("form") and second.get("form") and normalise(first.get("form")) != normalise(second.get("form"))
    )

    shared = shared_exact or shared_possible
    is_demo = first.get("source") == "demo_catalogue" or second.get("source") == "demo_catalogue"

    explanation_parts: list[str] = []
    if category == "insufficient":
        explanation_parts.append(
            "Product information is incomplete, so MEDORA cannot confirm whether these products share an active ingredient."
        )
    elif category == "none":
        explanation_parts.append(
            "No shared active ingredient was identified between these two products in the available catalogue data. "
            "This does not prove that taking them together is appropriate."
        )
    else:
        names = ", ".join(sorted({item["ingredient"] for item in shared}))
        explanation_parts.append(
            f"Both products appear to contain {names}. "
            + (
                "The strength differs between the products. "
                if strengths_differ
                else "The recorded strengths are the same. "
            )
            + (
                "The formulations differ, so the amount taken per dose may not be directly comparable. "
                if formulations_differ
                else ""
            )
            + "This may mean the total exposure to that ingredient is higher than intended. "
            "Some treatment plans intentionally combine formulations, so a doctor or pharmacist should verify this before any change."
        )

    recommendation = (
        "Show both product packs to a doctor or pharmacist and ask them to confirm whether the combined "
        "ingredient exposure is appropriate for you. Do not stop or change either medicine based only on this result."
    )

    title = CATEGORY_LABELS[category]
    no_guarantee = clinical_text("medicine.no_guarantee", language)

    return {
        "checkedAt": None,
        "engine": engine_metadata(ENGINE_NAME, ENGINE_VERSION),
        "first": {
            "id": first.get("id"),
            "name": first.get("name"),
            "brand": first.get("brand"),
            "strength": first.get("strength"),
            "form": first.get("form"),
            "activeIngredients": first_active,
            "source": first.get("source"),
        },
        "second": {
            "id": second.get("id"),
            "name": second.get("name"),
            "brand": second.get("brand"),
            "strength": second.get("strength"),
            "form": second.get("form"),
            "activeIngredients": second_active,
            "source": second.get("source"),
        },
        "category": category,
        "title": title,
        "summary": " ".join(explanation_parts),
        "shared": [item["ingredient"] for item in shared_exact],
        "sharedPossible": shared_possible,
        "sharedDetail": shared,
        "strengthsDiffer": strengths_differ,
        "formulationsDiffer": formulations_differ,
        "missingInformation": missing,
        "explanation": " ".join(explanation_parts),
        "recommendation": recommendation,
        "requiresProfessionalReview": category in {"confirmed", "possible", "insufficient"},
        "evidence": {
            "source": "MEDORA medicine catalogue ingredient records",
            "verificationStatus": "demo_only" if is_demo else "source_linked",
            "isDemo": is_demo,
            "checkedFields": ["active ingredient names", "strength", "formulation"],
        },
        "uncertainty": (
            "Ingredient names can differ between manufacturers and sources, and product information may be "
            "incomplete or outdated. Only the product label and a pharmacist can confirm exact composition."
        ),
        "limitations": [
            "Does not assess whether duplication is clinically inappropriate.",
            "Does not calculate a cumulative daily dose or recommend a dose change.",
            "Relies on the ingredient data available for each product.",
        ],
        "sources": ["MEDORA medicine catalogue", "DailyMed product labelling (where ingested)", "RxNorm ingredient identifiers (where ingested)"],
        "noGuarantee": no_guarantee,
        "prototypeNotice": PROTOTYPE_NOTICE,
    }
