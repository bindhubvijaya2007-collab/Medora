# Model card — Screening ML (NOT TRAINED)

| Field | Value |
| --- | --- |
| Component | `ai/` (scaffolding only) |
| Version | 0.1.0 |
| Kind | Machine learning — **not trained, not served** |
| Registered as | `medora-screening-ml` |
| Status | `untrained` |

## Intended purpose (proposed, not approved)

None. No clinically agreed target or intended use has been approved for an ML
component.

## Dataset

**None.** No licensed/approved dataset with a defined target and permitted ML
use exists. FAERS is not suitable: spontaneous reports do not establish
causation and are not confirmed labels.

## Training and evaluation

Not performed. `ai/training/train.py` refuses to run while
`ai/datasets/manifest.json` has `approved: false`.

## Metrics

**No accuracy, precision, recall, AUC, sensitivity, specificity or confidence
figure exists.** Any such figure would be fabricated.

## Serving

`ai/inference/predict.py` raises `ModelUnavailable`. The application uses the
rule-based screening engine instead.

## What would be required

Approved dataset and permitted use; clinically defined target; pre-registered
evaluation with a held-out test set; bias assessment; clinical review; model
card; monitoring/update plan; regulatory assessment.

## Monitoring

Not applicable until a model exists. The absence of a model is surfaced in
`/api/v1/system/model-status` (or equivalent) and in this card.
