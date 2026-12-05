"""Authentication, verification, roles and ownership tests."""

from __future__ import annotations

from conftest import login, register_patient


def test_health_and_security_headers(client):
    response = client.get("/api/v1/health")
    assert response.status_code == 200
    assert response.json()["prototype"] is True
    assert response.headers["X-Content-Type-Options"] == "nosniff"
    assert response.headers["Cache-Control"] == "private, no-store"


def test_protected_route_requires_authentication(client):
    assert client.get("/api/v1/records/me").status_code == 401
    assert client.get("/api/v1/admin/overview").status_code == 401


def test_registration_requires_consent(client):
    response = register_patient(client, "no-consent@example.com", acceptHealth=False)
    assert response.status_code == 400, response.text
    assert response.json()["code"] == "consent_required"


def test_registration_rejects_self_assigned_admin(client):
    response = register_patient(client, "sneaky-admin@example.com", role="admin")
    assert response.status_code in {400, 403, 422}


def test_register_verify_login_and_profile(client, repo):
    email = "verify-me@example.com"
    response = register_patient(client, email)
    assert response.status_code == 201, response.text
    body = response.json()
    token = body["verification"]["token"]
    assert token

    user = repo.find_one("users", email=email)
    assert user["password_hash"] != "StrongPass!2026"
    assert "StrongPass!2026" not in user["password_hash"]

    verified = client.post("/api/v1/auth/email/verify", json={"code": token})
    assert verified.status_code == 200, verified.text
    # A verification token is single-use.
    again = client.post("/api/v1/auth/email/verify", json={"code": token})
    assert again.status_code in {400, 401, 409}

    headers = login(client, email, "StrongPass!2026")
    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["emailVerified"] is True

    profile = client.get("/api/v1/profile", headers=headers)
    assert profile.status_code == 200
    assert (profile.json().get("user") or profile.json())["email"] == email


def test_password_recovery_flow(client):
    email = "recover-me@example.com"
    registered = register_patient(client, email)
    client.post(
        "/api/v1/auth/email/verify", json={"code": registered.json()["verification"]["token"]}
    )

    unknown = client.post("/api/v1/auth/password/forgot", json={"email": "nobody@example.com"})
    known = client.post("/api/v1/auth/password/forgot", json={"email": email})
    assert unknown.status_code == known.status_code == 200
    # Account existence is not disclosed.
    assert unknown.json()["message"] == known.json()["message"]

    reset_token = known.json()["resetToken"]
    assert reset_token
    reset = client.post(
        "/api/v1/auth/password/reset",
        json={"token": reset_token, "password": "AnotherPass!2026"},
    )
    assert reset.status_code == 200, reset.text
    login(client, email, "AnotherPass!2026")
    # Old password no longer works.
    old = client.post(
        "/api/v1/auth/login", json={"identifier": email, "password": "StrongPass!2026"}
    )
    assert old.status_code == 401


def test_tampered_token_is_rejected(client, patient_headers):
    token = patient_headers["Authorization"].split(" ", 1)[1]
    tampered = token[:-3] + ("abc" if not token.endswith("abc") else "xyz")
    response = client.get("/api/v1/records/me", headers={"Authorization": f"Bearer {tampered}"})
    assert response.status_code == 401


def test_patient_cannot_read_another_patient_record(client, patient_headers):
    response = client.get("/api/v1/records/user-doctor", headers=patient_headers)
    assert response.status_code in {403, 404}


def test_patient_cannot_access_admin(client, patient_headers):
    assert client.get("/api/v1/admin/overview", headers=patient_headers).status_code == 403
    response = client.patch(
        "/api/v1/admin/users/user-ananya/role",
        json={"role": "admin"},
        headers=patient_headers,
    )
    assert response.status_code == 403


def test_admin_can_read_platform_overview(client, admin_headers):
    response = client.get("/api/v1/admin/overview", headers=admin_headers)
    assert response.status_code == 200
    assert isinstance(response.json(), dict)


def test_verified_doctor_with_grant_can_read_patient_record(client, doctor_headers):
    response = client.get("/api/v1/records/user-ananya", headers=doctor_headers)
    assert response.status_code == 200
    assert response.json()["patient"]["id"] == "user-ananya"


def test_pending_professional_is_denied_patient_access(client):
    headers = login(client, "pending.doctor@medora.demo")
    assert client.get("/api/v1/records/user-ananya", headers=headers).status_code == 403
    assert client.get("/api/v1/professional/patients", headers=headers).status_code == 403


def test_refresh_token_rotates_and_old_token_is_rejected(client):
    response = client.post(
        "/api/v1/auth/login",
        json={"identifier": "patient@medora.demo", "password": "Medora@123"},
    )
    first = response.json()["refreshToken"]
    rotated = client.post("/api/v1/auth/refresh", json={"refreshToken": first})
    assert rotated.status_code == 200, rotated.text
    assert rotated.json()["refreshToken"] != first
    reuse = client.post("/api/v1/auth/refresh", json={"refreshToken": first})
    assert reuse.status_code in {401, 409}
