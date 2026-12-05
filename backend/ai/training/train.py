"""Guarded training entry point.

This module will not train anything until an approved dataset exists in
``ai/datasets/manifest.json``. It never downloads data, never invents labels
and never reports a metric that was not computed on real held-out rows.
"""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any


class TrainingRefused(RuntimeError):
    """Raised when training is attempted without an approved dataset."""


MANIFEST = Path(__file__).resolve().parents[1] / "datasets" / "manifest.json"


def load_manifest() -> dict[str, Any]:
    with MANIFEST.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def assert_training_allowed(manifest: dict[str, Any] | None = None) -> dict[str, Any]:
    data = manifest or load_manifest()
    if not data.get("approved"):
        raise TrainingRefused(
            "Training refused: no approved dataset. An approved dataset requires documented "
            "licence, permitted ML use, a clinically defined target, a held-out test set and "
            "governance sign-off. Rule-based engines remain in use."
        )
    approved = [item for item in data.get("datasets", []) if item.get("status") == "approved"]
    if not approved:
        raise TrainingRefused("Training refused: manifest has no dataset with status 'approved'.")
    return approved[0]


def train(dataset: dict[str, Any]) -> dict[str, Any]:
    """Train a baseline model. Only reachable with an approved dataset."""
    try:
        import pandas as pd
        from sklearn.linear_model import LogisticRegression
        from sklearn.model_selection import train_test_split
    except ImportError as exc:  # pragma: no cover - optional dependency
        raise TrainingRefused(
            "Scikit-learn/pandas are not installed. Install backend/requirements-ai.txt only when "
            "an approved dataset exists."
        ) from exc

    path = dataset.get("path")
    target = dataset.get("target")
    if not path or not target:
        raise TrainingRefused("Approved dataset entry must define 'path' and 'target'.")
    frame = pd.read_csv(path)
    if target not in frame.columns or frame.empty:
        raise TrainingRefused("Target column missing or dataset empty; refusing to train.")
    features = frame.drop(columns=[target])
    labels = frame[target]
    if labels.nunique() < 2:
        raise TrainingRefused("Target has fewer than two classes; refusing to train.")
    x_train, x_test, y_train, y_test = train_test_split(
        features, labels, test_size=0.25, random_state=42, stratify=labels
    )
    model = LogisticRegression(max_iter=1000)
    model.fit(x_train, y_train)
    predictions = model.predict(x_test)
    from ai.evaluation.evaluate import classification_metrics

    return {
        "status": "trained",
        "dataset": dataset.get("id"),
        "rows": int(len(frame)),
        "metrics": classification_metrics(list(y_test), list(predictions)),
        "note": "Metrics are computed on this dataset's held-out split only. They are not a clinical validation.",
    }
