"""RxNorm / RxNav (NLM) ingestion: standardised names and ingredient identifiers.

RxNav is a public NLM REST service. No UMLS API key is required for these
endpoints. Ingredient identifiers are stored as-is; MEDORA never invents an
RxCUI.
"""

from __future__ import annotations

from typing import Any

from app.core.config import settings
from data.ingestion.base import HttpClient

SOURCE_NAME = "rxnorm"
LICENCE = "NLM RxNorm terms of service"
PERMITTED_USE = "Medicine name and ingredient normalisation"
TERMS_URL = "https://www.nlm.nih.gov/research/umls/rxnorm/docs/termsofservice.html"


class RxNormClient:
    def __init__(self) -> None:
        self.http = HttpClient(settings.rxnorm_base_url)

    def approximate(self, term: str, *, limit: int = 10) -> list[dict[str, Any]]:
        payload = self.http.get_json("/approximateTerm.json", {"term": term, "maxEntries": limit})
        candidates = (
            (payload.get("approximateGroup") or {}).get("candidate") or []
        )
        results: list[dict[str, Any]] = []
        seen: set[str] = set()
        for candidate in candidates:
            rxcui = str(candidate.get("rxcui") or "")
            if not rxcui or rxcui in seen:
                continue
            seen.add(rxcui)
            results.append(
                {
                    "rxcui": rxcui,
                    "name": candidate.get("name") or "",
                    "score": candidate.get("score"),
                    "rank": candidate.get("rank"),
                }
            )
        return results[:limit]

    def properties(self, rxcui: str) -> dict[str, Any]:
        payload = self.http.get_json(f"/rxcui/{rxcui}/properties.json")
        return payload.get("properties") or {}

    def ingredients(self, rxcui: str) -> list[dict[str, Any]]:
        payload = self.http.get_json(f"/rxcui/{rxcui}/related.json", {"tty": "IN"})
        groups = (payload.get("relatedGroup") or {}).get("conceptGroup") or []
        ingredients: list[dict[str, Any]] = []
        for group in groups:
            for concept in group.get("conceptProperties") or []:
                if concept.get("rxcui") and concept.get("name"):
                    ingredients.append(
                        {"rxcui": concept["rxcui"], "name": concept["name"], "tty": concept.get("tty")}
                    )
        return ingredients

    def fetch(self, term: str, *, limit: int = 10) -> list[dict[str, Any]]:
        records: list[dict[str, Any]] = []
        for candidate in self.approximate(term, limit=limit):
            properties = self.properties(candidate["rxcui"])
            ingredients = self.ingredients(candidate["rxcui"])
            records.append(
                {
                    "rxcui": candidate["rxcui"],
                    "name": properties.get("name") or candidate["name"],
                    "synonym": properties.get("synonym"),
                    "tty": properties.get("tty"),
                    "active_ingredients": ingredients,
                    "source_name": SOURCE_NAME,
                    "licence": LICENCE,
                    "permitted_use": PERMITTED_USE,
                    "terms_url": TERMS_URL,
                    "source_url": f"https://rxnav.nlm.nih.gov/REST/rxcui/{candidate['rxcui']}/properties.json",
                }
            )
        return records
