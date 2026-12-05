"""Pharmacy directory, inventory, sync, notification and audit tables."""

from __future__ import annotations

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Table,
    Text,
)

from app.models.base import JsonType, created_column, id_column, metadata, updated_column

pharmacies = Table(
    "pharmacies",
    metadata,
    id_column(),
    Column("name", String(240), nullable=False),
    Column("address", Text, nullable=False),
    Column("phone", String(40), nullable=True),
    Column("hours", String(120), nullable=True),
    Column("latitude", Float, nullable=True),
    Column("longitude", Float, nullable=True),
    Column("integration_type", String(16), nullable=False, default="none"),
    Column("partner_ref", String(120), nullable=True),
    Column("distance_km", Float, nullable=True),
    Column("is_open_now", Boolean, nullable=True),
    Column("is_active", Boolean, nullable=False, default=True),
    created_column(),
    updated_column(),
    CheckConstraint(
        "integration_type IN ('connected','reported','none')",
        name="ck_pharmacy_integration",
    ),
)

pharmacy_products = Table(
    "pharmacy_products",
    metadata,
    id_column(),
    Column("pharmacy_id", String(36), ForeignKey("pharmacies.id", ondelete="CASCADE"), nullable=False),
    Column("medicine_id", String(36), ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False),
    Column("availability_status", String(24), nullable=False, default="unknown"),
    Column("last_reported_at", DateTime(timezone=True), nullable=True),
    Column("price_note", String(120), nullable=True),
    updated_column(),
    CheckConstraint(
        "availability_status IN ('confirmed','reported','out_of_stock','unknown')",
        name="ck_pharmacy_product_status",
    ),
)

pharmacy_inventory_updates = Table(
    "pharmacy_inventory_updates",
    metadata,
    id_column(),
    Column("pharmacy_product_id", String(36), ForeignKey("pharmacy_products.id", ondelete="CASCADE"), nullable=False),
    Column("status", String(24), nullable=False),
    Column("reported_by", String(120), nullable=True),
    Column("source", String(80), nullable=False),
    Column("reported_at", DateTime(timezone=True), nullable=False),
    Column("verified", Boolean, nullable=False, default=False),
    Column("notes", Text, nullable=True),
    created_column(),
    CheckConstraint(
        "status IN ('confirmed','reported','out_of_stock','unknown')",
        name="ck_inventory_update_status",
    ),
)

notifications = Table(
    "notifications",
    metadata,
    id_column(),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("type", String(40), nullable=False),
    Column("title", String(240), nullable=False),
    Column("body", Text, nullable=False),
    Column("link", String(300), nullable=True),
    Column("is_read", Boolean, nullable=False, default=False),
    Column("channel", String(16), nullable=False, default="in_app"),
    created_column(),
    CheckConstraint("channel IN ('in_app','email','sms')", name="ck_notification_channel"),
)

offline_sync_records = Table(
    "offline_sync_records",
    metadata,
    id_column(),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("record_type", String(48), nullable=False),
    Column("record_id", String(36), nullable=False),
    Column("client_version", Integer, nullable=False, default=1),
    Column("server_version", Integer, nullable=False, default=1),
    Column("checksum", String(64), nullable=True),
    Column("last_synced_at", DateTime(timezone=True), nullable=True),
    Column("status", String(16), nullable=False, default="synced"),
    Column("conflict", JsonType, nullable=True),
    created_column(),
    CheckConstraint("status IN ('synced','pending','conflict')", name="ck_sync_status"),
)

ingestion_runs = Table(
    "ingestion_runs",
    metadata,
    id_column(),
    Column("dataset_id", String(36), ForeignKey("datasets.id", ondelete="SET NULL"), nullable=True),
    Column("dataset_name", String(200), nullable=False),
    Column("status", String(32), nullable=False),
    Column("records", Integer, nullable=False, default=0),
    Column("rejected", Integer, nullable=False, default=0),
    Column("duration_seconds", Float, nullable=True),
    Column("started_at", DateTime(timezone=True), nullable=False),
    Column("completed_at", DateTime(timezone=True), nullable=True),
    Column("message", Text, nullable=True),
    created_column(),
    CheckConstraint(
        "status IN ('running','completed','completed_with_warnings','failed','not_configured')",
        name="ck_ingestion_status",
    ),
)

audit_logs = Table(
    "audit_logs",
    metadata,
    id_column(),
    Column("actor_id", String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True),
    Column("actor_role", String(20), nullable=True),
    Column("action", String(120), nullable=False),
    Column("target_type", String(80), nullable=True),
    Column("target_id", String(36), nullable=True),
    Column("outcome", String(16), nullable=False, default="success"),
    Column("ip_hash", String(64), nullable=True),
    Column("user_agent", String(300), nullable=True),
    Column("details", JsonType, nullable=False, default=dict),
    created_column(),
    CheckConstraint("outcome IN ('success','failure','denied')", name="ck_audit_outcome"),
)

consent_records = Table(
    "consent_records",
    metadata,
    id_column(),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("consent_type", String(60), nullable=False),
    Column("label", String(240), nullable=False),
    Column("status", String(16), nullable=False, default="granted"),
    Column("policy_version", String(24), nullable=False, default="2026-01"),
    Column("is_required", Boolean, nullable=False, default=False),
    Column("evidence", JsonType, nullable=False, default=dict),
    Column("updated_on", DateTime(timezone=True), nullable=False),
    created_column(),
    CheckConstraint("status IN ('granted','withdrawn')", name="ck_consent_status"),
)

predictions = Table(
    "predictions",
    metadata,
    id_column(),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("model_version_id", String(36), ForeignKey("model_versions.id"), nullable=True),
    Column("prediction_type", String(60), nullable=False),
    Column("target", String(120), nullable=True),
    Column("result_label", String(120), nullable=False),
    Column("payload", JsonType, nullable=False, default=dict),
    created_column(),
)

prediction_explanations = Table(
    "prediction_explanations",
    metadata,
    id_column(),
    Column("prediction_id", String(36), ForeignKey("predictions.id", ondelete="CASCADE"), nullable=False),
    Column("rationale", Text, nullable=False),
    Column("factors", JsonType, nullable=False, default=list),
    Column("sources", JsonType, nullable=False, default=list),
    Column("uncertainty", Text, nullable=True),
    Column("limitations", Text, nullable=True),
    created_column(),
)

medication_duplication_checks = Table(
    "medication_duplication_checks",
    metadata,
    id_column(),
    Column("user_id", String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False),
    Column("first_medicine_id", String(36), ForeignKey("medicines.id"), nullable=False),
    Column("second_medicine_id", String(36), ForeignKey("medicines.id"), nullable=False),
    Column("category", String(32), nullable=False),
    Column("shared_ingredients", JsonType, nullable=False, default=list),
    Column("strengths_differ", Boolean, nullable=False, default=False),
    Column("explanation", Text, nullable=False),
    Column("source", Text, nullable=True),
    Column("requires_review", Boolean, nullable=False, default=False),
    created_column(),
    CheckConstraint(
        "category IN ('confirmed','possible','none','insufficient')",
        name="ck_duplication_category",
    ),
)

__all__ = [
    "pharmacies",
    "pharmacy_products",
    "pharmacy_inventory_updates",
    "notifications",
    "offline_sync_records",
    "ingestion_runs",
    "audit_logs",
    "consent_records",
    "predictions",
    "prediction_explanations",
    "medication_duplication_checks",
]
