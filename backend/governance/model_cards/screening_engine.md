# Model card — Early health risk screening engine

| Field | Value |
| --- | --- |
| Component | `app/services/screening_engine.py` |
| Version | 1.0.0 |
| Kind | Deterministic red-flag rule engine (no ML) |
| Registered as | `medora-screening-engine` |
| Criteria version | `screening-rules-1.0.0` |
| Clinical review status | `pending_clinical_review` |

## Intended purpose

Help a person recognise symptoms that may warrant medical assessment and give
appropriate urgency guidance, including emergency guidance when reviewed
red-flag criteria are met.

## Inputs

User-reported symptom text, duration, severity and optional history.

## Rule logic

Reviewed red-flag term groups map to an area of concern and an urgency level
(`emergency`, `urgent`, `routine`, `self_care`/`insufficient`). Negation-aware
matching avoids flagging explicitly denied symptoms. No diagnosis, probability
or confidence score is produced.

## Outputs

Reported symptoms, criteria used, possible area of concern, classification,
uncertainty, recommended next step, emergency guidance (when criteria met),
source/review basis, logic version and date.

## Explicit limitations

* **Not a diagnosis** and cannot predict every disease.
* Prototype criteria only; wording is not a substitute for clinical triage.
* Text input is limited; no vitals, examination or lab integration.
* If no validated criteria match, the result says the system cannot reliably
  assess the condition rather than inventing a risk.
* Not validated against a clinical dataset; no sensitivity/specificity claim.

## Human review and monitoring

Emergency criteria must be clinically reviewed before deployment. Any change to
red-flag terms or urgency mapping requires clinical sign-off, a criteria version
bump and regression tests.
