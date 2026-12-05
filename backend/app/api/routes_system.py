"""Service health, language and metadata endpoints (no authentication)."""

from __future__ import annotations

from fastapi import APIRouter, Depends

from app.core.config import settings
from app.core.i18n import language_catalogue
from app.database.repository import Repository
from app.database.session import get_repository

router = APIRouter(tags=["System"])

DATA_SOURCES = [
    {
        "name": "DailyMed",
        "purpose": ["medicine labels", "active and inactive ingredients", "warnings", "precautions"],
        "url": "https://dailymed.nlm.nih.gov/dailymed/",
        "access": "public NLM service; identify NLM as the source",
        "licenceStatus": "public domain US government work",
        "integrationStatus": "implemented — requires outbound network access to ingest",
    },
    {
        "name": "RxNorm",
        "purpose": ["standardised medicine names", "ingredient identifiers", "brand/generic relationships"],
        "url": "https://rxnav.nlm.nih.gov/",
        "access": "public NLM REST service",
        "licenceStatus": "NLM terms of service; no UMLS API key required for RxNav",
        "integrationStatus": "implemented — requires outbound network access to ingest",
    },
    {
        "name": "SNOMED CT",
        "purpose": ["allergy terminology", "clinical concepts"],
        "url": "https://www.snomed.org/",
        "access": "requires a member/affiliate licence or SNOMED International agreement",
        "licenceStatus": "licensed — NOT bundled",
        "integrationStatus": "adapter implemented, disabled until a licence is confirmed",
    },
    {
        "name": "UMLS",
        "purpose": ["terminology mapping", "concept relationships"],
        "url": "https://www.nlm.nih.gov/research/umls/",
        "access": "requires a UMLS account and API key",
        "licenceStatus": "licensed — NOT bundled",
        "integrationStatus": "adapter implemented, requires MEDORA_UMLS_API_KEY",
    },
    {
        "name": "openFDA FAERS",
        "purpose": ["adverse-event reporting information", "safety signal support"],
        "url": "https://open.fda.gov/data/faers/",
        "access": "public API; an optional API key raises rate limits",
        "licenceStatus": "public domain US government work",
        "integrationStatus": "implemented — FAERS reports are not proof of causation",
    },
]


@router.get("/health", summary="Liveness check")
def health() -> dict:
    return {
        "status": "ok",
        "service": settings.app_name,
        "version": settings.version,
        "environment": settings.environment,
        "prototype": True,
    }


@router.get("/health/ready", summary="Readiness check including repository access")
def ready(repo: Repository = Depends(get_repository)) -> dict:
    backend = settings.repository
    try:
        repo.count("users")
        database_ok = True
    except Exception:  # noqa: BLE001 - readiness must report, not raise
        database_ok = False
    return {
        "status": "ready" if database_ok else "degraded",
        "repository": backend,
        "databaseAccessible": database_ok,
        "migrationsRequired": backend == "postgres" and not database_ok,
    }


@router.get("/languages", summary="Supported languages and translation verification status")
def languages() -> dict:
    return {
        "languages": language_catalogue(),
        "policy": (
            "Exactly five languages are supported. Clinical text is returned in the authoritative "
            "English wording until a qualified reviewer verifies a translation; a translation-unavailable "
            "notice is attached."
        ),
    }


@router.get("/meta", summary="Prototype, data-source and AI/ML status metadata")
def meta() -> dict:
    return {
        "service": settings.app_name,
        "version": settings.version,
        "prototype": True,
        "prototypeNotice": (
            "MEDORA is a prototype. It has not completed clinical validation, a security assessment or "
            "regulatory review. It is decision support only and must not be used as the sole basis for a "
            "medical decision."
        ),
        "dataMode": "demo" if settings.demo_seed else "live-data-only",
        "supportedLanguages": [item["code"] for item in language_catalogue()],
        "dataSources": DATA_SOURCES,
        "aiMl": {
            "status": "no_model_released",
            "approach": "Transparent, versioned rule engines for every clinical result.",
            "reason": (
                "No approved, licensed training dataset with a defined clinical target is available. "
                "No accuracy, confidence or performance figure is claimed."
            ),
            "modelCards": "backend/governance/model_cards",
        },
        "pharmacyInventory": {
            "liveStock": False,
            "note": (
                "Availability is only 'confirmed' when a connected inventory source reported it recently. "
                "No pharmacy partnership is configured in this deployment."
            ),
        },
        "safety": {
            "diagnoses": False,
            "prescribes": False,
            "guaranteesMedicineSafety": False,
            "changesPrescribedMedication": False,
        },
    }
