"""Deterministic preprocessing shared by rules and any future model.

These helpers are pure functions: no network, no database and no hidden state.
They extract only what the user supplied, so an explanation can always point to
the exact input behind a feature.
"""

from __future__ import annotations

import re
from typing import Any

_WORD = re.compile(r"[a-z0-9]+")
_NEGATION = re.compile(
    r"\b(no|not|never|without|denies|denied|none|negative for|nil)\b",
    re.IGNORECASE,
)
_SENTENCE_SPLIT = re.compile(r"[.;\n]+")
_DURATION = re.compile(
    r"\b(\d{1,3})\s*(hour|hours|day|days|week|weeks|month|months)\b", re.IGNORECASE
)
_SEVERITY_WORDS = {
    "mild": "mild",
    "moderate": "moderate",
    "severe": "severe",
    "very severe": "severe",
    "worst": "severe",
}


def normalize_text(text: str | None) -> str:
    return " ".join((text or "").strip().lower().split())


def tokenize(text: str | None) -> list[str]:
    return _WORD.findall(normalize_text(text))


def negated_phrases(text: str | None) -> list[str]:
    """Return sentence fragments containing an explicit negation.

    This is intentionally simple and transparent. It is not a clinical NLP
    model and must not be used to override a reported symptom.
    """
    fragments: list[str] = []
    for sentence in _SENTENCE_SPLIT.split(text or ""):
        cleaned = sentence.strip()
        if cleaned and _NEGATION.search(cleaned):
            fragments.append(normalize_text(cleaned))
    return fragments


def parse_duration_days(text: str | None) -> float | None:
    match = _DURATION.search(text or "")
    if not match:
        return None
    value = float(match.group(1))
    unit = match.group(2).lower()
    if unit.startswith("hour"):
        return round(value / 24.0, 3)
    if unit.startswith("day"):
        return value
    if unit.startswith("week"):
        return value * 7
    return value * 30


def severity_label(value: str | None) -> str | None:
    return _SEVERITY_WORDS.get(normalize_text(value))


def extract_features(payload: dict[str, Any]) -> dict[str, Any]:
    """Describe the supplied screening input without interpreting it clinically."""
    symptoms = str(payload.get("symptoms") or "")
    tokens = tokenize(symptoms)
    duration_days = payload.get("durationDays")
    if duration_days is None:
        duration_days = parse_duration_days(symptoms)
    return {
        "tokenCount": len(tokens),
        "uniqueTokenCount": len(set(tokens)),
        "negatedFragmentCount": len(negated_phrases(symptoms)),
        "hasDuration": duration_days is not None,
        "durationDays": duration_days,
        "severity": severity_label(payload.get("severity")),
        "hasSeverity": bool(severity_label(payload.get("severity"))),
        "hasHistory": bool(str(payload.get("history") or "").strip()),
        "source": "user_reported_text",
        "note": "Features are descriptive; they are not a diagnosis or a probability.",
    }
