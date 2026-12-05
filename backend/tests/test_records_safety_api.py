"""Record persistence, medicine safety and i18n API tests."""

from __future__ import annotations

from app.services.interaction_engine import SERIOUS_WARNING


def test_patient_record_contains_persisted_history(client, patient_headers):
    response = client.get("/api/v1/records/me", headers=patient_headers)
    assert response.status_code == 200
    body = response.json()
    assert body["patient"]["id"] == "user-ananya"
    assert body["allergies"]
    assert body["medications"]
    assert body["dataMode"] in {"demo", "live", "prototype"}


def test_added_allergy_persists_and_is_owner_scoped(client, patient_headers, repo):
    created = client.post(
        "/api/v1/allergies",
        json={"allergen": "Latex", "type": "known", "severity": "moderate", "reaction": "rash"},
        headers=patient_headers,
    )
    assert created.status_code == 201, created.text
    allergy_id = created.json()["id"]

    listing = client.get("/api/v1/allergies", headers=patient_headers)
    assert any(item["id"] == allergy_id for item in listing.json())

    row = repo.get("allergy_history", allergy_id)
    assert row["user_id"] == "user-ananya"

    removed = client.delete(f"/api/v1/allergies/{allergy_id}", headers=patient_headers)
    assert removed.status_code in {200, 204}
    assert all(item["id"] != allergy_id for item in client.get("/api/v1/allergies", headers=patient_headers).json())


def test_added_medication_persists(client, patient_headers):
    created = client.post(
        "/api/v1/medications",
        json={"name": "Metformin", "brand": "Glycomet", "strength": "500 mg", "form": "Tablet"},
        headers=patient_headers,
    )
    assert created.status_code == 201, created.text
    medications = client.get("/api/v1/medications", headers=patient_headers).json()
    assert created.json()["id"] in [item["id"] for item in medications["current"]]


def test_medicine_search_returns_sourced_records(client, patient_headers):
    response = client.get("/api/v1/medicines?q=paracetamol", headers=patient_headers)
    assert response.status_code == 200
    items = response.json()["items"]
    assert items
    assert all(item["source"] for item in items)
    assert any("Paracetamol" in item["activeIngredients"] for item in items)


def test_allergy_check_against_recorded_history(client, patient_headers):
    response = client.post(
        "/api/v1/medicines/med-augmentin-625/allergy-check",
        json={"allergies": []},
        headers=patient_headers,
    )
    assert response.status_code == 200
    body = response.json()["result"]
    assert body["category"] == "known_conflict"
    assert body["requiresProfessionalReview"] is True
    assert body["engine"]["kind"] == "rule"


def test_allergy_check_for_unknown_medicine_is_not_found(client, patient_headers):
    response = client.post(
        "/api/v1/medicines/med-does-not-exist/allergy-check",
        json={"allergies": []},
        headers=patient_headers,
    )
    assert response.status_code == 404, response.text
    assert response.json()["code"] == "not_found"


def test_metadata_only_document_download_is_not_found(client, patient_headers):
    listing = client.get("/api/v1/documents", headers=patient_headers)
    assert listing.status_code == 200
    assert listing.json(), "the demo seed should keep document references"
    document_id = listing.json()[0]["id"]

    response = client.get(f"/api/v1/documents/{document_id}/download", headers=patient_headers)
    assert response.status_code == 404, response.text
    assert response.json()["code"] == "not_found"


def test_interaction_check_serious_alert_has_exact_text(client, patient_headers):
    response = client.post(
        "/api/v1/interactions/check",
        json={"medicineIds": ["med-warf-5", "med-ecosprin-75"]},
        headers=patient_headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["overall"] == "serious"
    assert body["seriousAlert"]["text"] == SERIOUS_WARNING
    assert body["findings"][0]["evidence"]["source"]
    assert body["findings"][0]["evidenceStatus"] in {"verified", "unverified_demo"}


def test_interaction_check_requires_two_distinct_medicines(client, patient_headers):
    response = client.post(
        "/api/v1/interactions/check",
        json={"medicineIds": ["med-warf-5", "med-warf-5"]},
        headers=patient_headers,
    )
    assert response.status_code in {400, 422}


def test_duplication_check_is_independent(client, patient_headers):
    response = client.post(
        "/api/v1/duplication/check",
        json={"firstId": "med-dolo-650", "secondId": "med-sinarest"},
        headers=patient_headers,
    )
    assert response.status_code == 200
    body = response.json()
    assert body["category"] == "confirmed"
    assert "Paracetamol" in body["shared"]
    assert "Do not stop or change either medicine" in body["recommendation"]


def test_screening_is_created_and_has_no_diagnosis(client, patient_headers):
    response = client.post(
        "/api/v1/screening",
        json={"symptoms": "chest pain and difficulty breathing", "duration": 1, "severity": "severe"},
        headers=patient_headers,
    )
    assert response.status_code == 201
    body = response.json()
    assert body["level"] == "urgent"
    assert body["emergency"] is True
    assert body["emergencyGuidance"]
    assert "probability" not in body

    history = client.get("/api/v1/screening", headers=patient_headers)
    assert history.status_code == 200
    assert history.json()


def test_screening_rejects_blank_symptoms(client, patient_headers):
    response = client.post(
        "/api/v1/screening", json={"symptoms": "  ", "severity": "mild"}, headers=patient_headers
    )
    assert response.status_code == 422


def test_language_header_returns_translation_notice(client, patient_headers):
    response = client.post(
        "/api/v1/medicines/med-augmentin-625/allergy-check",
        json={"allergies": []},
        headers={**patient_headers, "Accept-Language": "kn"},
    )
    assert response.status_code == 200
    notice = response.json()["result"]["noGuarantee"]
    assert notice["language"] == "kn"
    assert notice["text"]
    assert notice.get("notice") or notice.get("translationStatus") in {"unavailable", "unverified"}


def test_language_catalogue_has_five_languages(client):
    response = client.get("/api/v1/languages")
    assert response.status_code == 200
    codes = {item["code"] for item in response.json()["languages"]}
    assert codes == {"kn", "en", "hi", "te", "ta"}


def test_professional_share_endpoint_lists_only_verified_professionals(client, patient_headers):
    response = client.get("/api/v1/professionals", headers=patient_headers)
    assert response.status_code == 200
    assert all(item["verified"] for item in response.json())
