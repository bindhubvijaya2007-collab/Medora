"""Guarded inference.

The prototype serves **no ML model**. Callers get an explicit
:class:`ModelUnavailable` and should use the rule-based engine instead. This
prevents an untrained or unapproved artifact from silently influencing a
clinical-safety response.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

from app.core.config import settings


class ModelUnavailable(RuntimeError):
    """No approved ML model is available for inference."""


APPROVAL_FILE = Path(__file__).resolve().parents[1] / "datasets" / "manifest.json"


def model_status() -> dict[str, Any]:
    with APPROVAL_FILE.open("r", encoding="utf-8") as handle:
        manifest = json.load(handle)
    return {
        "available": False,
        "reason": "no_approved_model",
        "manifestApproved": bool(manifest.get("approved")),
        "serving": "rule_based_engines",
        "note": "No ML prediction is produced. Symptom screening uses the transparent rule engine.",
    }


def load_model(path: str | None = None) -> Any:
    raise ModelUnavailable(
        "No approved ML model artifact is configured. MEDORA uses transparent rule-based "
        "screening; no accuracy or confidence figure is available."
    )


def predict(features: dict[str, Any]) -> dict[str, Any]:
    raise ModelUnavailable(
        "ML inference is disabled because no approved dataset/model exists. "
        "Use the rule-based screening engine; no probability is generated."
    )
