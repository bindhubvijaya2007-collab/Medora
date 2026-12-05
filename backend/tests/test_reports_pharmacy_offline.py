"""Reports, pharmacy availability and offline synchronisation tests."""

from __future__ import annotations


def _report(client, headers):
    response = client.post("/api/v1/reports", json={}, headers=headers)
    assert response.status_code == 201, response.text
    return response.json()


def test_report_generation_and_pdf_download(client, patient_headers):
    report = _report(client, patient_headers)
    assert report["reportId"]
    assert report["patient"]["id"] == "user-ananya"

    pdf = client.get(f"/api/v1/reports/{report['reportId']}/pdf", headers=patient_headers)
    assert pdf.status_code == 200
    assert pdf.headers["content-type"].startswith("application/pdf")
    assert pdf.content.startswith(b"%PDF")
    assert pdf.headers["Cache-Control"] == "private, no-store"


def test_report_date_range_is_echoed(client, patient_headers):
    response = client.post(
        "/api/v1/reports",
        json={"from": "2026-01-01", "to": "2026-12-31"},
        headers=patient_headers,
    )
    assert response.status_code == 201
    assert response.json()["period"] == {"from": "2026-01-01", "to": "2026-12-31"}


def test_report_share_requires_explicit_consent(client, patient_headers):
    report = _report(client, patient_headers)
    professionals = client.get("/api/v1/professionals", headers=patient_headers).json()
    doctor_id = next(item["id"] for item in professionals if item["role"] == "doctor")

    refused = client.post(
        f"/api/v1/reports/{report['reportId']}/share",
        json={"professionalId": doctor_id, "consent": False},
        headers=patient_headers,
    )
    assert refused.status_code in {400, 403}

    shared = client.post(
        f"/api/v1/reports/{report['reportId']}/share",
        json={"professionalId": doctor_id, "consent": True},
        headers=patient_headers,
    )
    assert shared.status_code == 200, shared.text


def test_pharmacy_availability_never_claims_live_stock(client, patient_headers):
    response = client.get(
        "/api/v1/pharmacies/availability?medicineId=med-dolo-650", headers=patient_headers
    )
    assert response.status_code == 200
    listings = response.json()
    assert listings
    allowed = {"confirmed", "reported", "out_of_stock", "unknown", "no_integration"}
    for listing in listings:
        assert listing["status"] in allowed
        assert listing["source"]
        if listing["status"] == "confirmed":
            assert listing["verified"] is True


def test_pharmacy_search_includes_sourcing_guidance(client, patient_headers):
    response = client.get(
        "/api/v1/pharmacies/search?medicineId=med-dolo-650", headers=patient_headers
    )
    assert response.status_code == 200
    body = response.json()
    assert body["pharmacies"]
    sourcing = body["sourcing"]
    assert sourcing["substitutionPolicy"]
    assert sourcing["regulator"]["body"]
    assert sourcing["otherPharmaciesWithConfirmedStock"]


def test_reporting_stock_for_unknown_pharmacy_is_not_found(client, pharmacist_headers):
    response = client.post(
        "/api/v1/pharmacies/ph-does-not-exist/inventory",
        json={"medicineId": "med-dolo-650", "status": "confirmed", "source": "manual check"},
        headers=pharmacist_headers,
    )
    assert response.status_code == 404, response.text
    assert response.json()["code"] == "not_found"


def test_offline_bundle_is_versioned_and_ownership_scoped(client, patient_headers, repo):
    response = client.get("/api/v1/sync/download", headers=patient_headers)
    assert response.status_code == 200
    bundle = response.json()
    assert bundle["bundleVersion"] == 1
    assert bundle["patientId"] == "user-ananya"
    assert bundle["checksum"]
    assert bundle["data"]["allergies"]
    assert any("sensitive" in notice.lower() for notice in bundle["notices"])

    other = repo.find_one("users", email="doctor@medora.demo")
    assert bundle["patientId"] != other["id"]


def test_offline_sync_creates_then_detects_conflict(client, patient_headers):
    headers = patient_headers
    first = client.post(
        "/api/v1/sync",
        json={
            "records": [
                {
                    "recordType": "medications",
                    "recordId": "offline-med-1",
                    "clientVersion": 3,
                    "checksum": "checksum-a",
                    "payload": {"name": "Metformin"},
                }
            ]
        },
        headers=headers,
    )
    assert first.status_code == 200, first.text
    assert first.json()["results"][0]["status"] == "created"

    stale = client.post(
        "/api/v1/sync",
        json={
            "records": [
                {
                    "recordType": "medications",
                    "recordId": "offline-med-1",
                    "clientVersion": 1,
                    "checksum": "checksum-b",
                    "payload": {"name": "Metformin"},
                }
            ]
        },
        headers=headers,
    )
    assert stale.status_code == 200
    assert stale.json()["conflicts"]
    assert stale.json()["conflicts"][0]["resolution"]

    status = client.get("/api/v1/sync/status", headers=headers)
    assert status.status_code == 200
    assert status.json()["conflicts"] == 1
    assert status.json()["trackedRecords"] == 1


def test_stale_bundle_and_status_warn_about_offline_limits(client, patient_headers):
    status = client.get("/api/v1/sync/status", headers=patient_headers).json()
    assert any("internet connection" in notice.lower() for notice in status["notices"])
    assert status["online"] is True
