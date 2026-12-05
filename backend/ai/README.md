# AI / ML status

**No machine-learning model is trained, evaluated or served in this phase.**

That is a deliberate, governed decision, not an omission:

| Requirement | Status |
| --- | --- |
| Suitable dataset | **None approved** |
| Permitted data use | **None documented for a training set** |
| Clearly defined target | **None clinically agreed** |
| Training methodology | Defined in `training/train.py`, not executed |
| Validation/test data | **None** |
| Evaluation measures | Implemented in `evaluation/evaluate.py`, no results exist |
| Bias assessment | **Not possible without data** |
| Model version | Registered as `untrained` (`medora-screening-ml` 0.1.0) |

All medicine-safety functionality is implemented with **transparent rule
engines** (`backend/app/services/*_engine.py`), which are deterministic,
inspectable and traceable. No accuracy, confidence or performance figure is
claimed anywhere.

## What would be required before training

1. A licensed/approved dataset with documented provenance.
2. A clinically agreed target label and inclusion/exclusion criteria.
3. Documented permitted use (including secondary use for model training).
4. A pre-registered evaluation plan, held-out test set and bias assessment.
5. Clinical review of the intended use, limitations and human-review workflow.
6. A model card and monitoring/update plan.

`training/train.py` refuses to run unless an approved manifest entry exists.
`inference/predict.py` raises `ModelUnavailable` unless an approved artifact is
explicitly configured. The application therefore falls back to the rule-based
screening engine.

## FAERS restriction

FAERS reports are voluntary, may be incomplete or duplicated and **do not
establish causation**. They are never used as training labels, allergy labels
or confirmed interaction evidence. `data/ingestion/openfda.py` stores reaction
counts as context only.

## Folders

```
ai/
  datasets/       manifest of dataset status (no licensed data committed)
  preprocessing/  deterministic, inspectable text features
  training/       guarded training entry point (refuses without approval)
  evaluation/     metric helpers + guarded evaluation
  models/         no artifacts committed
  inference/      guarded inference; refuses without an approved model
```
