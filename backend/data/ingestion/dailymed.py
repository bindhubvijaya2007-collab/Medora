"""DailyMed (NLM) ingestion: medicine labels, ingredients, warnings.

DailyMed is a public NLM service. NLM must be identified as the source, and the
retrieved identifiers/dates are stored with every record. The parser only
records what the label XML contains; when a field is absent it is reported as
missing rather than invented.
"""

from __future__ import annotations

import xml.etree.ElementTree as ET
from typing import Any

from app.core.config import settings
from data.ingestion.base import DataSourceError, HttpClient

SOURCE_NAME = "dailymed"
LICENCE = "Public domain US government work (NLM)"
PERMITTED_USE = "Medicine labelling, ingredients and warnings, with NLM attribution"
TERMS_URL = "https://dailymed.nlm.nih.gov/dailymed/about-dailymed.cfm"


def _localname(tag: str) -> str:
    return tag.split("}")[-1]


def _iter_elements(root: ET.Element, name: str):
    for element in root.iter():
        if _localname(element.tag) == name:
            yield element


def _text_of(element: ET.Element | None) -> str | None:
    if element is None:
        return None
    text = " ".join("".join(element.itertext()).split())
    return text or None


def _first_text(root: ET.Element, *names: str) -> str | None:
    for name in names:
        for element in _iter_elements(root, name):
            text = _text_of(element)
            if text:
                return text
    return None


def parse_label_xml(xml_text: str) -> dict[str, Any]:
    """Extract ingredients and warnings from an SPL XML document."""
    if not xml_text.strip():
        return {"active": [], "inactive": [], "warnings": [], "precautions": None, "boxedWarning": None}
    try:
        root = ET.fromstring(xml_text)
    except ET.ParseError as exc:
        raise DataSourceError("DailyMed returned XML that could not be parsed") from exc

    active: list[str] = []
    inactive: list[str] = []
    for wrapper in _iter_elements(root, "activeIngredient"):
        for name_element in _iter_elements(wrapper, "name"):
            text = _text_of(name_element)
            if text and text not in active:
                active.append(text)
    for wrapper in _iter_elements(root, "inactiveIngredient"):
        for name_element in _iter_elements(wrapper, "name"):
            text = _text_of(name_element)
            if text and text not in inactive:
                inactive.append(text)

    warnings: list[str] = []
    for name in ("boxedWarning", "warningsAndCautions", "warnings", "precautions"):
        for element in _iter_elements(root, name):
            text = _text_of(element)
            if text and text not in warnings:
                warnings.append(text)

    return {
        "active": active,
        "inactive": inactive,
        "warnings": warnings,
        "precautions": _first_text(root, "precautions"),
        "boxedWarning": _first_text(root, "boxedWarning"),
        "dosage": _first_text(root, "dosageAndAdministration"),
        "indications": _first_text(root, "indicationsAndUsage"),
    }


class DailyMedClient:
    def __init__(self) -> None:
        self.http = HttpClient(settings.dailymed_base_url)

    def search(self, drug_name: str, *, limit: int = 10) -> list[dict[str, Any]]:
        payload = self.http.get_json(
            "/spls.json", {"drug_name": drug_name, "pagesize": min(max(limit, 1), 100)}
        )
        rows = payload.get("data") or []
        results: list[dict[str, Any]] = []
        for row in rows:
            if not isinstance(row, dict) or not row.get("setid"):
                continue
            results.append(
                {
                    "setid": row.get("setid"),
                    "title": row.get("title") or "",
                    "published_date": row.get("published_date"),
                    "source_url": f"https://dailymed.nlm.nih.gov/dailymed/drugInfo.cfm?setid={row.get('setid')}",
                }
            )
        return results[:limit]

    def label_xml(self, setid: str) -> str:
        if not setid:
            return ""
        return self.http.get_text(f"/spls/{setid}.xml")

    def fetch(self, drug_name: str, *, limit: int = 10) -> list[dict[str, Any]]:
        records: list[dict[str, Any]] = []
        for match in self.search(drug_name, limit=limit):
            parsed = parse_label_xml(self.label_xml(match["setid"]))
            records.append(
                {
                    **match,
                    "brand": match["title"].split("(")[0].strip()[:240] or None,
                    "active_ingredients": parsed["active"],
                    "inactive_ingredients": parsed["inactive"],
                    "warnings": parsed["warnings"],
                    "precautions": parsed["precautions"],
                    "boxed_warning": parsed["boxedWarning"],
                    "dosage": parsed["dosage"],
                    "indications": parsed["indications"],
                    "source_name": SOURCE_NAME,
                    "licence": LICENCE,
                    "permitted_use": PERMITTED_USE,
                    "terms_url": TERMS_URL,
                }
            )
        return records
