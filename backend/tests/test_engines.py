"""Unit tests for the clinical rule engines (no database, no network)."""

from __future__ import annotations

from app.services.allergy_engine import check_allergy
from app.services.duplication_engine import check_duplication
from app.services.interaction_engine import SERIOUS_WARNING, check_interactions
from app.services.screening_engine import screen_symptoms


def medicine(name="Product", active=None, **extra):
    return {
        "id": extra.pop("id", "med-test"),
        "name": name,
        "brand": extra.pop("brand", name),
        "strength": extra.pop("strength", None),
        "form": extra.pop("form", None),
        "activeIngredients": active or [],
        "ingredients": [],
        "source": extra.pop("source", "test"),
        **extra,
    }


def allergy(allergen, *, confirmed=True, kind="known"):
    return {
        "id": "alg-test",
        "allergen": allergen,
        "type": kind,
        "professionalConfirmed": confirmed,
        "severity": "unknown",
        "reaction": None,
    }


# --------------------------------------------------------------- allergy
def test_allergy_exact_match_is_known_conflict():
    result = check_allergy(medicine(active=["Amoxicillin", "Clavulanate"]), [allergy("amoxicillin")])
    assert result["category"] == "known_conflict"
    assert result["matches"][0]["ingredient"].lower() == "amoxicillin"
    assert result["requiresProfessionalReview"] is True


def test_allergy_no_recorded_match_is_not_a_safety_guarantee():
    result = check_allergy(medicine(active=["Metformin"]), [allergy("penicillin")])
    assert result["category"] == "no_match"
    assert "does not guarantee" in result["body"].lower()
    assert result["noGuarantee"]


def test_allergy_uses_the_recorded_substance_when_the_name_is_a_brand():
    result = check_allergy(
        medicine("Dolo 650", ["Paracetamol"]),
        [{**allergy("Dolo 650"), "medicineOrSubstance": "Paracetamol"}],
    )
    assert result["category"] == "known_conflict"
    match = result["matches"][0]
    assert match["ingredient"] == "Paracetamol"
    assert match["matchedField"] == "medicineOrSubstance"
    assert "Paracetamol" in match["explanation"]


def test_allergy_tolerates_pack_strength_in_the_recorded_name():
    for recorded in ("Paracetamol 650mg", "Paracetamol 650 mg", "Dolo 650 (paracetamol)"):
        result = check_allergy(medicine("Dolo 650", ["Paracetamol"]), [allergy(recorded)])
        assert result["category"] == "known_conflict", recorded
        assert result["matches"][0]["ingredient"] == "Paracetamol"
        assert result["matches"][0]["matchedField"] == "allergen"


def test_allergy_without_a_matching_ingredient_stays_no_match():
    result = check_allergy(
        medicine("Dolo 650", ["Paracetamol"]),
        [{**allergy("Ibuprofen"), "medicineOrSubstance": "Dolo 650"}],
    )
    assert result["category"] == "no_match"
    assert result["matches"] == []
    assert result["crossReactivity"] == []


def test_allergy_class_relationship_requires_review():
    result = check_allergy(
        medicine(active=["Amoxicillin"]),
        [allergy("penicillin", confirmed=False)],
    )
    assert result["category"] == "potential_review"
    assert result["crossReactivity"][0]["ruleId"] == "xr-penicillin"
    assert result["requiresProfessionalReview"] is True


def test_allergy_missing_ingredient_data_is_insufficient():
    result = check_allergy(medicine(active=[]), [allergy("penicillin")])
    assert result["category"] == "insufficient"
    assert result["missingInformation"]


def test_allergy_without_history_reports_empty_history():
    result = check_allergy(medicine(active=["Metformin"]), [])
    assert result["allergyHistoryCount"] == 0
    assert any("No allergy history" in item for item in result["missingInformation"])


# ----------------------------------------------------------- interactions
def evidence(a="warfarin", b="aspirin", *, severity="major", status="approved", demo=False):
    return {
        "id": "int-1",
        "ingredientA": a,
        "ingredientB": b,
        "severity": severity,
        "clinicalReviewStatus": status,
        "description": "Synthetic test evidence",
        "source": "Synthetic test evidence",
        "isDemo": demo,
    }


def test_serious_interaction_returns_exact_warning():
    result = check_interactions(
        [medicine("Warf 5", ["Warfarin"]), medicine("Ecosprin 75", ["Aspirin"])],
        [evidence()],
        allow_unverified_evidence=True,
    )
    assert result["overall"] == "serious"
    assert result["seriousAlert"]["text"] == SERIOUS_WARNING
    assert "Do not stop, combine" in result["seriousAlert"]["text"]
    assert result["findings"][0]["severity"] == "major"
    assert result["findings"][0]["evidence"]["source"]


def test_interaction_pair_order_does_not_matter():
    result = check_interactions(
        [medicine("A", ["Aspirin"]), medicine("B", ["Warfarin"])],
        [evidence()],
        allow_unverified_evidence=True,
    )
    assert result["overall"] == "serious"


def test_unreviewed_evidence_is_excluded_when_policy_requires():
    result = check_interactions(
        [medicine("A", ["Warfarin"]), medicine("B", ["Aspirin"])],
        [evidence(status="pending_review")],
        allow_unverified_evidence=False,
    )
    assert result["findings"] == []
    assert result["overall"] == "insufficient"
    assert result["excludedEvidence"]


def test_no_known_interaction_is_reported_without_safety_claim():
    result = check_interactions(
        [medicine("A", ["Metformin"]), medicine("B", ["Amlodipine"])],
        [evidence()],
        allow_unverified_evidence=True,
    )
    assert result["overall"] == "none"
    assert result["seriousAlert"] is None
    assert "does not" in result["summary"].lower() or "no known" in result["summary"].lower()


# ------------------------------------------------------------ duplication
def test_duplication_detects_same_ingredient_across_brands():
    first = medicine("Dolo 650", ["Paracetamol"], brand="Dolo", strength="650 mg", form="Tablet")
    second = medicine("Calpol 500", ["Paracetamol"], brand="Calpol", strength="500 mg", form="Tablet")
    result = check_duplication(first, second)
    assert result["category"] == "confirmed"
    assert result["shared"] == ["Paracetamol"]
    assert result["strengthsDiffer"] is True
    assert result["requiresProfessionalReview"] is True


def test_duplication_handles_equivalent_ingredient_names():
    result = check_duplication(
        medicine("Product A", ["Acetaminophen"]),
        medicine("Product B", ["Paracetamol"]),
    )
    assert result["category"] == "possible"
    assert result["sharedPossible"]


def test_duplication_reports_missing_product_data():
    result = check_duplication(medicine("Unknown A", []), medicine("Unknown B", []))
    assert result["category"] == "insufficient"
    assert len(result["missingInformation"]) == 2


def test_duplication_never_advises_stopping_medicine():
    result = check_duplication(
        medicine("A", ["Paracetamol"]), medicine("B", ["Paracetamol"])
    )
    assert "Do not stop or change either medicine" in result["recommendation"]


# -------------------------------------------------------------- screening
def test_screening_emergency_red_flag_gives_emergency_guidance():
    result = screen_symptoms(
        {"symptoms": "chest pain and difficulty breathing", "duration": 1, "severity": "severe"}
    )
    assert result["level"] == "urgent"
    assert result["emergency"] is True
    assert result["emergencyGuidance"]
    assert "diagnos" not in result["nextStep"].lower()


def test_screening_mild_symptoms_are_not_diagnosis():
    result = screen_symptoms({"symptoms": "mild headache", "duration": 1, "severity": "mild"})
    assert result["level"] in {"low", "moderate"}
    assert result["disclaimer"]
    assert not result.get("probability")
    assert "diagnosis" in result["disclaimer"].get("text", "").lower() or result["limitations"]


def test_screening_unsupported_condition_is_declared_unsupported():
    result = screen_symptoms(
        {"symptoms": "rare genetic condition screening request", "duration": 30, "severity": "mild"}
    )
    assert isinstance(result["unsupportedConditions"], list)
    assert result["criteriaVersion"]


def test_screening_negated_symptom_is_not_flagged_as_emergency():
    result = screen_symptoms(
        {"symptoms": "no chest pain, mild cough for one day", "duration": 1, "severity": "mild"}
    )
    assert result["emergency"] is False
