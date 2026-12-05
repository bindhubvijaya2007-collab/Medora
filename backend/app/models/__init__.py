"""Table registry used by the generic repository.

Every table required by the Phase 2 specification is exported here, alongside
the supporting tables needed for secure sessions, verification, professional
authorisation, reminders and report sharing.
"""

from __future__ import annotations

from sqlalchemy import Table

from app.models.base import metadata
from app.models.catalogue import (
    data_source_provenance,
    datasets,
    drug_interactions,
    ingredients,
    interaction_evidence,
    medicine_ingredients,
    medicines,
    model_versions,
)
from app.models.clinical import (
    allergy_history,
    documents,
    expert_reviews,
    feedback,
    health_measurements,
    health_reports,
    health_screenings,
    medical_history,
    medication_records,
    medication_reminders,
    report_shares,
)
from app.models.identity import (
    auth_sessions,
    deletion_requests,
    patient_access_grants,
    professional_profiles,
    profiles,
    users,
    verification_tokens,
)
from app.models.operations import (
    audit_logs,
    consent_records,
    ingestion_runs,
    medication_duplication_checks,
    notifications,
    offline_sync_records,
    pharmacies,
    pharmacy_inventory_updates,
    pharmacy_products,
    prediction_explanations,
    predictions,
)

TABLES: dict[str, Table] = {
    table.name: table
    for table in (
        users,
        profiles,
        medical_history,
        health_measurements,
        allergy_history,
        medicines,
        ingredients,
        medicine_ingredients,
        medication_records,
        drug_interactions,
        interaction_evidence,
        medication_duplication_checks,
        predictions,
        prediction_explanations,
        health_reports,
        health_screenings,
        model_versions,
        feedback,
        expert_reviews,
        documents,
        consent_records,
        audit_logs,
        datasets,
        data_source_provenance,
        pharmacies,
        pharmacy_products,
        pharmacy_inventory_updates,
        ingestion_runs,
        notifications,
        offline_sync_records,
        # supporting tables
        auth_sessions,
        verification_tokens,
        professional_profiles,
        patient_access_grants,
        medication_reminders,
        report_shares,
        deletion_requests,
    )
}

__all__ = ["TABLES", "metadata"]
