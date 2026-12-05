"""Shared clinical rule helpers.

Nothing here diagnoses, prescribes, or certifies safety. Helpers normalise
terminology, describe evidence status honestly, and build the traceability
blocks every engine returns.
"""

from __future__ import annotations

import re
from typing import Any, Iterable

from app.core.i18n import clinical_text

ENGINE_REVIEW_STATUS = "pending_clinical_review"
PROTOTYPE_NOTICE = (
    "MEDORA is a prototype. This automated result has not been clinically validated and is "
    "decision support only. It does not diagnose a condition, does not recommend treatment, "
    "and does not replace assessment by a qualified healthcare professional."
)

SEVERITY_ORDER: dict[str, int] = {"major": 3, "moderate": 2, "minor": 1, "unknown": 0}

SEVERITY_LABELS: dict[str, str] = {
    "major": "Serious — prompt professional review recommended",
    "moderate": "Moderate — professional review recommended",
    "minor": "Minor — monitoring may be appropriate",
    "unknown": "Severity not established",
}

CATEGORY_LABELS: dict[str, str] = {
    "known_conflict": "Known allergy conflict",
    "potential_review": "Potentially relevant — professional review required",
    "no_match": "No recorded allergy match found",
    "insufficient": "Insufficient information",
    "confirmed": "Confirmed ingredient duplication",
    "possible": "Possible ingredient duplication",
    "none": "No duplication identified in available records",
    "serious": "Serious interaction requiring prompt professional review",
    "potential": "Potential interaction",
}


def normalise(value: str | None) -> str:
    return " ".join((value or "").strip().lower().split())


_SALT_WORDS = {
    "hydrochloride",
    "hcl",
    "sodium",
    "potassium",
    "calcium",
    "magnesium",
    "sulfate",
    "sulphate",
    "tartrate",
    "maleate",
    "besylate",
    "mesylate",
    "succinate",
    "fumarate",
    "citrate",
    "phosphate",
    "dihydrate",
    "monohydrate",
    "anhydrous",
    "acetate",
    "propionate",
    "bitartrate",
    "hyclate",
    "disodium",
    "dipropionate",
}


def base_ingredient(value: str | None) -> str:
    """Strip common salt/ester suffixes so ingredient identities can be compared."""
    words = normalise(value).replace("/", " ").replace("-", " ").split()
    kept = [word for word in words if word not in _SALT_WORDS]
    return " ".join(kept) or normalise(value)


def ingredient_names(medicine: dict[str, Any], role: str | None = None) -> list[str]:
    """Extract ingredient names from a medicine dict.

    Supports both the API shape (``ingredients`` with ``role``) and the
    flattened shape used by the React client (``activeIngredients`` /
    ``inactiveIngredients``).
    """
    names: list[str] = []
    for item in medicine.get("ingredients") or []:
        if role and item.get("role") != role:
            continue
        if item.get("name"):
            names.append(item["name"])
    if role in (None, "active"):
        names.extend(medicine.get("activeIngredients") or medicine.get("active_ingredients") or [])
    if role in (None, "inactive"):
        names.extend(medicine.get("inactiveIngredients") or medicine.get("inactive_ingredients") or [])
    # De-duplicate while preserving order.
    seen: set[str] = set()
    result: list[str] = []
    for name in names:
        key = normalise(name)
        if key and key not in seen:
            seen.add(key)
            result.append(name)
    return result


def has_ingredient_data(medicine: dict[str, Any]) -> bool:
    return bool(ingredient_names(medicine, "active"))


def severity_label(severity: str) -> str:
    return SEVERITY_LABELS.get(severity, SEVERITY_LABELS["unknown"])


def no_guarantee_text(language: str) -> dict[str, Any]:
    return clinical_text("medicine.no_guarantee", language)


def engine_metadata(name: str, version: str) -> dict[str, Any]:
    return {
        "name": name,
        "version": version,
        "kind": "rule",
        "clinicalReviewStatus": ENGINE_REVIEW_STATUS,
        "intendedPurpose": "Transparent decision support for medicine-safety review.",
        "limitations": [
            "Uses only the data available in MEDORA and the patient record supplied.",
            "Does not examine the patient, review laboratory results, or replace clinical judgement.",
            "Automated findings are separate from professional decisions.",
        ],
    }


def evidence_block(
    *,
    source: str,
    source_identifier: str | None = None,
    evidence_level: str | None = None,
    last_verified_at: str | None = None,
    clinical_review_status: str = "unreviewed",
    permitted_use: str | None = None,
    reference_url: str | None = None,
    is_demo: bool = False,
) -> dict[str, Any]:
    return {
        "source": source,
        "sourceIdentifier": source_identifier,
        "evidenceLevel": evidence_level,
        "lastVerifiedAt": last_verified_at,
        "clinicalReviewStatus": clinical_review_status,
        "permittedUse": permitted_use,
        "referenceUrl": reference_url,
        "isDemo": is_demo,
        "verified": clinical_review_status == "approved" and not is_demo,
    }


def matched_terms(text: str, terms: Iterable[str]) -> list[str]:
    lowered = normalise(text)
    return [term for term in terms if normalise(term) in lowered]


_NEGATION = re.compile(
    r"\b(no|not|never|without|denies|denied|none|nil|negative for)\b",
    re.IGNORECASE,
)
_CLAUSE_SPLIT = re.compile(r"[,.;\n]|\bbut\b|\bhowever\b", re.IGNORECASE)


def non_negated_text(text: str | None) -> str:
    """Drop clauses that explicitly negate a symptom.

    Scope is clause-level (comma/semicolon/contrast separated). This is a
    deliberately simple, inspectable rule: it prevents "no chest pain" being
    read as chest pain, but it cannot resolve ambiguous phrasing, so the
    screening result always states that the text assessment is limited.
    """
    clauses = [clause.strip() for clause in _CLAUSE_SPLIT.split(text or "")]
    kept = [clause for clause in clauses if clause and not _NEGATION.search(clause)]
    return " ".join(kept)
