"""Test configuration and synthetic fixtures.

No real patient data is used. The demo seed is synthetic and explicitly
labelled illustrative. Tests never require network access, Supabase, licensed
terminology or pharmacy inventory.
"""

from __future__ import annotations

import os

# Must be set before app.core.config is imported (settings are cached).
os.environ.update(
    {
        "MEDORA_ENVIRONMENT": "test",
        "MEDORA_REPOSITORY_BACKEND": "memory",
        "MEDORA_DEMO_SEED": "false",
        "MEDORA_JWT_SECRET": "test-only-secret-that-is-long-enough-for-tests-123456",
        "MEDORA_EXPOSE_VERIFICATION_TOKEN": "true",
        "MEDORA_ALLOW_UNVERIFIED_EVIDENCE": "true",
        "MEDORA_AUTH_MAX_ATTEMPTS": "100000",
        "MEDORA_PRIVATE_STORAGE_DIR": "var/test-private",
    }
)

import pytest  # noqa: E402
from fastapi.testclient import TestClient  # noqa: E402

from app.database.repository import MemoryRepository  # noqa: E402
from app.database.session import reset_repository, set_repository  # noqa: E402
from app.main import create_app  # noqa: E402
from app.seed import seed_demo_data  # noqa: E402

DEMO_PASSWORD = "Medora@123"


@pytest.fixture()
def repo():
    repository = MemoryRepository()
    set_repository(repository)
    yield repository
    reset_repository()


@pytest.fixture()
def seeded(repo):
    result = seed_demo_data(repo)
    assert result["seeded"] is True, result
    return repo


@pytest.fixture()
def client(seeded):
    # No context manager: the lifespan must not seed again.
    return TestClient(create_app())


def login(client: TestClient, email: str, password: str = DEMO_PASSWORD) -> dict[str, str]:
    response = client.post(
        "/api/v1/auth/login", json={"identifier": email, "password": password}
    )
    assert response.status_code == 200, response.text
    return {"Authorization": f"Bearer {response.json()['token']}"}


@pytest.fixture()
def patient_headers(client):
    return login(client, "patient@medora.demo")


@pytest.fixture()
def doctor_headers(client):
    return login(client, "doctor@medora.demo")


@pytest.fixture()
def pharmacist_headers(client):
    return login(client, "pharmacist@medora.demo")


@pytest.fixture()
def admin_headers(client):
    return login(client, "admin@medora.demo")


def register_patient(client: TestClient, email: str, password: str = "StrongPass!2026", **overrides):
    payload = {
        "fullName": "Synthetic Test Patient",
        "email": email,
        "password": password,
        "language": "en",
        "acceptPrivacy": True,
        "acceptTerms": True,
        "acceptHealth": True,
        **overrides,
    }
    return client.post("/api/v1/auth/register", json=payload)
