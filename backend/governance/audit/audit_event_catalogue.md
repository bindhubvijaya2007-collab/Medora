# Audit event catalogue

Audit rows are append-only and contain no clinical free text. `actor_id`,
`actor_role`, `action`, `target_type`, `target_id`, `outcome`, hashed IP and
user agent are recorded.

| Action | Target | When |
| --- | --- | --- |
| `auth.register` | user | Account created |
| `auth.login` / `auth.login_failed` | user | Sign-in attempt |
| `auth.logout` | session | Session revoked |
| `auth.email_verified` | user | Verification token consumed |
| `auth.password_reset_requested` / `auth.password_reset` | user | Recovery flow |
| `auth.rate_limited` | user/ip | Lockout triggered |
| `profile.updated` | profile | Profile change |
| `consent.updated` | consent | Consent granted/withdrawn |
| `allergy.created` / `allergy.deleted` | allergy_history | Record change |
| `medication.created` / `medication.updated` | medication_records | Record change |
| `document.uploaded` / `document.downloaded` | document | File access |
| `medicine.allergy_checked` | medicine | Engine run |
| `interaction.checked` | user | Engine run |
| `duplication.checked` | user | Engine run |
| `screening.created` | screening | Screening run |
| `report.generated` / `report.downloaded` / `report.shared` | report | Report lifecycle |
| `review.requested` / `review.completed` | expert_review | Professional workflow |
| `admin.user_updated` / `admin.professional_verified` | user | Admin action |
| `sync.pushed` / `sync.conflict` | user | Offline sync |
| `account.deletion_requested` | user | Deletion workflow |
| `emergency.access` | user | Break-glass access (not enabled by default) |

## Access to audit data

* Patients do not see audit internals; they see their own security events through
  notifications.
* Administrators can read audit logs; every read of audit data should itself be
  audited in a production deployment.
* Audit rows are never updated or deleted by the application.

## Monitoring recommendations

* Alert on repeated `auth.login_failed`, `auth.rate_limited`,
  `professional.access_denied` and `sync.conflict` spikes.
* Review `admin.professional_verified` and role changes regularly.
* Retention: 24 months recommended; align with applicable law.
