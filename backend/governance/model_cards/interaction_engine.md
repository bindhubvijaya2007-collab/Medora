# Model card — Drug interaction engine

| Field | Value |
| --- | --- |
| Component | `app/services/interaction_engine.py` |
| Version | 1.1.0 |
| Kind | Deterministic rule engine over stored evidence (no ML) |
| Registered as | `medora-interaction-engine` |
| Clinical review status | `pending_clinical_review` |

## Intended purpose

Identify potential interactions between medicines in a patient's recorded list
using permitted, traceable evidence records, and escalate serious findings for
prompt professional review.

## Inputs

* Current medication list (or explicit medicine IDs).
* Active ingredient identifiers for each product.
* `drug_interactions` + `interaction_evidence` rows with severity, review
  status, source, retrieval date and permitted use.

## Rule logic

1. Standardise each product's active ingredients.
2. Build unordered ingredient pairs.
3. Match pairs against evidence rows (order-independent).
4. Exclude evidence that is not permitted for this deployment, and — when
   `MEDORA_ALLOW_UNVERIFIED_EVIDENCE=false` — exclude unreviewed evidence.
5. Classify: any major finding → `serious`; other finding → `potential`;
   excluded evidence/incomplete products but no finding → `insufficient`;
   otherwise `none`.
6. A serious result returns the fixed alert text; no dose or schedule change is
   generated.

## Outputs

Interaction findings with medicine/ingredient IDs, description, severity,
evidence source, clinical review status, explanation, limitations, last
verification date; plus `overall`, `pairs`, `seriousAlert` and
`evidenceVerification` counts.

## Explicit limitations

* Absence of a finding is not proof of safety.
* Depends entirely on the completeness and review status of stored evidence.
* Does not model dose, timing, patient genetics, renal/hepatic function or
  temporary conditions unless explicitly supported by evidence.
* Demo evidence is `demo_only` and labelled; it is not clinical evidence.
* Not clinically validated; no severity or performance claim is made.

## Human review and monitoring

Serious findings are never suppressed. Evidence marked `approved` requires
clinical sign-off and a verification date. Rule changes require a version bump
and regression tests.
