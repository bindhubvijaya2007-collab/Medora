"""SNOMED CT and UMLS terminology adapters.

Both sources are licensed. MEDORA refuses to retrieve or bundle their content
without the required licence/key; no terminology content is invented or
scraped from unofficial mirrors.
"""

from __future__ import annotations

from typing import Any

from app.core.config import settings
from data.ingestion.base import HttpClient, LicenceRequired


class SnomedClient:
    """SNOMED CT adapter.

    A member/affiliate licence plus a local release (RF2) is required. Until
    both are configured every method raises :class:`LicenceRequired` — there is
    no bundled SNOMED content and no unofficial endpoint is used.
    """

    def __init__(self, release_path: str | None = None) -> None:
        self.release_path = release_path
        self.licence_reference = settings.snomed_licence_reference

    def _check(self) -> None:
        if not self.release_path or not self.licence_reference:
            raise LicenceRequired(
                "SNOMED CT requires a member/affiliate licence and a local RF2 release. "
                "Set MEDORA_SNOMED_LICENCE_REFERENCE and provide a licensed release path; "
                "MEDORA does not bundle SNOMED CT content."
            )

    def search(self, term: str, *, limit: int = 20) -> list[dict[str, Any]]:
        self._check()
        raise LicenceRequired(
            "The licensed SNOMED CT RF2 loader is not part of this prototype deployment. "
            "Provide the licensed release and a reviewed importer before enabling."
        )

    def concept(self, concept_id: str) -> dict[str, Any]:
        self._check()
        raise LicenceRequired("SNOMED CT concept lookup requires the licensed release importer.")


class UmlsClient:
    """UMLS Metathesaurus adapter (requires a UMLS API key)."""

    def __init__(self, api_key: str | None = None) -> None:
        self.api_key = api_key or (settings.umls_api_key.get_secret_value() if settings.umls_api_key else None)
        self.http = HttpClient(settings.umls_base_url)

    def _check(self) -> None:
        if not self.api_key:
            raise LicenceRequired(
                "UMLS requires a UMLS account and API key. Set MEDORA_UMLS_API_KEY. "
                "UMLS content is not bundled and not scraped."
            )

    def search(self, term: str, *, limit: int = 10) -> list[dict[str, Any]]:
        self._check()
        payload = self.http.get_json(
            "/search/current",
            {
                "string": term,
                "apiKey": self.api_key,
                "pageSize": min(max(limit, 1), 50),
                "searchType": "words",
            },
        )
        results = (payload.get("result") or {}).get("results") or []
        return [
            {
                "cui": item.get("ui"),
                "name": item.get("name"),
                "rootSource": item.get("rootSource"),
                "uri": item.get("uri"),
            }
            for item in results
            if isinstance(item, dict) and item.get("ui")
        ]

    def concept(self, cui: str) -> dict[str, Any]:
        self._check()
        if not cui:
            return {}
        payload = self.http.get_json(f"/content/current/CUI/{cui}", {"apiKey": self.api_key})
        result = payload.get("result") or {}
        return {
            "cui": result.get("ui"),
            "name": result.get("name"),
            "semanticTypes": [item.get("name") for item in result.get("semanticTypes") or []],
            "atoms": result.get("atomCount"),
            "source": "UMLS",
        }
