# Audit and monitoring

* Audit writes: `app/services/audit_service.py`, called by authentication,
  record changes, checks, reports, professional actions, admin actions and sync.
* Storage: `audit_logs` (append-only). No clinical free text, tokens or
  passwords are written.
* Access: administrators can read audit rows (`/api/v1/admin/audit-logs` and
  RLS admin policy). Patients do not read audit internals.
* Monitoring: see `audit_event_catalogue.md` for recommended alerts.

No external monitoring/APM service is integrated. Production requires centralised
logs with retention, alerting and access review.
