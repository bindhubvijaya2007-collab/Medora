# Model card — Allergy & ingredient matching engine

| Field | Value |
| --- | --- |
| Component | `app/services/allergy_engine.py` |
| Version | 1.1.0 |
| Kind | Deterministic rule engine (no ML) |
| Registered as | `medora-allergy-engine` |
| Clinical review status | `pending_clinical_review` |

## Intended purpose

Compare a recorded medicine's active ingredients with a patient's recorded
allergy history and report a **decision-support** finding for a clinician or
pharmacist to interpret.

## Inputs

* Patient allergy history (allergen text, recorded reaction, verification state).
* Medicine active ingredients and their normalised names.
* Ingredient classes / cross-reactivity groups only where curated.

## Rule logic (transparent)

1. Normalise allergy and ingredient names (case, whitespace, salt forms).
2. Exact match → `known_conflict`.
3. Documented class/cross-reactivity group match → `potential_relationship`.
4. Allergy history present but medicine ingredients missing → `insufficient`.
5. Otherwise → no match.

Every result includes the matched terms, rule id, source and limitations.

## Outputs

`known_conflict` | `potential_relationship` | `no_match` | `insufficient`,
with `explanation`, `matchedIngredients`, `evidence`, `ruleVersion`,
`clinicalReviewStatus` and escalation flag.

## Explicit limitations

* Not clinically validated.
* Only compares what is recorded; an unrecorded allergy is invisible.
* Does not diagnose a new allergy and does not guarantee safety.
* Cross-reactivity groups are illustrative until reviewed.
* Does not replace a pharmacist's review.

## Human review and monitoring

Serious/uncertain findings set `requiresProfessionalReview`. Any change to the
matching rules requires clinical sign-off, a version bump and regression tests.
