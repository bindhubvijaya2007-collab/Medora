"""Allergy and ingredient matching engine (rule-based, versioned).

Workflow implemented by :func:`check_allergy`:

1. Retrieve the patient's recorded allergies (passed in by the service layer).
2. Retrieve the requested medicine and its available ingredients.
3. Standardise ingredient terminology (normalised names, SNOMED/UMLS codes).
4. Compare medicine ingredients with recorded allergies.
5. Evaluate supported class-level relationships (cross-reactivity rules).
6. Identify missing or uncertain information.
7. Classify the finding into one of four categories.
8. Generate a traceable explanation with evidence and sources.
9. Return the result for persistence by the service layer.

The engine never diagnoses a new allergy and never states that a medicine is
safe. Category ``no_match`` explicitly means "no match in the recorded
history", not "safe".
"""

from __future__ import annotations

from typing import Any

from app.core.i18n import clinical_text
from app.services.clinical_common import (
    CATEGORY_LABELS,
    PROTOTYPE_NOTICE,
    base_ingredient,
    engine_metadata,
    evidence_block,
    has_ingredient_data,
    ingredient_names,
    normalise,
)

ENGINE_NAME = "medora-allergy-engine"
ENGINE_VERSION = "1.2.0"

#: Class-level cross-reactivity rules. These are transparent, inspectable rules
#: and are explicitly marked as pending clinical review. They are not a
#: substitute for an allergist's assessment.
CROSS_REACTIVITY_RULES: list[dict[str, Any]] = [
    {
        "id": "xr-penicillin",
        "label": "Penicillin class antibiotics",
        "members": [
            "penicillin",
            "amoxicillin",
            "ampicillin",
            "clavulanate",
            "clavulanic acid",
            "piperacillin",
            "flucloxacillin",
            "benzylpenicillin",
            "phenoxymethylpenicillin",
        ],
        "note": (
            "Amoxicillin and other penicillins share a beta-lactam structure. A recorded "
            "penicillin allergy is clinically relevant to related beta-lactam antibiotics "
            "and requires professional assessment."
        ),
        "reviewStatus": "pending_clinical_review",
        "source": "MEDORA beta-lactam cross-reactivity rule (pending clinical review)",
    },
    {
        "id": "xr-nsaid",
        "label": "NSAIDs",
        "members": ["ibuprofen", "aspirin", "diclofenac", "naproxen", "mefenamic acid", "ketorolac"],
        "note": (
            "NSAIDs can share gastrointestinal and hypersensitivity risks. A reaction to one "
            "NSAID does not automatically apply to every NSAID, but review is advised."
        ),
        "reviewStatus": "pending_clinical_review",
        "source": "MEDORA NSAID class rule (pending clinical review)",
    },
    {
        "id": "xr-sulfonamide",
        "label": "Sulfonamide antibiotics",
        "members": ["sulfamethoxazole", "sulfasalazine", "sulfadiazine", "co-trimoxazole"],
        "note": (
            "Sulfonamide antibiotics share a structural class; cross-reactivity is possible "
            "and needs professional assessment."
        ),
        "reviewStatus": "pending_clinical_review",
        "source": "MEDORA sulfonamide class rule (pending clinical review)",
    },
    {
        "id": "xr-cephalosporin",
        "label": "Cephalosporin antibiotics",
        "members": ["cephalexin", "cefixime", "ceftriaxone", "cefuroxime", "cefazolin"],
        "note": (
            "Cephalosporins are beta-lactam antibiotics. A documented penicillin reaction may "
            "be relevant, but cross-reactivity is not automatic and must be assessed by a "
            "qualified professional."
        ),
        "reviewStatus": "pending_clinical_review",
        "source": "MEDORA beta-lactam class rule (pending clinical review)",
    },
    {
        "id": "xr-antihistamine",
        "label": "Sedating antihistamines",
        "members": ["cetirizine", "chlorpheniramine", "diphenhydramine", "loratadine", "fexofenadine"],
        "note": (
            "Antihistamines can have additive sedative effects. This is mainly a duplication "
            "and interaction concern rather than an allergy."
        ),
        "reviewStatus": "pending_clinical_review",
        "source": "MEDORA antihistamine class rule (pending clinical review)",
    },
]


def cross_reactivity_rules_for(ingredient: str) -> list[dict[str, Any]]:
    target = normalise(ingredient)
    return [rule for rule in CROSS_REACTIVITY_RULES if target in {normalise(m) for m in rule["members"]}]


def recorded_terms(allergy: dict[str, Any]) -> list[tuple[str, str]]:
    """Every term the patient recorded for an allergy, with the field it came from.

    The allergy form records an allergen and, optionally, the medicine or
    substance involved. Patients often put the brand in one field and the active
    ingredient in the other, so both are compared with the product ingredients.
    """
    terms: list[tuple[str, str]] = []
    for field, key in (("allergen", "allergen"), ("medicineOrSubstance", "medicineOrSubstance")):
        value = (allergy.get(key) or "").strip()
        if value and all(normalise(value) != normalise(term) for term, _ in terms):
            terms.append((value, field))
    return terms


def term_matches_ingredient(term: str, ingredient: str) -> bool:
    """Compare one recorded term with one ingredient name.

    Tolerates strengths, brand or pack wording and parenthetical notes
    ("Paracetamol 650 mg", "Dolo 650 (paracetamol)") and common salt forms via
    :func:`base_ingredient`. Matching is deliberately forgiving in the warning
    direction: a false match asks for professional review, while a missed match
    would hide a recorded allergy.
    """
    recorded = normalise(term)
    candidate = normalise(ingredient)
    if not recorded or not candidate:
        return False
    if recorded == candidate or base_ingredient(recorded) == base_ingredient(candidate):
        return True
    recorded_words = set(base_ingredient(recorded).replace("/", " ").replace("-", " ").split())
    candidate_words = set(base_ingredient(candidate).replace("/", " ").replace("-", " ").split())
    if candidate_words and candidate_words <= recorded_words:
        return True
    return len(candidate_words) == 1 and len(candidate) >= 4 and candidate in recorded


def _first_match(
    terms: list[tuple[str, str]], ingredients: list[str]
) -> tuple[str | None, str | None, str | None]:
    for term, field in terms:
        for ingredient in ingredients:
            if term_matches_ingredient(term, ingredient):
                return ingredient, term, field
    return None, None, None


def _allergy_out(allergy: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": allergy.get("id"),
        "allergen": allergy.get("allergen"),
        "type": allergy.get("type") or allergy.get("allergy_type") or "known",
        "severity": allergy.get("severity") or "unknown",
        "reaction": allergy.get("reaction"),
        "professionalConfirmed": bool(
            allergy.get("professionalConfirmed", allergy.get("professional_confirmed", False))
        ),
        "medicineOrSubstance": allergy.get("medicineOrSubstance") or allergy.get("medicine_or_substance"),
        "snomedCode": allergy.get("snomedCode") or allergy.get("snomed_code"),
        "umlsCui": allergy.get("umlsCui") or allergy.get("umls_cui"),
    }


def check_allergy(
    medicine: dict[str, Any],
    allergies: list[dict[str, Any]],
    *,
    language: str = "en",
) -> dict[str, Any]:
    """Compare one medicine against the patient's recorded allergy history."""
    active = ingredient_names(medicine, "active")
    inactive = ingredient_names(medicine, "inactive")
    recorded = [_allergy_out(item) for item in allergies if item.get("allergen")]

    matches: list[dict[str, Any]] = []
    cross_reactivity: list[dict[str, Any]] = []
    checked: list[dict[str, Any]] = []

    if not has_ingredient_data(medicine):
        category = "insufficient"
        title = CATEGORY_LABELS["insufficient"]
        body = (
            "This product's active ingredient information is missing or incomplete, so MEDORA "
            "cannot compare it with your recorded allergies. Ask a pharmacist to check the "
            "product before you take it."
        )
        missing = ["Active ingredient data is missing for this product."]
    else:
        missing = []
        for allergy in recorded:
            allergen = allergy["allergen"]
            terms = recorded_terms(allergy)
            direct, matched_term, matched_field = _first_match(terms, active)
            if direct is None:
                direct, matched_term, matched_field = _first_match(terms, inactive)

            if direct is not None:
                subject = "recorded allergy" if matched_field == "allergen" else "recorded substance"
                matches.append(
                    {
                        "allergy": allergy,
                        "ingredient": direct,
                        "matchedTerm": matched_term,
                        "matchedField": matched_field,
                        "confirmed": allergy["professionalConfirmed"],
                        "matchType": "exact_ingredient",
                        "evidence": evidence_block(
                            source="Ingredient list supplied for this product",
                            source_identifier=medicine.get("sourceId") or medicine.get("source_id"),
                            clinical_review_status="approved" if medicine.get("source") != "demo_catalogue" else "demo_only",
                            permitted_use="Ingredient identification only",
                            is_demo=medicine.get("source") == "demo_catalogue",
                        ),
                        "explanation": (
                            f"The {subject} '{matched_term}' matches the ingredient "
                            f"'{direct}' listed for this product."
                        ),
                    }
                )
                continue

            # Terminology equivalence via SNOMED CT / UMLS codes when both sides have codes.
            code_match: str | None = None
            if allergy.get("snomedCode") or allergy.get("umlsCui"):
                for item in (medicine.get("ingredients") or []):
                    if allergy.get("snomedCode") and item.get("snomedCode") == allergy["snomedCode"]:
                        code_match = item.get("name")
                    if allergy.get("umlsCui") and item.get("umlsCui") == allergy["umlsCui"]:
                        code_match = item.get("name")
            if code_match:
                matches.append(
                    {
                        "allergy": allergy,
                        "ingredient": code_match,
                        "confirmed": allergy["professionalConfirmed"],
                        "matchType": "terminology_code",
                        "evidence": evidence_block(
                            source="SNOMED CT / UMLS concept mapping",
                            source_identifier=allergy.get("snomedCode") or allergy.get("umlsCui"),
                            clinical_review_status="pending_review",
                            permitted_use="Terminology standardisation",
                        ),
                        "explanation": (
                            f"The recorded allergy code matches the standardised concept for "
                            f"'{code_match}' in this product."
                        ),
                    }
                )
                continue

            # Class-level cross reactivity, for any term the patient recorded.
            rules: dict[str, dict[str, Any]] = {}
            for term, _field in terms:
                for rule in cross_reactivity_rules_for(term):
                    rules.setdefault(rule["id"], rule)
            for rule in rules.values():
                related = next(
                    (
                        ingredient
                        for ingredient in active
                        if normalise(ingredient) in {normalise(member) for member in rule["members"]}
                    ),
                    None,
                )
                if not related:
                    continue
                entry = {
                    "allergy": allergy,
                    "ingredient": related,
                    "className": rule["label"],
                    "ruleId": rule["id"],
                    "note": rule["note"],
                    "evidence": evidence_block(
                        source=rule["source"],
                        source_identifier=rule["id"],
                        clinical_review_status=rule["reviewStatus"],
                        permitted_use="Decision support — requires professional confirmation",
                    ),
                }
                if allergy["type"] == "known" and allergy["professionalConfirmed"]:
                    matches.append({**entry, "confirmed": True, "matchType": "class_relationship"})
                else:
                    cross_reactivity.append(entry)

        if matches:
            category = "known_conflict"
            title = CATEGORY_LABELS["known_conflict"]
            body = (
                "A recorded allergy matches an ingredient in this product. Do not take it "
                "before speaking to a doctor or pharmacist. This finding is based on the "
                "allergy history recorded in MEDORA and the product's reported ingredients."
            )
        elif cross_reactivity:
            category = "potential_review"
            title = CATEGORY_LABELS["potential_review"]
            body = (
                "A possible clinically recognised relationship was found between a recorded "
                "allergy and an ingredient in this product. This needs assessment by a "
                "qualified professional; it is not a confirmed allergy or a confirmed reaction."
            )
        else:
            category = "no_match"
            title = CATEGORY_LABELS["no_match"]
            body = (
                "No match with your recorded allergies was found in the available ingredient "
                "data. This does not guarantee that the medicine is safe for you."
            )

        for ingredient in active:
            checked.append({"ingredient": ingredient, "role": "active"})
        for ingredient in inactive:
            checked.append({"ingredient": ingredient, "role": "inactive"})

    if not recorded:
        missing.append(
            "No allergy history is recorded for this patient, so the comparison used an empty history."
        )
    if medicine.get("dataCompleteness") in {"partial", "ingredients_missing"} or medicine.get(
        "incompleteData"
    ):
        missing.append("The product's ingredient record is marked as incomplete.")

    requires_review = category in {"known_conflict", "potential_review", "insufficient"}
    notice = clinical_text("medicine.no_guarantee", language)

    return {
        "checkedAt": None,  # set by the service layer
        "engine": engine_metadata(ENGINE_NAME, ENGINE_VERSION),
        "category": category,
        "title": title,
        "body": body,
        "titleKey": f"medicine.result.{category}",
        "summary": body,
        "matches": matches,
        "crossReactivity": cross_reactivity,
        "checkedIngredients": checked,
        "allergyHistoryCount": len(recorded),
        "missingInformation": missing,
        "requiresProfessionalReview": requires_review,
        "escalation": (
            "Escalate to a doctor or pharmacist for review."
            if requires_review
            else "No escalation required by this rule; the patient can still request professional review."
        ),
        "uncertainty": (
            "Ingredient lists can be incomplete, and recorded allergies may be unconfirmed or "
            "out of date. Class-level relationships are general rules, not patient-specific "
            "predictions."
        ),
        "limitations": [
            "Compares only the ingredients available in MEDORA's catalogue with the allergy history recorded in MEDORA.",
            "Does not confirm or diagnose an allergy.",
            "Does not account for non-ingredient excipients that are not listed in the source data.",
            "A no-match result is not a guarantee of safety.",
        ],
        "sources": sorted(
            {
                medicine.get("source") or "medicine catalogue",
                "Patient-recorded allergy history",
                "SNOMED CT / UMLS terminology mapping (where available)",
                "MEDORA cross-reactivity rules (pending clinical review)",
            }
        ),
        "translation": {
            "clinical": True,
            "language": notice["language"],
            "sourceLanguage": "en",
            "text": notice["text"],
            "notice": notice["notice"],
        },
        "prototypeNotice": PROTOTYPE_NOTICE,
        "noGuarantee": notice,
    }
