"""Medicine catalogue, terminology, interaction evidence and provenance tables."""

from __future__ import annotations

from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Table,
    Text,
)

from app.models.base import JsonType, created_column, id_column, metadata, updated_column

medicines = Table(
    "medicines",
    metadata,
    id_column(),
    # Provenance of the record itself: dailymed | rxnorm | demo_catalogue
    Column("source", String(32), nullable=False),
    Column("source_id", String(120), nullable=True),
    Column("rxnorm_cui", String(32), nullable=True),
    Column("name", String(240), nullable=False),
    Column("brand", String(240), nullable=True),
    Column("strength", String(120), nullable=True),
    Column("form", String(80), nullable=True),
    Column("manufacturer", String(240), nullable=True),
    Column("prescription_only", Boolean, nullable=True),
    Column("label_warnings", JsonType, nullable=False, default=dict),
    Column("local_names", JsonType, nullable=False, default=dict),
    Column("data_completeness", String(24), nullable=False, default="complete"),
    Column("provenance_id", String(36), ForeignKey("data_source_provenance.id"), nullable=True),
    Column("retrieved_at", DateTime(timezone=True), nullable=True),
    Column("is_active", Boolean, nullable=False, default=True),
    Column("retired_at", DateTime(timezone=True), nullable=True),
    created_column(),
    updated_column(),
    CheckConstraint(
        "data_completeness IN ('complete','partial','ingredients_missing','unverified')",
        name="ck_medicines_completeness",
    ),
)

ingredients = Table(
    "ingredients",
    metadata,
    id_column(),
    Column("canonical_name", String(240), nullable=False),
    Column("normalized_name", String(240), nullable=False, unique=True),
    Column("rxcui", String(32), nullable=True),
    Column("unii", String(32), nullable=True),
    Column("snomed_code", String(64), nullable=True),
    Column("umls_cui", String(32), nullable=True),
    Column("ingredient_class", String(120), nullable=True),
    Column("cross_reactivity_group", String(120), nullable=True),
    Column("terminology_source", String(120), nullable=True),
    Column("is_active", Boolean, nullable=False, default=True),
    created_column(),
    updated_column(),
)

medicine_ingredients = Table(
    "medicine_ingredients",
    metadata,
    id_column(),
    Column("medicine_id", String(36), ForeignKey("medicines.id", ondelete="CASCADE"), nullable=False),
    Column("ingredient_id", String(36), ForeignKey("ingredients.id", ondelete="RESTRICT"), nullable=False),
    Column("role", String(16), nullable=False),  # active | inactive
    Column("strength_value", Float, nullable=True),
    Column("strength_unit", String(24), nullable=True),
    Column("source_identifier", String(160), nullable=True),
    created_column(),
    CheckConstraint("role IN ('active','inactive')", name="ck_medicine_ingredient_role"),
)

drug_interactions = Table(
    "drug_interactions",
    metadata,
    id_column(),
    Column("interaction_code", String(120), nullable=False, unique=True),
    Column("description", Text, nullable=False),
    Column("severity", String(16), nullable=False),
    Column("clinical_review_status", String(24), nullable=False, default="unreviewed"),
    Column("explanation", Text, nullable=True),
    Column("effects", Text, nullable=True),
    Column("limitations", Text, nullable=True),
    Column("source", Text, nullable=False),
    Column("source_identifier", String(160), nullable=True),
    Column("evidence_level", String(80), nullable=True),
    Column("permitted_use", String(240), nullable=True),
    Column("is_demo", Boolean, nullable=False, default=False),
    Column("last_verified_at", Date, nullable=True),
    created_column(),
    updated_column(),
    CheckConstraint("severity IN ('major','moderate','minor','unknown')", name="ck_interaction_severity"),
    CheckConstraint(
        "clinical_review_status IN ('approved','pending_review','unreviewed','demo_only','rejected')",
        name="ck_interaction_review_status",
    ),
)

interaction_evidence = Table(
    "interaction_evidence",
    metadata,
    id_column(),
    Column("interaction_id", String(36), ForeignKey("drug_interactions.id", ondelete="CASCADE"), nullable=False),
    Column("ingredient_a_id", String(36), ForeignKey("ingredients.id"), nullable=False),
    Column("ingredient_b_id", String(36), ForeignKey("ingredients.id"), nullable=False),
    Column("evidence_source", String(240), nullable=False),
    Column("reference_url", String(500), nullable=True),
    Column("retrieved_at", DateTime(timezone=True), nullable=False),
    Column("licence", String(240), nullable=True),
    Column("permitted_use", String(240), nullable=True),
    Column("notes", Text, nullable=True),
    created_column(),
)

datasets = Table(
    "datasets",
    metadata,
    id_column(),
    Column("name", String(200), nullable=False),
    Column("data_source_id", String(36), nullable=True),
    Column("licence", String(240), nullable=True),
    Column("permitted_use", String(240), nullable=True),
    Column("row_count", Integer, nullable=False, default=0),
    Column("verification_status", String(24), nullable=False, default="unverified"),
    Column("last_ingested_at", DateTime(timezone=True), nullable=True),
    Column("meta", JsonType, nullable=False, default=dict),
    created_column(),
    CheckConstraint(
        "verification_status IN ('verified','unverified','demo','rejected')",
        name="ck_dataset_verification",
    ),
)

data_source_provenance = Table(
    "data_source_provenance",
    metadata,
    id_column(),
    Column("dataset_id", String(36), ForeignKey("datasets.id", ondelete="SET NULL"), nullable=True),
    # dailymed | rxnorm | snomed_ct | umls | openfda_faers | demo_catalogue
    Column("source_name", String(80), nullable=False),
    Column("source_url", String(500), nullable=True),
    Column("source_identifier", String(200), nullable=True),
    Column("retrieved_at", DateTime(timezone=True), nullable=False),
    Column("licence", String(240), nullable=True),
    Column("permitted_use", String(240), nullable=True),
    Column("terms_url", String(500), nullable=True),
    Column("meta", JsonType, nullable=False, default=dict),
    created_column(),
)

model_versions = Table(
    "model_versions",
    metadata,
    id_column(),
    Column("name", String(160), nullable=False),
    Column("version", String(40), nullable=False),
    Column("kind", String(16), nullable=False),  # rule | ml
    Column("intended_purpose", Text, nullable=False),
    Column("limitations", Text, nullable=True),
    Column("status", String(16), nullable=False, default="active"),
    Column("model_card_path", String(240), nullable=True),
    Column("dataset_id", String(36), ForeignKey("datasets.id"), nullable=True),
    Column("evaluation", JsonType, nullable=False, default=dict),
    Column("created_at", DateTime(timezone=True), nullable=False),
    CheckConstraint("kind IN ('rule','ml')", name="ck_model_kind"),
    CheckConstraint("status IN ('active','untrained','shadow','retired')", name="ck_model_status"),
)

__all__ = [
    "medicines",
    "ingredients",
    "medicine_ingredients",
    "drug_interactions",
    "interaction_evidence",
    "datasets",
    "data_source_provenance",
    "model_versions",
]
