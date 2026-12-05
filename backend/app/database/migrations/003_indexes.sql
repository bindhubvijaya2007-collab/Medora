-- MEDORA Phase 2 — indexes for ownership lookups, clinical history and search.
-- Apply after 002_rls.sql.

begin;

create index if not exists idx_profiles_user on public.profiles (user_id);

create index if not exists idx_allergy_user on public.allergy_history (user_id, created_at desc);
create index if not exists idx_allergy_allergen on public.allergy_history (lower(allergen));

create index if not exists idx_medication_user on public.medication_records (user_id, active, started_on desc);
create index if not exists idx_medication_medicine on public.medication_records (medicine_id);

create index if not exists idx_history_user on public.medical_history (user_id, recorded_on desc);
create index if not exists idx_measurements_user on public.health_measurements (user_id, measured_on desc);

create index if not exists idx_medicines_name on public.medicines (lower(name));
create index if not exists idx_medicines_brand on public.medicines (lower(brand));
create index if not exists idx_medicines_source on public.medicines (source, source_id);
create index if not exists idx_medicines_active on public.medicines (is_active);

create index if not exists idx_medicine_ingredients_medicine on public.medicine_ingredients (medicine_id);
create index if not exists idx_medicine_ingredients_ingredient on public.medicine_ingredients (ingredient_id);
create unique index if not exists uq_medicine_ingredient_role
  on public.medicine_ingredients (medicine_id, ingredient_id, role);

create index if not exists idx_interaction_severity on public.drug_interactions (severity, clinical_review_status);
create index if not exists idx_interaction_evidence_interaction on public.interaction_evidence (interaction_id);
create index if not exists idx_interaction_evidence_pair
  on public.interaction_evidence (ingredient_a_id, ingredient_b_id);

create index if not exists idx_duplication_user on public.medication_duplication_checks (user_id, created_at desc);
create index if not exists idx_predictions_user on public.predictions (user_id, prediction_type, created_at desc);
create index if not exists idx_prediction_explanations_prediction on public.prediction_explanations (prediction_id);

create index if not exists idx_screenings_user on public.health_screenings (user_id, created_at desc);
create index if not exists idx_reports_user on public.health_reports (user_id, generated_at desc);
create index if not exists idx_report_shares_report on public.report_shares (report_id);
create index if not exists idx_report_shares_professional on public.report_shares (professional_id);

create index if not exists idx_reviews_patient on public.expert_reviews (patient_id, requested_on desc);
create index if not exists idx_reviews_status on public.expert_reviews (status, requested_on desc);
create index if not exists idx_reviews_assigned on public.expert_reviews (assigned_to);

create index if not exists idx_consents_user on public.consent_records (user_id, consent_type);
create unique index if not exists uq_consent_user_type
  on public.consent_records (user_id, consent_type, policy_version);

create index if not exists idx_audit_created on public.audit_logs (created_at desc);
create index if not exists idx_audit_actor on public.audit_logs (actor_id, created_at desc);
create index if not exists idx_audit_action on public.audit_logs (action);

create index if not exists idx_notifications_user on public.notifications (user_id, is_read, created_at desc);
create index if not exists idx_sessions_user on public.auth_sessions (user_id, revoked_at);
create index if not exists idx_sessions_expiry on public.auth_sessions (expires_at);

create index if not exists idx_sync_user on public.offline_sync_records (user_id, record_type);
create unique index if not exists uq_sync_record
  on public.offline_sync_records (user_id, record_type, record_id);

create index if not exists idx_grants_professional on public.patient_access_grants (professional_id, status);
create index if not exists idx_grants_patient on public.patient_access_grants (patient_id, status);

create index if not exists idx_pharmacies_active on public.pharmacies (is_active);
create unique index if not exists uq_pharmacy_product
  on public.pharmacy_products (pharmacy_id, medicine_id);
create index if not exists idx_inventory_updates_product on public.pharmacy_inventory_updates (pharmacy_product_id, reported_at desc);

create index if not exists idx_reminders_user on public.medication_reminders (user_id, status);
create index if not exists idx_documents_user on public.documents (user_id, uploaded_on desc);
create index if not exists idx_datasets_status on public.datasets (verification_status);
create index if not exists idx_provenance_source on public.data_source_provenance (source_name, retrieved_at desc);
create index if not exists idx_ingestion_dataset on public.ingestion_runs (dataset_id, started_at desc);
create index if not exists idx_feedback_user on public.feedback (user_id, created_at desc);

commit;
