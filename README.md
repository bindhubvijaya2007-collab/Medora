# MEDORA — Multilingual Medicine Safety Platform

MEDORA is a multilingual medicine-safety and personal health-record platform for patients, doctors, pharmacists and administrators. **Phase 2 adds a FastAPI backend, Supabase PostgreSQL schema with Row Level Security, transparent rule engines, data-ingestion clients, governance material and frontend integration.** The React frontend keeps its Phase 1 design; it runs against the API when `VITE_USE_MOCK_API=false` and still supports a labelled demo mode.

> MEDORA is a **prototype**. It provides health information and decision support. It does not diagnose conditions, prescribe treatment, validate a medicine as safe, or replace a doctor, pharmacist or emergency service. Demo data is labelled throughout; it is not live clinical information or pharmacy stock.

## Stack

- React 18, React Router 6, Vite 5, Tailwind CSS 3
- Python 3.11+ / FastAPI, Pydantic v2, SQLAlchemy Core + psycopg 3
- Supabase PostgreSQL with RLS policies (`backend/app/database/migrations`)
- Rule-based clinical engines; no ML model is trained (no approved dataset)
- Plain `fetch` transport in `frontend/src/services/api.js` (`VITE_USE_MOCK_API=false` switches to `VITE_API_BASE_URL`)

## Run locally

### Backend (API mode)

```bash
cd backend
python -m venv .venv
./.venv/Scripts/python.exe -m pip install -r requirements.txt   # Windows
./.venv/Scripts/python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

Set `MEDORA_DATABASE_URL` and run the SQL migrations for persistence; without
it the API uses an in-memory repository for local work. Full setup, endpoints
and limitations: [`backend/README.md`](backend/README.md).

### Frontend

```bash
cd frontend
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # production build
```

Copy `frontend/.env.example` to `frontend/.env.local` to point the app at the
API. Never commit `.env` files. The default demo mode needs no backend.

## Demo accounts

Password for every demo account: `Medora@123`

| Role | Email |
| --- | --- |
| Patient (Ananya Rao) | `patient@medora.demo` |
| Doctor (Dr. Meera Nair, verified) | `doctor@medora.demo` |
| Pharmacist (Rahul Shetty, verified) | `pharmacist@medora.demo` |
| Administrator (Priya Deshpande) | `admin@medora.demo` |
| Pending doctor (Dr. Kavya Rao, unverified) | `pending.doctor@medora.demo` |

New registrations start with **empty** patient records — no health information is invented.

## Pages and routes

### Public

- `/` — landing page
- `/help` — help, guides and FAQ
- `/privacy`, `/terms`, `/disclaimer` — legal pages
- `/unauthorized`, any unknown path — status pages

### Authentication

- `/login`, `/register`
- `/forgot-password`, `/reset-password`, `/verify-email`

### Patient (`/app`)

- `/app` — dashboard
- `/app/profile` — health profile, conditions, measurements, documents
- `/app/allergies` — allergy management
- `/app/medicine-checker` — medicine / ingredient search with allergy conflict result
- `/app/interactions` — multi-medicine interaction checker
- `/app/duplication` — active-ingredient duplication detector
- `/app/screening` — symptom-based early risk screening
- `/app/reports` — report generation, print/PDF, CSV, JSON, consent-based sharing
- `/app/pharmacy` — pharmacy locator and reported availability
- `/app/offline` — offline record downloads and synchronisation
- `/app/reminders` — patient-confirmed medication schedules
- `/app/notifications` — notification inbox
- `/app/reviews` — request and track expert reviews
- `/app/settings` — account, language, notification, privacy/consent, sessions, data rights

### Professional (`/app/professional`, doctor/pharmacist only)

- `/app/professional` — professional dashboard and verification status
- `/app/professional/patients` — authorised patient list
- `/app/professional/patients/:id` — patient summary, allergies, medicines and alerts
- `/app/professional/reviews` — review queue and professional decisions

### Administrator (`/app/admin` only)

- `/app/admin?tab=overview|users|catalogue|sources|translations|audit|privacy` — operations, user/role management, catalogue and ingredient status, data sources, translation coverage, audit logs and aggregated consent counts

## Project structure

```
frontend/                  React UI only (no Python)
  src/
    components/            layout, shared clinical UI, ui primitives
    context/               AuthContext, DataContext, ToastContext
    hooks/                 online status, local storage, API resource, catalogue
    i18n/                  en, kn, hi, te, ta dictionaries and provider
    pages/                 admin, auth, patient, professional, public
    services/              api.js, mockData.js (demo fallback), storage.js

backend/                   Python only (no React)
  app/
    api/                   FastAPI routers
    core/                  config, security, authz, i18n, errors
    database/              repository, session, migrations/*.sql
    models/                SQLAlchemy table definitions
    schemas/               request/response schemas
    services/              auth, records, engines, reports, pharmacy, sync, admin
  ai/                      guarded ML scaffolding (nothing trained)
  data/                    DailyMed/RxNorm/openFDA ingestion + demo catalogue
  governance/              privacy, ethics, model cards, audit catalogue
  tests/                   60 automated tests, synthetic data only
```

## Languages

Exactly five languages are supported: **Kannada, English, Hindi, Telugu, Tamil**. The language selector is available in the navigation and in account settings; switching never signs the user out and the preference is stored. Medicine generic names remain in English so they stay recognisable. Non-English clinical strings are marked **“translation not medically verified”**, and authoritative English safety copy remains visible for serious warnings.

## Safety behaviour

- Every checker returns one of four categories: known conflict, potentially relevant, no recorded match, or insufficient information.
- A serious interaction result always shows the full required warning: contact a doctor or pharmacist promptly; do not stop, combine, change doses or reschedule prescribed medicines based only on an automated result.
- MEDORA never certifies a medicine as safe, never recommends a substitute, never prescribes and never creates dosage schedules. Reminders require the patient to enter or confirm a schedule.
- Pharmacy availability is labelled demo/reported and users are told to confirm stock by phone.
- Automated findings and professional decisions are visually separated with data-origin badges.
- Protected routes enforce role access; unverified professionals cannot access patient records or record review decisions.

## Data sources and AI status

Only the five agreed sources are supported: **DailyMed, RxNorm, SNOMED CT,
UMLS and openFDA FAERS**. Access and licence requirements are checked before
any request; no content is scraped or invented.

- DailyMed/RxNorm ingestion clients and a CLI exist; they require outbound
  network access and have not been run against live services in this
  environment.
- SNOMED CT requires a member/affiliate licence and local release; UMLS requires
  an API key. Both refuse to run without them.
- FAERS reaction counts are stored as **context only** — never as proof of
  causation, confirmed allergy or verified interaction.
- **No ML model is trained or served.** No approved dataset/target exists; the
  application uses transparent rule engines and reports this honestly.

## Demo data and limitations

- Demo medicines, interactions, pharmacies and stock statuses are
  **illustrative** and labelled in the API/UI. They are not clinical evidence
  and never live stock.
- Demo-only evidence is shown as unverified and is never presented as approved
  clinical evidence. Production requires `MEDORA_ALLOW_UNVERIFIED_EVIDENCE=false`.
- Clinical wording is authoritative in English; kn/hi/te/ta responses carry a
  translation notice when a verified translation is unavailable.
- PDF reports are generated by the API (reportlab); the UI also offers a
  printable fallback.
- Email delivery, SMS, real pharmacy inventory and real professional
  verification are **not configured**. Pharmacy stock is never claimed live
  without a connected inventory source.
- Offline downloads are stored in this browser's `localStorage`; they are not a
  public cache and should only be used on a private device.
- No real patient data, `.env` files or secrets are committed.

## Phase 2 verification status

- Backend test suite: **60 passed** (`cd backend && ./.venv/Scripts/python.exe -m pytest -q`).
- Frontend production build: **passes** (`cd frontend && npm run build`, 703 kB chunk warning only).
- Supabase migrations/RLS were written and reviewed but **not executed against a live project** because no credentials were supplied.
- DailyMed/RxNorm/openFDA live ingestion was **not executed** (no outbound call was made here); SNOMED/UMLS remain disabled without licence/key.
- The UI was not clicked through end to end against a running API in this environment; the API was exercised with FastAPI's TestClient and a live uvicorn smoke test.

Repository: <https://github.com/bindhubvijaya2007-collab/Medora>
