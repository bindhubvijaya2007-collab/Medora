# Model card — Medication duplication detector

| Field | Value |
| --- | --- |
| Component | `app/services/duplication_engine.py` |
| Version | 1.1.0 |
| Kind | Deterministic rule engine (no ML) |
| Registered as | `medora-duplication-engine` |
| Clinical review status | `pending_clinical_review` |

## Intended purpose

Show when two products may share the same active ingredient so a professional
can judge whether the combination is intentional.

## Inputs

Two medicine records with active ingredients (normalised names), strengths and
formulations.

## Rule logic

* Exact normalised active-ingredient match → `confirmed`.
* Documented equivalent/salt-form match → `possible`.
* Missing ingredient data for either product → `insufficient`.
* Otherwise → `none`.
* Strength differences and formulation differences are reported, not judged.

## Outputs

Category, shared ingredients, strengths, matching evidence, source, verification
status and a recommendation to have a professional review any change.

## Explicit limitations

* Duplication is not automatically inappropriate; some regimens intentionally
  combine formulations.
* Cannot detect duplication across products with incomplete ingredient data.
* Not clinically validated.

## Human review and monitoring

Never advises stopping or changing a medicine. Any rule or equivalence-list
change requires clinical sign-off, a version bump and regression tests.
