# Security checklist

| Control | Status | Where |
| --- | --- | --- |
| Password hashing (scrypt, salted) | Implemented | `app/core/security.py` |
| No plain-text passwords | Implemented | only `password_hash` stored |
| JWT access tokens with issuer/audience/expiry | Implemented | `app/core/security.py` |
| Refresh tokens stored hashed, rotated on use | Implemented | `app/services/auth_service.py` |
| Session revocation / logout | Implemented | `/auth/logout`, `auth_sessions` |
| Login rate limiting and lockout | Implemented (in-process) | `app/core/rate_limit.py` |
| Role-based access control | Implemented | `app/core/authz.py`, route dependencies |
| Self-promotion to admin/professional blocked | Implemented (service + SQL trigger) | `auth_service`, `002_rls.sql` |
| Professional access requires consent + grant | Implemented | `authz.require_professional_access` |
| Supabase RLS | Provided, not executed here | `002_rls.sql` |
| Object ownership on every record | Implemented | services filter by `user_id` |
| CORS allow-list | Implemented | `app/main.py` |
| Security headers | Implemented | `app/main.py` |
| Request size limit | Implemented | `app/main.py` |
| File type/size validation, private storage | Implemented | `app/services/profile_service.py` |
| Uploaded files not publicly served | Implemented | authenticated download route |
| Generic error responses | Implemented | `app/core/errors.py` |
| Audit logging | Implemented | `app/services/audit_service.py` |
| Secrets from environment only | Implemented | `app/core/config.py` |
| Production config refuses demo/insecure defaults | Implemented | settings validator |
| Email verification tokens hashed, single-use | Implemented | `auth_service` |
| Password reset tokens hashed, single-use | Implemented | `auth_service` |
| SQL injection protection | Implemented | SQLAlchemy Core bound parameters |
| TLS to database | Required by connection string | `MEDORA_DATABASE_URL` |
| Penetration test / security certification | **Not done** | external requirement |
| Real email/SMS delivery | **Not configured** | simulated in prototype |
| Distributed rate limiting | **Not implemented** | in-process only; use a shared store in production |
| WAF / DDoS protection | **Not configured** | hosting responsibility |

No security certification is claimed. A deployment requires independent
security review.
