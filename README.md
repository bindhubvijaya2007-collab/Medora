# MEDORA — Multilingual Medicine Safety Platform

MEDORA is a multilingual medicine-safety and personal health-record web app for patients, doctors, pharmacists and administrators. **Phase 1 is frontend-only**: React + Vite, calling a clearly labelled mock data layer with the same interfaces a real API will use in Phase 2.

> MEDORA provides health information and decision support. It does not diagnose conditions, prescribe treatment, validate a medicine as safe, or replace a doctor, pharmacist or emergency service. Demo data is labelled throughout; it is not live clinical information or pharmacy stock.

## Stack

- React 18, React Router 6, Vite 5
- Tailwind CSS 3, `lucide-react` icons
- Plain `fetch` transport in `src/services/api.js` (`VITE_USE_MOCK_API=false` switches to a real `VITE_API_BASE_URL`)
- No backend, database or external service is required in this phase

## Run locally

```bash
cd frontend
npm install
npm run dev        # http://127.0.0.1:5173
npm run build      # production build
npm run preview    # preview the build
```

Copy `frontend/.env.example` to `frontend/.env` only if you want to point the app at a real API. Never commit `.env`.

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
frontend/
  public/                  static assets
  src/
    components/
      charts/              dependency-free SVG charts
      layout/              AppLayout, AuthLayout, PublicLayout, ProtectedRoute, PageHeader
      shared/              clinical callouts, data-origin badges, medicine select
      ui/                  buttons, cards, forms, feedback, tables, tabs, toggle, modal
    context/               AuthContext, DataContext, ToastContext
    hooks/                 online status, local storage, API resource
    i18n/                  languages, provider, dictionaries (en, kn, hi, te, ta)
    pages/                 admin, auth, patient, professional, public
    services/              api.js (all service functions), mockData.js, storage.js
    styles/                Tailwind entry
    utils/                 formatting, validation, medicine helpers, export/print
    App.jsx                route tree with role protection
    main.jsx               providers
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

## Demo data and limitations

- All medicines, interactions, pharmacies, patients, staff, audit entries and stock statuses are **illustrative demo data** defined in `src/services/mockData.js`.
- PDF export uses a print-ready document and the browser's “Save as PDF”; no PDF library or server is involved.
- Email verification, password reset and uploads are simulated.
- Offline downloads are stored in this browser's `localStorage`; they are not a public cache and should only be used on a private device.
- Charts and trend lines are derived only from recorded demo data.
- No real patient data, `.env` files or secrets are committed.

Repository: <https://github.com/bindhubvijaya2007-collab/Medora>
