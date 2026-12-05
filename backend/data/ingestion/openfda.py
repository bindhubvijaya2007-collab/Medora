"""openFDA FAERS ingestion: adverse-event reporting context only.

FAERS reports are spontaneous reports. They are **not** proof of causation and
are never converted into allergies, interactions, severity or evidence. This
module records reaction-term counts as context, with an explicit disclaimer.
"""

from __future__ import annotations

from typing import Any

from app.core.config import settings
from data.ingestion.base import HttpClient

SOURCE_NAME = "openfda_faers"
LICENCE = "Public domain US government work (FDA)"
PERMITTED_USE = "Adverse-event reporting context only; not proof of causation"
TERMS_URL = "https://open.fda.gov/terms/"

DISCLAIMER = (
    "FAERS reports are voluntary, may be incomplete or duplicated, and do not establish "
    "causation. A report does not show that a medicine caused an event. FAERS data must not "
    "be treated as confirmed allergies, verified interactions or evidence of severity."
)


class OpenFDAClient:
    def __init__(self) -> None:
        self.api_key = settings.openfda_api_key.get_secret_value() if settings.openfda_api_key else None
        self.http = HttpClient(settings.openfda_base_url)

    def reaction_counts(self, drug: str, *, limit: int = 20) -> dict[str, Any]:
        params: dict[str, Any] = {
            "search": f'patient.drug.medicinalproduct:"{drug}"',
            "count": "patient.reaction.reactionmeddrapt.exact",
            "limit": min(max(limit, 1), 100),
        }
        if self.api_key:
            params["api_key"] = self.api_key
        payload = self.http.get_json("", params)
        results = payload.get("results") or []
        terms: list[dict[str, Any]] = []
        for row in results:
            if isinstance(row, dict) and row.get("term"):
                terms.append({"term": row["term"], "reports": row.get("count")})
        return {
            "query": drug,
            "reactionTerms": terms,
            "totalMatchingReports": sum(int(item.get("reports") or 0) for item in terms),
            "disclaimer": DISCLAIMER,
            "retrievedAt": None,
            "source": "openFDA FAERS",
            "sourceUrl": "https://open.fda.gov/data/faers/",
            "meta": payload.get("meta") or {},
        }

    def fetch(self, drug: str, *, limit: int = 20) -> dict[str, Any]:
        return self.reaction_counts(drug, limit=limit)
