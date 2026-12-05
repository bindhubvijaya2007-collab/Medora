"""Drug interaction detection engine (independent from allergy and duplication).

The engine analyses pairs of medicines using ingredient-level evidence rows.
It only treats evidence marked ``clinical_review_status == "approved"`` as a
verified finding. Demo/unreviewed evidence can be surfaced in development when
``allow_unverified_evidence`` is enabled, but is always flagged and never
presented as verified clinical evidence.

The engine never instructs a patient to stop, combine, change or reschedule a
medicine, and never invents a dosage schedule.
"""

from __future__ import annotations

from itertools import combinations
from typing import Any

from app.core.i18n import clinical_text
from app.services.clinical_common import (
    PROTOTYPE_NOTICE,
    SEVERITY_ORDER,
    engine_metadata,
    evidence_block,
    has_ingredient_data,
    ingredient_names,
    normalise,
    severity_label,
)

ENGINE_NAME = "medora-interaction-engine"
ENGINE_VERSION = "1.1.0"

SERIOUS_WARNING = (
    "Potential serious interaction identified between medicines in your medication list. "
    "Contact your doctor or pharmacist promptly for instructions. Do not stop, combine, "
    "change doses or reschedule prescribed medicines based only on this automated result."
)


def _medicine_ref(medicine: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": medicine.get("id"),
        "name": medicine.get("name"),
        "brand": medicine.get("brand"),
        "strength": medicine.get("strength"),
        "form": medicine.get("form"),
        "activeIngredients": ingredient_names(medicine, "active"),
        "source": medicine.get("source"),
        "dataCompleteness": medicine.get("dataCompleteness") or medicine.get("data_completeness") or "complete",
    }


def _interaction_pair(record: dict[str, Any]) -> tuple[str, str] | None:
    """Return the normalised ingredient pair for an evidence record."""
    a = record.get("ingredientA") or record.get("ingredient_a")
    b = record.get("ingredientB") or record.get("ingredient_b")
    if a and b:
        return normalise(a), normalise(b)
    ingredients = record.get("ingredients") or []
    if len(ingredients) >= 2:
        return normalise(ingredients[0]), normalise(ingredients[1])
    return None


def _pair_matches(first: dict[str, Any], second: dict[str, Any], record: dict[str, Any]) -> tuple[str, str] | None:
    pair = _interaction_pair(record)
    if not pair:
        return None
    x, y = pair
    a = {normalise(name) for name in ingredient_names(first, "active")}
    b = {normalise(name) for name in ingredient_names(second, "active")}
    if x in a and y in b:
        return x, y
    if x in b and y in a:
        return y, x
    return None


def check_interactions(
    medicines: list[dict[str, Any]],
    interactions: list[dict[str, Any]],
    *,
    language: str = "en",
    allow_unverified_evidence: bool = False,
) -> dict[str, Any]:
    """Evaluate every medicine pair against the supplied evidence rows."""
    findings: list[dict[str, Any]] = []
    pairs: list[dict[str, Any]] = []
    incomplete: list[dict[str, Any]] = []
    excluded_evidence: list[dict[str, Any]] = []

    for first, second in combinations(medicines, 2):
        pair_findings: list[dict[str, Any]] = []
        for record in interactions:
            matched = _pair_matches(first, second, record)
            if not matched:
                continue

            review_status = record.get("clinicalReviewStatus") or record.get(
                "clinical_review_status", "unreviewed"
            )
            is_demo = bool(record.get("isDemo", record.get("is_demo", False)))
            verified = review_status == "approved" and not is_demo

            if not verified and not allow_unverified_evidence:
                excluded_evidence.append(
                    {
                        "interactionId": record.get("id"),
                        "ingredients": list(matched),
                        "reason": (
                            "Evidence is not clinically reviewed/approved, so it is not shown as a "
                            "finding. Professional review of the evidence is required."
                        ),
                        "clinicalReviewStatus": review_status,
                    }
                )
                continue

            severity = record.get("severity") or "unknown"
            finding = {
                "id": record.get("id"),
                "interactionCode": record.get("interactionCode") or record.get("interaction_code"),
                "ingredients": list(matched),
                "severity": severity,
                "severityLabel": severity_label(severity),
                "description": record.get("description") or "",
                "explanation": record.get("explanation") or record.get("description") or "",
                "effects": record.get("effects"),
                "clinicalReviewStatus": review_status,
                "evidenceStatus": "verified" if verified else "unverified_demo",
                "requiresProfessionalReview": True,
                "evidence": evidence_block(
                    source=record.get("source") or "Interaction evidence record",
                    source_identifier=record.get("sourceIdentifier") or record.get("source_identifier"),
                    evidence_level=record.get("evidenceLevel") or record.get("evidence_level"),
                    last_verified_at=record.get("lastVerifiedAt") or record.get("last_verified_at"),
                    clinical_review_status=review_status,
                    permitted_use=record.get("permittedUse") or record.get("permitted_use"),
                    reference_url=record.get("referenceUrl") or record.get("reference_url"),
                    is_demo=is_demo,
                ),
                "limitations": record.get("limitations")
                or "Evidence applies to the ingredient pair, not to this patient's individual clinical situation.",
                "timingInformationForProfessionalReview": record.get("timingNote")
                if record.get("timingConfirmedByProfessional")
                else None,
                "matchedPair": {
                    "first": {"id": first.get("id"), "brand": first.get("brand"), "name": first.get("name")},
                    "second": {"id": second.get("id"), "brand": second.get("brand"), "name": second.get("name")},
                },
            }
            pair_findings.append(finding)
            findings.append(finding)

        pairs.append(
            {
                "first": {
                    "id": first.get("id"),
                    "name": first.get("name"),
                    "brand": first.get("brand"),
                    "strength": first.get("strength"),
                },
                "second": {
                    "id": second.get("id"),
                    "name": second.get("name"),
                    "brand": second.get("brand"),
                    "strength": second.get("strength"),
                },
                "findings": pair_findings,
                "ingredientDataIncomplete": not (
                    has_ingredient_data(first) and has_ingredient_data(second)
                ),
            }
        )
        for medicine in (first, second):
            if not has_ingredient_data(medicine) and all(
                item["id"] != medicine.get("id") for item in incomplete
            ):
                incomplete.append(
                    {
                        "id": medicine.get("id"),
                        "name": medicine.get("name"),
                        "brand": medicine.get("brand"),
                        "reason": "Active ingredient information is missing, so interactions cannot be assessed for this product.",
                    }
                )

    # Classification uses every *included* finding. Unverified/demo evidence is
    # labelled per finding, but a serious signal is never hidden by reporting
    # "none": hiding a serious warning would be unsafe.
    verified_count = sum(1 for item in findings if item["evidenceStatus"] == "verified")
    unverified_count = len(findings) - verified_count

    overall: str
    if any(item["severity"] == "major" for item in findings):
        overall = "serious"
    elif findings:
        overall = "potential"
    elif excluded_evidence or incomplete:
        # Evidence or product data exists but cannot be relied on.
        overall = "insufficient"
    else:
        overall = "none"

    # Severity ordering is part of the contract: highest first.
    findings.sort(key=lambda item: SEVERITY_ORDER.get(item["severity"], 0), reverse=True)

    serious_alert = None
    if overall == "serious":
        warning = clinical_text("interaction.serious_alert", language)
        serious_alert = {
            "level": "serious",
            "text": warning["text"],
            "english": warning["english"],
            "notice": warning["notice"],
            "language": warning["language"],
            "translationStatus": "not_localised" if language != "en" else "verified",
        }

    no_evidence = clinical_text("interaction.no_evidence", language)
    overall_messages = {
        "none": no_evidence["text"],
        "potential": (
            "One or more potential interactions were identified in the available evidence. "
            "A doctor or pharmacist should review them before any change is considered."
        ),
        "serious": SERIOUS_WARNING,
        "insufficient": (
            "The available product information is incomplete, so MEDORA cannot reliably assess "
            "interactions for every selected medicine. Do not assume the combination is safe."
        ),
    }

    return {
        "checkedAt": None,
        "engine": engine_metadata(ENGINE_NAME, ENGINE_VERSION),
        "medicines": [_medicine_ref(item) for item in medicines],
        "overall": overall,
        "summary": overall_messages[overall],
        "pairs": pairs,
        "findings": findings,
        "seriousAlert": serious_alert,
        "incompleteProducts": incomplete,
        "excludedEvidence": excluded_evidence,
        "evidenceMode": "verified_only" if not allow_unverified_evidence else "includes_unverified_demo",
        "evidenceVerification": {
            "verifiedFindings": verified_count,
            "unverifiedFindings": unverified_count,
            "note": (
                "Some findings rest on evidence that is not clinically reviewed in this deployment. "
                "They are shown so a potential risk is not hidden, and are labelled unverified."
                if unverified_count
                else "All included findings rest on clinically reviewed evidence."
            ),
        },
        "requiresProfessionalReview": overall != "none",
        "guidance": (
            "Contact a doctor or pharmacist promptly if a serious interaction is identified. "
            "Do not stop, combine, change doses or reschedule prescribed medicines based only on "
            "this automated result. Only an authorised healthcare professional can confirm a "
            "revised schedule."
        ),
        "uncertainty": (
            "This check compares the ingredients in the selected products against the evidence "
            "available to MEDORA. It cannot account for doses actually taken, timing, kidney or "
            "liver function, other unlisted products, or your full clinical history."
        ),
        "limitations": [
            "Absence of a finding does not prove the combination is safe.",
            "Evidence records cover ingredient pairs, not individual patient factors.",
            "Products with missing ingredient data cannot be fully assessed.",
            "MEDORA does not generate or change a dosage schedule.",
        ],
        "sources": sorted(
            {
                "MEDORA interaction evidence records",
                "FDA structured product labelling (via DailyMed)",
                "RxNorm normalised ingredient identifiers",
                "Professional review workflow",
            }
        ),
        "disclaimer": (
            "This automated check cannot assess your full clinical situation. Never change a "
            "prescribed medicine based only on this result."
        ),
        "prototypeNotice": PROTOTYPE_NOTICE,
    }
