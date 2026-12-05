# Supabase database setup

MEDORA stores its data in **Supabase PostgreSQL**. No other database system is
used. This folder contains the schema, Row Level Security policies, indexes and
reference rows.

## Apply order (Supabase SQL editor)

1. `001_schema.sql` — 37 tables, constraints, foreign keys.
2. `002_rls.sql` — helper functions, RLS enablement, ownership policies,
   privilege-escalation triggers.
3. `003_indexes.sql` — query indexes and uniqueness constraints.
4. `004_reference.sql` — rule-engine registry and data-source provenance rows
   (no clinical or patient data).

Run them in a single transaction each; each file has `begin;` / `commit;`.

## Connection

Create a dedicated database role for the API and give it the privileges it
needs on the `public` schema. Use the Supabase pooler connection string with
TLS:

```
MEDORA_DATABASE_URL=postgresql+psycopg://USER:PASSWORD@HOST:6543/postgres?sslmode=require
```

`MEDORA_DATABASE_POOL_SIZE` defaults to 5. Do not disable TLS.

The FastAPI service uses this role. Because a service role bypasses RLS, the
application enforces the same ownership rules in `app/core/authz.py`. Direct
Supabase client access is constrained by RLS.

## Linking Supabase Auth identities (optional)

`users.supabase_user_id` links a MEDORA account to a Supabase Auth user. When a
sign-in is proxied through Supabase Auth, set that column to `auth.uid()`:

```sql
update public.users
set supabase_user_id = '00000000-0000-0000-0000-000000000000'
where id = '<medora-user-id>';
```

The helper `public.medora_user_id()` then resolves the current user for RLS.
Until that link exists, direct client access returns no rows, which is the safe
default.

## RLS verification queries

Run these as an `authenticated` user (not the service role):

```sql
-- A patient should see only their own allergy rows.
select count(*) from public.allergy_history;

-- A professional should see a patient only with an active grant and granted consent.
select public.medora_has_patient_access('<patient-id>');

-- Privilege escalation must fail.
update public.users set role = 'admin' where id = public.medora_user_id();
-- ERROR: Privileged account fields cannot be changed by the account owner
```

## What is intentionally NOT in these migrations

* No demo or patient data. Demo seeding is a separate, explicitly labelled
  application step (`MEDORA_DEMO_SEED=true`).
* No medicine catalogue content. Ingestion populates it from DailyMed/RxNorm.
* No clinical evidence. Interaction evidence must be licensed/approved and
  clinically reviewed before it is marked `clinical_review_status = 'approved'`.
* No SNOMED CT or UMLS content. Those require licences/API keys.

## Retention and deletion

Deletion requests create `deletion_requests` rows; the prototype does not
delete records automatically. A production deployment must implement the
retention schedule in `backend/governance/privacy/data_retention.md` and
process deletion requests with an auditable job.
