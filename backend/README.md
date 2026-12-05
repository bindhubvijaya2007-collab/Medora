# MEDORA backend (Phase 2)

FastAPI + Supabase PostgreSQL backend for MEDORA, a multilingual
medicine-safety and personal health record **prototype**.

> **Prototype notice.** MEDORA is not clinically validated, not security
> certified and not regulatorily approved. Every automated result is decision
> support. It never diagnoses, prescribes, changes a dose or guarantees that a
> medicine is safe.

## Stack

* Python 3.11+ (verified on CPython 3.14, Windows), FastAPI, Pydantic v2.
* Supabase PostgreSQL via SQLAlchemy Core + psycopg 3.
* Rule-based clinical engines. **No ML model is trained** (no approved dataset).
* PDF reports with reportlab.
* Data sources: DailyMed, RxNorm, SNOMED CT, UMLS, openFDA FAERS only.

## Quick start (development, in-memory)

```bash
cd backend
python -m venv .venv
# Windows: ./.venv/Scripts/python.exe -m pip install -r requirements.txt
# POSIX:   ./.venv/bin/python -m pip install -r requirements.txt
cp .env.example .env          # optional; demo defaults work without it
./.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

* API: <http://127.0.0.1:8000/api/v1>
* OpenAPI docs: <http://127.0.0.1:8000/docs>
* Health: `GET /api/v1/health`, `GET /api/v1/health/ready`

Without `MEDORA_DATABASE_URL` the app uses an in-memory repository, seeds the
illustrative demo catalogue and loses data on restart. That is intentional for
local work and tests. Use Supabase PostgreSQL for persistence.

## Supabase setup

1. Create a Supabase project.
2. Run the SQL in this order in the SQL editor:
   `app/database/migrations/001_schema.sql`, `002_rls.sql`, `003_indexes.sql`,
   `004_reference.sql`. See `app/database/migrations/README.md`.
3. Set `MEDORA_DATABASE_URL` to the pooler connection string with
   `sslmode=require`.
4. Start the API. Tables are **not** auto-created; the migrations are the source
   of truth.

RLS is enforced for direct client access. The API service role bypasses RLS, so
the same ownership rules are enforced in `app/core/authz.py` and covered by
tests.

## Demo accounts (demo seed only)

Password for all: `Medora@123`

| Role | Email |
| --- | --- |
| Patient | `patient@medora.demo` |
| Doctor (verified) | `doctor@medora.demo` |
| Pharmacist (verified) | `pharmacist@medora.demo` |
| Administrator | `admin@medora.demo` |
| Doctor (pending verification) | `pending.doctor@medora.demo` |

All demo clinical content is illustrative and labelled. It is not medical
evidence.

## Tests

```bash
cd backend
./.venv/Scripts/python.exe -m pytest -q
```

Tests use synthetic records only. No real patient data is present in fixtures.
No test requires external network access, Supabase credentials, SNOMED/UMLS
licences or pharmacy inventory.

## Directory layout

```
backend/
  app/
    api/         FastAPI routers (auth, profile, records, medicine/safety, reports, sync, pharmacy, professional, admin, system)
    core/        config, security, i18n, authz, errors, rate limiting, ids
    database/    repository (Postgres + memory), session, migrations/*.sql
    models/      SQLAlchemy Core table definitions
    schemas/     Pydantic request/response schemas
    services/    auth, records, engines, reports, pharmacy, sync, notifications, review, admin, audit, seed
    main.py      app factory, middleware, lifespan
  ai/            guarded ML scaffolding (nothing trained)
  data/          ingestion clients + processed demo catalogue
  governance/    privacy, ethics, model cards, audit catalogue
  tests/
  requirements.txt
  requirements-ai.txt
  .env.example
```

## API overview

All routes are under `/api/v1`. Full request/response schemas are in the
OpenAPI docs.

| Area | Routes |
| --- | --- |
| Auth | `POST /auth/register`, `/auth/login`, `/auth/refresh`, `/auth/logout`, `/auth/email/verify`, `/auth/email/resend`, `/auth/password/forgot`, `/auth/password/reset`, `/auth/password/change`; `GET /auth/me`, `/auth/sessions`; `DELETE /auth/sessions/{id}` |
| Profile | `GET/PATCH /profile`, `GET /profile/consents`, `PATCH /profile/consents/{id}`, `GET /profile/export`, `POST /profile/deletion-request` |
| Records | `GET /records/me`, `GET /records/{patient_id}`, `GET/POST /allergies`, `PATCH/DELETE /allergies/{id}`, `GET/POST /medications`, `DELETE /medications/{id}`, `GET/POST /reminders`, `GET/POST /documents`, `GET /documents/{id}/download`, `DELETE /documents/{id}` |
| Medicines & safety | `GET /medicines`, `GET /medicines/search`, `GET /medicines/{id}`, `GET /medicines/{id}/ingredients`, `POST /medicines/{id}/allergy-check`, `POST /interactions/check`, `POST /duplication/check`, `POST /screening`, `GET /screening` |
| Reports | `GET/POST /reports`, `GET /reports/{id}`, `GET /reports/{id}/pdf`, `POST /reports/{id}/share`, `DELETE /reports/{id}/share/{professional_id}` |
| Sync / offline | `GET /sync/status`, `POST /sync`, `GET /sync/download` |
| Pharmacy | `GET /pharmacies`, `GET /pharmacies/search`, `GET /pharmacies/availability`, `POST /pharmacies/{id}/inventory` |
| Professional | `GET /professionals`, `GET/POST /reviews`, `GET /reviews/queue`, `POST /reviews/{id}/decision`, `GET /professional/patients`, `GET /professional/patients/{id}`, `GET /professional/overview` |
| Admin | `GET /admin/overview`, `/admin/users`, `/admin/professional-verifications`, `/admin/sources`, `/admin/datasets`, `/admin/ingestion`, `/admin/audit-logs`, `/admin/errors`, `/admin/activity`, `/admin/consents`, `/admin/translations`, `/admin/reviews`, `/admin/feedback`; `POST /admin/users/{id}/verification`; `PATCH /admin/users/{id}/role` |
| System | `GET /health`, `/health/ready`, `/languages`, `/meta` |

## Data ingestion

```bash
cd backend
./.venv/Scripts/python.exe -m data.ingestion.cli --list-status
./.venv/Scripts/python.exe -m data.ingestion.cli --source faers --query metformin
./.venv/Scripts/python.exe -m data.ingestion.cli --source dailymed --query metformin --limit 5
./.venv/Scripts/python.exe -m data.ingestion.cli --source rxnorm --query metformin
./.venv/Scripts/python.exe -m data.ingestion.cli --source faers --query metformin
```

* SNOMED CT and UMLS ingestion refuses without a licence/key; no content is
  bundled or scraped.
* FAERS counts are stored as **context only**; they never become interactions,
  allergies or severity.
* Every run writes `ingestion_runs` and provenance with retrieval timestamps.

## Safety and i18n behaviour

* Serious interaction text is fixed in `app/services/interaction_engine.py`.
* Clinical wording is authoritative in English. Kannada/Hindi/Telugu/Tamil
  responses include verified translations only where available; otherwise the
  English clinical text is returned with a `translation_unavailable` notice.
* Medicine names, strengths and units are never translated into different
  meanings.
* Results never claim safety; missing data produces an `insufficient` result.

## Known limitations

* No Supabase project credentials were supplied, so PostgreSQL/RLS were not
  executed against a live database in this environment.
* No SNOMED CT/UMLS licence or key, so those integrations are disabled.
* No pharmacy inventory partnership, so stock is never presented as live.
* No email/SMS delivery; tokens are returned in development and delivery is
  simulated.
* No ML model exists; ML endpoints report that honestly.
* Rate limiting is in-process (single instance).
* Clinical evidence, screening criteria and translations require professional
  review before any real use.

See `governance/` for privacy, ethics, model cards and audit material.
