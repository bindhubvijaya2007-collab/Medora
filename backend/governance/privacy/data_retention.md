# Privacy, retention and deletion

## Data minimisation

* Registration collects only name, email, optional mobile, password hash,
  language and consent. No clinical data is required to create an account.
* Clinical fields are optional and recorded only when the patient or an
  authorised professional enters them.
* Automated checks store the inputs needed to reproduce the result (medicine
  IDs, ingredient IDs, rule version, evidence references) and the explanation.
  They do not store free-text beyond what the user supplied.
* Logs contain request IDs, paths, status codes and timing — never passwords,
  tokens, clinical free text or document contents.

## Consent

`consent_records` stores each consent type with status, policy version and
evidence. Required consents (privacy, terms, health-data processing) must be
granted at registration. Professional sharing requires:
`professional_sharing` consent **and** an active `patient_access_grants` row.
Withdrawing either removes the professional's read access immediately in the
service layer.

## Retention (prototype defaults)

| Data | Retention | Notes |
| --- | --- | --- |
| Account and profile | Until deletion is processed | Deletion is a request workflow in the prototype |
| Clinical records | Until patient deletion request | Export available before deletion |
| Audit logs | 24 months (recommended) | Append-only; no clinical free text |
| Auth sessions | Expiry (`MEDORA_ACCESS_TOKEN_MINUTES` / refresh days) | Revoked sessions retained for audit |
| Verification/reset tokens | Until expiry or use | Hashed at rest |
| Uploaded documents | Until patient deletion request | Private storage, ownership-checked download |
| Ingestion runs/provenance | Indefinite (no personal data) | Source traceability |

These are prototype recommendations, not a legal retention schedule. A
deployment must set retention from applicable law and record the decision.

## Deletion

`POST /api/v1/profile/deletion-request` records a deletion request and audits
it. Automated hard deletion is intentionally **not** performed by the prototype
because it must be reconciled with legal retention duties and backups. A
production deployment must implement an auditable deletion job that:

1. verifies the requester;
2. exports records if requested;
3. deletes or irreversibly anonymises clinical data;
4. retains only what law requires, documented;
5. records completion in the audit trail.

## Security controls

* Passwords: scrypt hashes with per-password salt; never logged.
* Tokens: short-lived JWT access tokens; opaque refresh tokens stored hashed.
* Transport: TLS required for Supabase and any deployed API.
* At rest: rely on the managed PostgreSQL encryption; uploaded files stay in a
  private directory outside any static mount.
* Access: ownership checks in `app/core/authz.py`, plus RLS in
  `app/database/migrations/002_rls.sql`.
* Errors: generic messages; no stack traces or SQL in responses.
* Secrets: environment only; `.env` is git-ignored; no secret is committed.
