"""Ingestion parsing, licence guards, AI refusal and governance metadata."""

from __future__ import annotations

import pytest

from ai.inference.predict import ModelUnavailable, model_status
from ai.preprocessing.features import extract_features, negated_phrases, parse_duration_days
from ai.training.train import TrainingRefused, assert_training_allowed
from data.ingestion.base import LicenceRequired
from data.ingestion.dailymed import parse_label_xml
from data.ingestion.openfda import DISCLAIMER
from data.ingestion.terminology import SnomedClient, UmlsClient


SPL = """<?xml version="1.0"?>
<document xmlns="urn:hl7-org:v3">
  <component><structuredBody>
    <component><section>
      <title>Active ingredient</title>
      <activeIngredient><ingredientSubstance><name>Metformin hydrochloride</name></ingredientSubstance></activeIngredient>
    </section></component>
    <component><section>
      <inactiveIngredient><name>Magnesium stearate</name></inactiveIngredient>
      <inactiveIngredient><name>Magnesium stearate</name></inactiveIngredient>
    </section></component>
    <component><section><warnings>Do not use if allergic to metformin.</warnings>
      <boxedWarning>Lactic acidosis is rare but serious.</boxedWarning></section></component>
  </structuredBody></component>
</document>
"""


def test_dailymed_parser_extracts_only_supplied_fields():
    parsed = parse_label_xml(SPL)
    assert parsed["active"] == ["Metformin hydrochloride"]
    # Duplicates are removed, and nothing is invented.
    assert parsed["inactive"] == ["Magnesium stearate"]
    assert parsed["warnings"]
    assert parsed["boxedWarning"]


def test_dailymed_parser_reports_missing_ingredients_instead_of_inventing():
    parsed = parse_label_xml("<document><title>No ingredients here</title></document>")
    assert parsed["active"] == []
    assert parsed["inactive"] == []
    assert parsed["warnings"] == []


def test_snomed_requires_licence():
    with pytest.raises(LicenceRequired):
        SnomedClient().search("penicillin")


def test_umls_requires_api_key():
    with pytest.raises(LicenceRequired):
        UmlsClient(api_key="").search("penicillin")


def test_faers_disclaimer_rejects_causation():
    assert "not proof" in DISCLAIMER.lower() or "do not establish" in DISCLAIMER.lower()
    assert "causation" in DISCLAIMER.lower()


def test_training_is_refused_without_approved_dataset():
    with pytest.raises(TrainingRefused):
        assert_training_allowed()


def test_ml_inference_is_unavailable():
    with pytest.raises(ModelUnavailable):
        from ai.inference.predict import predict

        predict({"symptoms": "headache"})
    status = model_status()
    assert status["available"] is False
    assert status["serving"] == "rule_based_engines"


def test_feature_extraction_is_deterministic_and_marks_negation():
    payload = {"symptoms": "no chest pain, cough for 2 weeks", "severity": "mild"}
    first = extract_features(payload)
    second = extract_features(payload)
    assert first == second
    assert first["hasDuration"] is True
    assert first["durationDays"] == 14
    assert first["severity"] == "mild"
    assert negated_phrases("no chest pain") == ["no chest pain"]
    assert parse_duration_days("3 days") == 3
    assert parse_duration_days("no duration") is None


def test_system_meta_reports_no_ml_and_prototype_status(client):
    response = client.get("/api/v1/meta")
    assert response.status_code == 200
    body = response.json()
    assert body["prototype"] is True
    serialized = str(body).lower()
    assert "prototype" in serialized
    assert "ai" in serialized or "ml" in serialized
