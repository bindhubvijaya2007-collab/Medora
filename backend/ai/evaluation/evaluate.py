"""Evaluation helpers.

Metrics are only meaningful when computed on real held-out data with a defined
target. Nothing here produces a default or example score.
"""

from __future__ import annotations

from typing import Any, Sequence


def classification_metrics(y_true: Sequence[Any], y_pred: Sequence[Any]) -> dict[str, Any]:
    if len(y_true) != len(y_pred):
        raise ValueError("y_true and y_pred must have the same length")
    if not y_true:
        raise ValueError("Cannot compute metrics on an empty evaluation set")
    labels = sorted({str(value) for value in list(y_true) + list(y_pred)})
    total = len(y_true)
    correct = sum(1 for truth, predicted in zip(y_true, y_pred) if truth == predicted)
    per_label: dict[str, dict[str, float | int]] = {}
    for label in labels:
        tp = sum(1 for t, p in zip(y_true, y_pred) if str(t) == label and str(p) == label)
        fp = sum(1 for t, p in zip(y_true, y_pred) if str(t) != label and str(p) == label)
        fn = sum(1 for t, p in zip(y_true, y_pred) if str(t) == label and str(p) != label)
        precision = tp / (tp + fp) if tp + fp else 0.0
        recall = tp / (tp + fn) if tp + fn else 0.0
        f1 = 2 * precision * recall / (precision + recall) if precision + recall else 0.0
        per_label[label] = {
            "precision": round(precision, 4),
            "recall": round(recall, 4),
            "f1": round(f1, 4),
            "support": sum(1 for t in y_true if str(t) == label),
        }
    return {
        "rows": total,
        "accuracy": round(correct / total, 4),
        "perLabel": per_label,
        "labels": labels,
        "note": "Computed on the supplied evaluation rows only; not a clinical validation.",
    }


def evaluate(y_true: Sequence[Any], y_pred: Sequence[Any], dataset: dict[str, Any]) -> dict[str, Any]:
    if not dataset.get("approved"):
        raise RuntimeError(
            "Evaluation refused: the dataset is not approved and no evaluation results may be reported."
        )
    return classification_metrics(y_true, y_pred)
