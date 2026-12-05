"""Ingestion orchestration.

Every run writes an ``ingestion_runs`` row, a ``data_source_provenance`` row per
retrieved record and only the fields the source actually supplied. Missing
fields are recorded as missing (``ingredients_missing``/``partial``) rather than
filled in. FAERS data is stored only as contextual metadata and never becomes
interaction evidence or an allergy label.
"""

from __future__ import annotations

from typing import Any

from app.core.config import settings
from app.core.ids import iso, new_id, normalise_text, utcnow
from app.database.repository import Repository
from data.ingestion.base import DataSourceError, LicenceRequired
from data.ingestion.dailymed import (
    LICENCE as DAILYMED_LICENCE,
    PERMITTED_USE as DAILYMED_USE,
    TERMS_URL as DAILYMED_TERMS,
    DailyMedClient,
)
from data.ingestion.openfda import DISCLAIMER as FAERS_DISCLAIMER, OpenFDAClient
from data.ingestion.rxnorm import (
    LICENCE as RXNORM_LICENCE,
    PERMITTED_USE as RXNORM_USE,
    TERMS_URL as RXNORM_TERMS,
    RxNormClient,
)
from data.ingestion.terminology import SnomedClient, UmlsClient

DATASETS = {
    "dailymed": ("ds-dailymed-medicines", "DailyMed medicine labels"),
    "rxnorm": ("ds-rxnorm-terminology", "RxNorm terminology"),
    "snomed_ct": ("ds-snomed-allergy", "SNOMED CT allergy terminology"),
    "umls": ("ds-umls-mapping", "UMLS terminology mapping"),
    "openfda_faers": ("ds-faers-signals", "openFDA FAERS adverse-event context"),
}

SOURCE_DETAILS = {
    "dailymed": (DAILYMED_LICENCE, DAILYMED_USE, DAILYMED_TERMS, "https://dailymed.nlm.nih.gov/dailymed/"),
    "rxnorm": (RXNORM_LICENCE, RXNORM_USE, RXNORM_TERMS, "https://rxnav.nlm.nih.gov/"),
    "snomed_ct": (
        "SNOMED CT affiliate/member licence required",
        "Allergy terminology — disabled until licensed",
        "https://www.snomed.org/snomed-ct/get-snomed",
        "https://www.snomed.org/",
    ),
    "umls": (
        "UMLS licence and API key required",
        "Terminology mapping — disabled until configured",
        "https://www.nlm.nih.gov/research/umls/knowledge_sources/metathesaurus/release/license_agreement.html",
        "https://www.nlm.nih.gov/research/umls/",
    ),
    "openfda_faers": (
        "Public domain US government work (FDA)",
        "Adverse-event reporting context only; not proof of causation",
        "https://open.fda.gov/terms/",
        "https://open.fda.gov/data/faers/",
    ),
}


def _ensure_dataset(repo: Repository, source: str) -> str:
    dataset_id, name = DATASETS[source]
    if repo.get("datasets", dataset_id) is None:
        licence, permitted, _, _ = SOURCE_DETAILS[source]
        repo.insert(
            "datasets",
            {
                "id": dataset_id,
                "name": name,
                "data_source_id": None,
                "licence": licence,
                "permitted_use": permitted,
                "row_count": 0,
                "verification_status": "unverified",
                "last_ingested_at": None,
                "meta": {"note": "Created by the ingestion CLI."},
                "created_at": utcnow(),
            },
        )
    return dataset_id


def _record_provenance(
    repo: Repository,
    *,
    dataset_id: str,
    source: str,
    source_url: str | None,
    source_identifier: str | None,
    meta: dict[str, Any] | None = None,
) -> str:
    licence, permitted, terms, base_url = SOURCE_DETAILS[source]
    provenance_id = new_id("src")
    now = utcnow()
    repo.insert(
        "data_source_provenance",
        {
            "id": provenance_id,
            "dataset_id": dataset_id,
            "source_name": source,
            "source_url": source_url or base_url,
            "source_identifier": source_identifier,
            "retrieved_at": now,
            "licence": licence,
            "permitted_use": permitted,
            "terms_url": terms,
            "meta": {
                "retrievedAt": iso(now),
                "liveRetrieval": True,
                **(meta or {}),
            },
            "created_at": now,
        },
    )
    return provenance_id


def _start_run(repo: Repository, source: str, dataset_id: str) -> dict[str, Any]:
    run = {
        "id": new_id("run"),
        "dataset_id": dataset_id,
        "dataset_name": DATASETS[source][1],
        "status": "running",
        "records": 0,
        "rejected": 0,
        "duration_seconds": None,
        "started_at": utcnow(),
        "completed_at": None,
        "message": f"Started by the {source} ingestion CLI.",
        "created_at": utcnow(),
    }
    repo.insert("ingestion_runs", run)
    return run


def _finish_run(
    repo: Repository,
    run: dict[str, Any],
    *,
    status: str,
    records: int,
    rejected: int,
    message: str,
) -> None:
    completed = utcnow()
    started = run["started_at"]
    repo.update(
        "ingestion_runs",
        run["id"],
        {
            "status": status,
            "records": records,
            "rejected": rejected,
            "completed_at": completed,
            "duration_seconds": round((completed - started).total_seconds(), 3),
            "message": message[:2000],
        },
    )


def _ingredient(
    repo: Repository,
    name: str,
    *,
    source: str,
    role: str,
    rxcui: str | None = None,
) -> dict[str, Any] | None:
    normalized = normalise_text(name)
    if not normalized:
        return None
    existing = repo.find_one("ingredients", normalized_name=normalized)
    if existing:
        if rxcui and not existing.get("rxcui"):
            return repo.update("ingredients", existing["id"], {"rxcui": rxcui, "updated_at": utcnow()}) or existing
        return existing
    now = utcnow()
    return repo.insert(
        "ingredients",
        {
            "id": new_id("ing"),
            "canonical_name": " ".join(name.strip().split())[:240],
            "normalized_name": normalized,
            "rxcui": rxcui,
            "unii": None,
            "snomed_code": None,
            "umls_cui": None,
            "ingredient_class": None,
            "cross_reactivity_group": None,
            "terminology_source": source,
            "is_active": True,
            "created_at": now,
            "updated_at": now,
        },
    )


def _link_ingredients(
    repo: Repository,
    *,
    medicine_id: str,
    items: list[tuple[str, str, str | None, str]],
) -> int:
    """items: (name, role, rxcui, source). Replaces stale links for this product."""
    keep: set[tuple[str, str]] = set()
    for name, role, rxcui, source in items:
        ingredient = _ingredient(repo, name, source=source, role=role, rxcui=rxcui)
        if not ingredient:
            continue
        key = (ingredient["id"], role)
        if key in keep:
            continue
        keep.add(key)
        existing = repo.find_one(
            "medicine_ingredients",
            medicine_id=medicine_id,
            ingredient_id=ingredient["id"],
            role=role,
        )
        if not existing:
            repo.insert(
                "medicine_ingredients",
                {
                    "id": new_id("mi"),
                    "medicine_id": medicine_id,
                    "ingredient_id": ingredient["id"],
                    "role": role,
                    "strength_value": None,
                    "strength_unit": None,
                    "source_identifier": rxcui,
                    "created_at": utcnow(),
                },
            )

    for link in repo.list("medicine_ingredients", filters={"medicine_id": medicine_id}, limit=2000):
        if (link["ingredient_id"], link["role"]) not in keep:
            repo.delete("medicine_ingredients", link["id"])
    return len(keep)


def _upsert_medicine(
    repo: Repository,
    *,
    source: str,
    source_id: str | None,
    name: str,
    brand: str | None,
    rxnorm_cui: str | None,
    warnings: dict[str, Any],
    completeness: str,
    provenance_id: str,
    source_url: str,
) -> tuple[dict[str, Any], bool]:
    now = utcnow()
    existing = (
        repo.find_one("medicines", source=source, source_id=source_id)
        if source_id
        else repo.find_one("medicines", source=source, name=name)
    )
    values = {
        "source": source,
        "source_id": source_id,
        "rxnorm_cui": rxnorm_cui,
        "name": " ".join(name.split())[:240],
        "brand": brand[:240] if brand else None,
        "strength": None,
        "form": None,
        "manufacturer": None,
        "prescription_only": None,
        "label_warnings": warnings,
        "local_names": {},
        "data_completeness": completeness,
        "provenance_id": provenance_id,
        "retrieved_at": now,
        "is_active": True,
        "retired_at": None,
    }
    if existing:
        return repo.update("medicines", existing["id"], {**values, "updated_at": now}) or existing, False
    return (
        repo.insert(
            "medicines",
            {
                "id": new_id("med"),
                **values,
                "created_at": now,
                "updated_at": now,
            },
        ),
        True,
    )


def _summary(
    source: str,
    *,
    status: str,
    query: str,
    fetched: int,
    created: int,
    updated: int,
    rejected: int,
    incomplete: int,
    run_id: str | None,
    message: str,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    return {
        "source": source,
        "status": status,
        "query": query,
        "fetched": fetched,
        "created": created,
        "updated": updated,
        "rejected": rejected,
        "incomplete": incomplete,
        "runId": run_id,
        "message": message,
        "liveRetrieval": True,
        "demo": False,
        **(extra or {}),
    }


def ingest_dailymed(repo: Repository, query: str, *, limit: int = 10) -> dict[str, Any]:
    dataset_id = _ensure_dataset(repo, "dailymed")
    run = _start_run(repo, "dailymed", dataset_id)
    created = updated = rejected = incomplete = 0
    try:
        records = DailyMedClient().fetch(query, limit=limit)
    except (DataSourceError, LicenceRequired) as exc:
        _finish_run(repo, run, status="failed", records=0, rejected=0, message=str(exc))
        return _summary(
            "dailymed", status="failed", query=query, fetched=0, created=0, updated=0,
            rejected=0, incomplete=0, run_id=run["id"], message=str(exc),
        )

    for record in records:
        try:
            active = [name for name in record.get("active_ingredients") or []]
            inactive = [name for name in record.get("inactive_ingredients") or []]
            provenance_id = _record_provenance(
                repo,
                dataset_id=dataset_id,
                source="dailymed",
                source_url=record.get("source_url"),
                source_identifier=record.get("setid"),
                meta={"setid": record.get("setid"), "publishedDate": record.get("published_date")},
            )
            medicine, is_new = _upsert_medicine(
                repo,
                source="dailymed",
                source_id=record.get("setid"),
                name=record.get("title") or "Untitled DailyMed label",
                brand=None,
                rxnorm_cui=None,
                warnings={
                    "source": "dailymed",
                    "setid": record.get("setid"),
                    "retrievedAt": iso(utcnow()),
                    "warnings": [text[:4000] for text in (record.get("warnings") or [])[:10]],
                    "boxedWarning": (record.get("boxed_warning") or "")[:4000] or None,
                    "precautions": (record.get("precautions") or "")[:4000] or None,
                    "disclaimer": "Label text is source material, not a MEDORA conclusion.",
                },
                completeness="partial" if active else "ingredients_missing",
                provenance_id=provenance_id,
                source_url=record.get("source_url") or "",
            )
            _link_ingredients(
                repo,
                medicine_id=medicine["id"],
                items=[(name, "active", None, "dailymed") for name in active]
                + [(name, "inactive", None, "dailymed") for name in inactive],
            )
            created += 1 if is_new else 0
            updated += 0 if is_new else 1
            incomplete += 0 if active else 1
        except Exception:  # noqa: BLE001 - one bad label must not abort the batch
            rejected += 1

    status = "completed_with_warnings" if (rejected or incomplete) else "completed"
    message = (
        f"Retrieved {len(records)} label(s) from DailyMed. "
        f"{rejected} rejected, {incomplete} without ingredient data."
    )
    _finish_run(repo, run, status=status, records=len(records) - rejected, rejected=rejected, message=message)
    repo.update(
        "datasets",
        dataset_id,
        {
            "row_count": repo.count("medicines", {"source": "dailymed"}),
            "last_ingested_at": utcnow(),
        },
    )
    return _summary(
        "dailymed", status=status, query=query, fetched=len(records), created=created,
        updated=updated, rejected=rejected, incomplete=incomplete, run_id=run["id"], message=message,
        extra={"notice": "Ingredient completeness is reported per product; missing data is not invented."},
    )


def ingest_rxnorm(repo: Repository, query: str, *, limit: int = 10) -> dict[str, Any]:
    dataset_id = _ensure_dataset(repo, "rxnorm")
    run = _start_run(repo, "rxnorm", dataset_id)
    created = updated = rejected = incomplete = 0
    try:
        records = RxNormClient().fetch(query, limit=limit)
    except (DataSourceError, LicenceRequired) as exc:
        _finish_run(repo, run, status="failed", records=0, rejected=0, message=str(exc))
        return _summary(
            "rxnorm", status="failed", query=query, fetched=0, created=0, updated=0,
            rejected=0, incomplete=0, run_id=run["id"], message=str(exc),
        )

    for record in records:
        try:
            ingredients = record.get("active_ingredients") or []
            provenance_id = _record_provenance(
                repo,
                dataset_id=dataset_id,
                source="rxnorm",
                source_url=record.get("source_url"),
                source_identifier=record.get("rxcui"),
                meta={"rxcui": record.get("rxcui"), "tty": record.get("tty")},
            )
            medicine, is_new = _upsert_medicine(
                repo,
                source="rxnorm",
                source_id=record.get("rxcui"),
                name=record.get("name") or query,
                brand=None,
                rxnorm_cui=record.get("rxcui"),
                warnings={
                    "source": "rxnorm",
                    "retrievedAt": iso(utcnow()),
                    "note": "RxNorm supplies terminology, not label warnings.",
                },
                completeness="partial" if ingredients else "ingredients_missing",
                provenance_id=provenance_id,
                source_url=record.get("source_url") or "",
            )
            _link_ingredients(
                repo,
                medicine_id=medicine["id"],
                items=[
                    (item["name"], "active", item.get("rxcui"), "rxnorm")
                    for item in ingredients
                    if item.get("name")
                ],
            )
            created += 1 if is_new else 0
            updated += 0 if is_new else 1
            incomplete += 0 if ingredients else 1
        except Exception:  # noqa: BLE001
            rejected += 1

    status = "completed_with_warnings" if (rejected or incomplete) else "completed"
    message = f"Retrieved {len(records)} RxNorm concept(s). {incomplete} lacked ingredient links."
    _finish_run(repo, run, status=status, records=len(records) - rejected, rejected=rejected, message=message)
    repo.update(
        "datasets",
        dataset_id,
        {"row_count": repo.count("medicines", {"source": "rxnorm"}), "last_ingested_at": utcnow()},
    )
    return _summary(
        "rxnorm", status=status, query=query, fetched=len(records), created=created,
        updated=updated, rejected=rejected, incomplete=incomplete, run_id=run["id"], message=message,
    )


def ingest_faers(repo: Repository, query: str, *, limit: int = 20) -> dict[str, Any]:
    """Record FAERS reaction counts as context only. Never creates clinical rows."""
    dataset_id = _ensure_dataset(repo, "openfda_faers")
    run = _start_run(repo, "openfda_faers", dataset_id)
    try:
        result = OpenFDAClient().fetch(query, limit=limit)
    except (DataSourceError, LicenceRequired) as exc:
        _finish_run(repo, run, status="failed", records=0, rejected=0, message=str(exc))
        return _summary(
            "openfda_faers", status="failed", query=query, fetched=0, created=0, updated=0,
            rejected=0, incomplete=0, run_id=run["id"], message=str(exc), extra={"disclaimer": FAERS_DISCLAIMER},
        )

    retrieved = utcnow()
    _record_provenance(
        repo,
        dataset_id=dataset_id,
        source="openfda_faers",
        source_url="https://open.fda.gov/data/faers/",
        source_identifier=query,
        meta={"query": query, "reactionTerms": result.get("reactionTerms")},
    )
    dataset = repo.get("datasets", dataset_id) or {}
    meta = dict(dataset.get("meta") or {})
    meta.update(
        {
            "lastQuery": query,
            "reactionTerms": result.get("reactionTerms"),
            "totalMatchingReports": result.get("totalMatchingReports"),
            "disclaimer": FAERS_DISCLAIMER,
            "retrievedAt": iso(retrieved),
            "note": "Context only. FAERS reports are not proof of causation and are never clinical evidence.",
        }
    )
    repo.update("datasets", dataset_id, {"meta": meta, "last_ingested_at": retrieved})
    message = (
        "Stored FAERS reaction-term counts as context. They are not proof of causation and were "
        "not written as interactions, allergies or severity."
    )
    _finish_run(repo, run, status="completed", records=len(result.get("reactionTerms") or []), rejected=0, message=message)
    return _summary(
        "openfda_faers", status="completed", query=query, fetched=len(result.get("reactionTerms") or []),
        created=0, updated=0, rejected=0, incomplete=0, run_id=run["id"], message=message,
        extra={
            "reactionTerms": result.get("reactionTerms"),
            "totalMatchingReports": result.get("totalMatchingReports"),
            "disclaimer": FAERS_DISCLAIMER,
        },
    )


def ingest_umls(repo: Repository, query: str, *, limit: int = 10) -> dict[str, Any]:
    dataset_id = _ensure_dataset(repo, "umls")
    run = _start_run(repo, "umls", dataset_id)
    try:
        results = UmlsClient().search(query, limit=limit)
    except LicenceRequired as exc:
        _finish_run(repo, run, status="not_configured", records=0, rejected=0, message=str(exc))
        return _summary(
            "umls", status="not_configured", query=query, fetched=0, created=0, updated=0,
            rejected=0, incomplete=0, run_id=run["id"], message=str(exc),
        )
    except DataSourceError as exc:
        _finish_run(repo, run, status="failed", records=0, rejected=0, message=str(exc))
        return _summary(
            "umls", status="failed", query=query, fetched=0, created=0, updated=0,
            rejected=0, incomplete=0, run_id=run["id"], message=str(exc),
        )

    matched = 0
    for result in results:
        normalized = normalise_text(result.get("name"))
        ingredient = repo.find_one("ingredients", normalized_name=normalized) if normalized else None
        # Exact normalised match only: no fuzzy CUI assignment.
        if ingredient and result.get("cui") and not ingredient.get("umls_cui"):
            repo.update("ingredients", ingredient["id"], {"umls_cui": result["cui"], "updated_at": utcnow()})
            matched += 1
    _record_provenance(
        repo,
        dataset_id=dataset_id,
        source="umls",
        source_url="https://uts-ws.nlm.nih.gov/rest",
        source_identifier=query,
        meta={"results": len(results), "exactMatchesApplied": matched},
    )
    message = (
        f"UMLS returned {len(results)} concept(s); {matched} exact normalised ingredient match(es) "
        "received a CUI. No fuzzy mapping was applied."
    )
    _finish_run(repo, run, status="completed", records=len(results), rejected=0, message=message)
    repo.update("datasets", dataset_id, {"last_ingested_at": utcnow()})
    return _summary(
        "umls", status="completed", query=query, fetched=len(results), created=matched,
        updated=0, rejected=0, incomplete=0, run_id=run["id"], message=message,
    )


def ingest_snomed(repo: Repository, query: str, *, limit: int = 10) -> dict[str, Any]:
    dataset_id = _ensure_dataset(repo, "snomed_ct")
    run = _start_run(repo, "snomed_ct", dataset_id)
    try:
        results = SnomedClient().search(query, limit=limit)
    except LicenceRequired as exc:
        _finish_run(repo, run, status="not_configured", records=0, rejected=0, message=str(exc))
        return _summary(
            "snomed_ct", status="not_configured", query=query, fetched=0, created=0, updated=0,
            rejected=0, incomplete=0, run_id=run["id"], message=str(exc),
        )
    except DataSourceError as exc:
        _finish_run(repo, run, status="failed", records=0, rejected=0, message=str(exc))
        return _summary(
            "snomed_ct", status="failed", query=query, fetched=0, created=0, updated=0,
            rejected=0, incomplete=0, run_id=run["id"], message=str(exc),
        )
    _finish_run(repo, run, status="completed", records=len(results), rejected=0, message="SNOMED CT search completed.")
    return _summary(
        "snomed_ct", status="completed", query=query, fetched=len(results), created=0,
        updated=0, rejected=0, incomplete=0, run_id=run["id"], message="SNOMED CT search completed.",
    )


INGESTORS = {
    "dailymed": ingest_dailymed,
    "rxnorm": ingest_rxnorm,
    "faers": ingest_faers,
    "openfda": ingest_faers,
    "umls": ingest_umls,
    "snomed": ingest_snomed,
}


def default_repository() -> Repository:
    from app.database.session import get_repository

    return get_repository()


def configuration_status() -> dict[str, Any]:
    """Report, without secrets, which sources are configured."""
    return {
        "dailymed": {"configured": True, "requires": "Outbound network access to dailymed.nlm.nih.gov"},
        "rxnorm": {"configured": True, "requires": "Outbound network access to rxnav.nlm.nih.gov"},
        "openfda_faers": {"configured": True, "requires": "Outbound network access (API key optional)"},
        "umls": {"configured": bool(settings.umls_api_key), "requires": "MEDORA_UMLS_API_KEY"},
        "snomed_ct": {
            "configured": bool(settings.snomed_licence_reference),
            "requires": "SNOMED CT licence + licensed RF2 release",
        },
    }
