# Ethical-AI checklist

Each requirement from the Phase 2 brief is mapped to concrete behaviour.

| # | Requirement | Implementation |
| --- | --- | --- |
| 1 | Explain why an alert was generated | Every engine returns `explanation`, matched ingredients/evidence and rule version |
| 2 | Show relevant sources | `evidence`/`source` fields with retrieval date, licence and permitted use |
| 3 | Explain uncertainty | `limitations`, `uncertainty`, `insufficient` categories, missing-data flags |
| 4 | Never invent medical evidence | Evidence only from stored, reviewed rows; demo evidence explicitly labelled `demo_only` |
| 5 | Never guarantee medicine safety | No "safe" result; "no recorded match" wording + disclaimer |
| 6 | Never present screening as diagnosis | Screening returns urgency/area of concern only; no diagnosis/probability |
| 7 | Never independently change prescribed medication | Fixed warning text: do not stop/combine/change doses; no generated schedule |
| 8 | Never hide serious warnings | Serious findings are returned even when evidence is unverified, labelled as such |
| 9 | Avoid unsupported predictions | No ML model trained or served; `ModelUnavailable` guard |
| 10 | Make professional review accessible | Escalation fields, expert-review endpoints, "contact your doctor or pharmacist" |
| 11 | Assess incomplete/biased data | `data_completeness`, `ingredients_missing`, `insufficient` results, provenance |
| 12 | Distinguish automated vs professional decisions | `clinicalReviewStatus`; report separates automated findings from clinician-confirmed |
| 13 | Protect patient privacy | Ownership checks, RLS, minimal logs, private uploads |
| 14 | Obtain appropriate consent | Consent records, professional-sharing consent + access grants |
| 15 | Traceable records of decisions | `predictions`, `prediction_explanations`, `audit_logs`, `ingestion_runs` |

## Non-negotiable wording

Serious interaction alert (exact):

> Potential serious interaction identified between medicines in your medication list. Contact your doctor or pharmacist promptly for instructions. Do not stop, combine, change doses or reschedule prescribed medicines based only on this automated result.

## Translation policy

Clinical instructions are authoritative in English. Kannada, Hindi, Telugu and
Tamil responses carry verified translations only where a reviewed translation
exists; otherwise the English clinical wording is returned with an explicit
`translation_unavailable` notice. Non-clinical UI messages are localised and
marked unverified. Medicine names, strengths and units are never transliterated
into a different meaning.
