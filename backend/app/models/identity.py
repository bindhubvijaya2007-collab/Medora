"""Identity, session, professional-verification and account-lifecycle tables."""

from __future__ import annotations

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    ForeignKey,
    String,
    Table,
    Text,
    UniqueConstraint,
)

from app.models.base import JsonType, created_column, id_column, metadata, updated_column

users = Table(
    "users",
    metadata,
    id_column(),
    Column("email", String(320), nullable=False, unique=True),
    Column("username", String(64), nullable=False, unique=True),
    Column("full_name", String(200), nullable=False),
    Column("mobile", String(32), nullable=True),
    Column("password_hash", Text, nullable=False),
    Column("role", String(20), nullable=False, default="patient"),
    Column("email_verified", Boolean, nullable=False, default=False),
    Column("professional_verified", Boolean, nullable=False, default=False),
    Column("preferred_language", String(8), nullable=False, default="en"),
    Column("status", String(24), nullable=False, default="active"),
    # Reserved for linking a Supabase Auth identity (auth.uid()) when RLS is
    # exercised by a direct Supabase client. The FastAPI service enforces the
    # same ownership rules in app/core/authz.py.
    Column("supabase_user_id", String(36), nullable=True, unique=True),
    Column("last_login_at", DateTime(timezone=True), nullable=True),
    created_column(),
    updated_column(),
    Column("deleted_at", DateTime(timezone=True), nullable=True),
    CheckConstraint("role IN ('patient','doctor','pharmacist','admin')", name="ck_users_role"),
    CheckConstraint("status IN ('active','suspended','pending_deletion','deleted')", name="ck_users_status"),
    CheckConstraint("preferred_language IN ('kn','en','hi','te','ta')", name="ck_users_language"),
)

profiles = Table(
    "profiles",
    metadata,
    id_column(),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True),
    Column("date_of_birth", Date, nullable=True),
    Column("gender", String(32), nullable=True),
    Column("blood_group", String(8), nullable=True),
    Column("address", Text, nullable=True),
    Column("emergency_contact", JsonType, nullable=False, default=dict),
    Column("preferences", JsonType, nullable=False, default=dict),
    Column("member_since", Date, nullable=True),
    Column("height_cm", String(16), nullable=True),
    Column("weight_kg", String(16), nullable=True),
    created_column(),
    updated_column(),
)

auth_sessions = Table(
    "auth_sessions",
    metadata,
    id_column(),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("refresh_token_hash", String(64), nullable=False, unique=True),
    Column("device", String(200), nullable=True),
    Column("ip_hash", String(64), nullable=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False),
    Column("last_used_at", DateTime(timezone=True), nullable=True),
    Column("revoked_at", DateTime(timezone=True), nullable=True),
)

verification_tokens = Table(
    "verification_tokens",
    metadata,
    id_column(),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("purpose", String(24), nullable=False),
    Column("token_hash", String(64), nullable=False, unique=True),
    Column("created_at", DateTime(timezone=True), nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=False),
    Column("consumed_at", DateTime(timezone=True), nullable=True),
    CheckConstraint("purpose IN ('email_verify','password_reset')", name="ck_verification_purpose"),
)

professional_profiles = Table(
    "professional_profiles",
    metadata,
    id_column(),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False, unique=True),
    Column("registration_number", String(80), nullable=True),
    Column("specialty", String(120), nullable=True),
    Column("facility", String(200), nullable=True),
    Column("verification_status", String(24), nullable=False, default="pending"),
    Column("submitted_at", DateTime(timezone=True), nullable=False),
    Column("reviewed_by", String(36), ForeignKey("users.id"), nullable=True),
    Column("reviewed_at", DateTime(timezone=True), nullable=True),
    Column("rejection_reason", Text, nullable=True),
    Column("evidence_reference", String(200), nullable=True),
    created_column(),
    updated_column(),
    CheckConstraint(
        "verification_status IN ('pending','verified','rejected','suspended')",
        name="ck_professional_verification_status",
    ),
)

deletion_requests = Table(
    "deletion_requests",
    metadata,
    id_column(),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("reason", Text, nullable=True),
    Column("status", String(24), nullable=False, default="submitted"),
    Column("requested_at", DateTime(timezone=True), nullable=False),
    Column("processed_at", DateTime(timezone=True), nullable=True),
    CheckConstraint("status IN ('submitted','in_review','completed','rejected')", name="ck_deletion_status"),
)

patient_access_grants = Table(
    "patient_access_grants",
    metadata,
    id_column(),
    Column("patient_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("professional_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("scope", JsonType, nullable=False, default=list),
    Column("status", String(16), nullable=False, default="active"),
    Column("consent_record_id", String(36), ForeignKey("consent_records.id"), nullable=True),
    Column("granted_at", DateTime(timezone=True), nullable=False),
    Column("expires_at", DateTime(timezone=True), nullable=True),
    Column("revoked_at", DateTime(timezone=True), nullable=True),
    UniqueConstraint("patient_id", "professional_id", name="uq_patient_professional_grant"),
    CheckConstraint("status IN ('active','revoked','expired')", name="ck_access_grant_status"),
)

__all__ = [
    "users",
    "profiles",
    "auth_sessions",
    "verification_tokens",
    "professional_profiles",
    "deletion_requests",
    "patient_access_grants",
]
