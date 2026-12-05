-- MEDORA Phase 2 — initial Supabase PostgreSQL schema
--
-- Generated from the SQLAlchemy Core models in backend/app/models so the
-- database and the application cannot drift. Reviewed for the Phase 2 build.
--
-- Apply in the Supabase SQL editor (or with psql) in this order:
--   001_schema.sql -> 002_rls.sql -> 003_indexes.sql -> 004_reference.sql
--
-- Notes:
-- * All identifiers are text UUIDs because the FastAPI service owns identity;
--   see 002_rls.sql for how Supabase Auth identities are linked.
-- * JSON columns use JSONB on PostgreSQL.
-- * Timestamps are timezone-aware (timestamptz).
-- * No demo or patient data is created by this migration.

begin;

CREATE TABLE datasets (
	id VARCHAR(36) NOT NULL,
	name VARCHAR(200) NOT NULL,
	data_source_id VARCHAR(36),
	licence VARCHAR(240),
	permitted_use VARCHAR(240),
	row_count INTEGER NOT NULL,
	verification_status VARCHAR(24) NOT NULL,
	last_ingested_at TIMESTAMP WITH TIME ZONE,
	meta JSONB NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_dataset_verification CHECK (verification_status IN ('verified','unverified','demo','rejected'))
);

CREATE TABLE drug_interactions (
	id VARCHAR(36) NOT NULL,
	interaction_code VARCHAR(120) NOT NULL,
	description TEXT NOT NULL,
	severity VARCHAR(16) NOT NULL,
	clinical_review_status VARCHAR(24) NOT NULL,
	explanation TEXT,
	effects TEXT,
	limitations TEXT,
	source TEXT NOT NULL,
	source_identifier VARCHAR(160),
	evidence_level VARCHAR(80),
	permitted_use VARCHAR(240),
	is_demo BOOLEAN NOT NULL,
	last_verified_at DATE,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_interaction_severity CHECK (severity IN ('major','moderate','minor','unknown')),
	CONSTRAINT ck_interaction_review_status CHECK (clinical_review_status IN ('approved','pending_review','unreviewed','demo_only','rejected')),
	UNIQUE (interaction_code)
);

CREATE TABLE ingredients (
	id VARCHAR(36) NOT NULL,
	canonical_name VARCHAR(240) NOT NULL,
	normalized_name VARCHAR(240) NOT NULL,
	rxcui VARCHAR(32),
	unii VARCHAR(32),
	snomed_code VARCHAR(64),
	umls_cui VARCHAR(32),
	ingredient_class VARCHAR(120),
	cross_reactivity_group VARCHAR(120),
	terminology_source VARCHAR(120),
	is_active BOOLEAN NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (normalized_name)
);

CREATE TABLE pharmacies (
	id VARCHAR(36) NOT NULL,
	name VARCHAR(240) NOT NULL,
	address TEXT NOT NULL,
	phone VARCHAR(40),
	hours VARCHAR(120),
	latitude FLOAT,
	longitude FLOAT,
	integration_type VARCHAR(16) NOT NULL,
	partner_ref VARCHAR(120),
	distance_km FLOAT,
	is_open_now BOOLEAN,
	is_active BOOLEAN NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_pharmacy_integration CHECK (integration_type IN ('connected','reported','none'))
);

CREATE TABLE users (
	id VARCHAR(36) NOT NULL,
	email VARCHAR(320) NOT NULL,
	username VARCHAR(64) NOT NULL,
	full_name VARCHAR(200) NOT NULL,
	mobile VARCHAR(32),
	password_hash TEXT NOT NULL,
	role VARCHAR(20) NOT NULL,
	email_verified BOOLEAN NOT NULL,
	professional_verified BOOLEAN NOT NULL,
	preferred_language VARCHAR(8) NOT NULL,
	status VARCHAR(24) NOT NULL,
	supabase_user_id VARCHAR(36),
	last_login_at TIMESTAMP WITH TIME ZONE,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	deleted_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	CONSTRAINT ck_users_role CHECK (role IN ('patient','doctor','pharmacist','admin')),
	CONSTRAINT ck_users_status CHECK (status IN ('active','suspended','pending_deletion','deleted')),
	CONSTRAINT ck_users_language CHECK (preferred_language IN ('kn','en','hi','te','ta')),
	UNIQUE (email),
	UNIQUE (username),
	UNIQUE (supabase_user_id)
);

CREATE TABLE allergy_history (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	allergen VARCHAR(240) NOT NULL,
	snomed_code VARCHAR(64),
	umls_cui VARCHAR(32),
	allergy_type VARCHAR(16) NOT NULL,
	reaction TEXT,
	severity VARCHAR(16) NOT NULL,
	date_of_reaction DATE,
	medicine_or_substance VARCHAR(240),
	professional_confirmed BOOLEAN NOT NULL,
	confirmed_by_user_id VARCHAR(36),
	notes TEXT,
	document_ref VARCHAR(240),
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	deleted_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	CONSTRAINT ck_allergy_type CHECK (allergy_type IN ('known','suspected')),
	CONSTRAINT ck_allergy_severity CHECK (severity IN ('mild','moderate','severe','unknown')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(confirmed_by_user_id) REFERENCES users (id)
);

CREATE TABLE audit_logs (
	id VARCHAR(36) NOT NULL,
	actor_id VARCHAR(36),
	actor_role VARCHAR(20),
	action VARCHAR(120) NOT NULL,
	target_type VARCHAR(80),
	target_id VARCHAR(36),
	outcome VARCHAR(16) NOT NULL,
	ip_hash VARCHAR(64),
	user_agent VARCHAR(300),
	details JSONB NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_audit_outcome CHECK (outcome IN ('success','failure','denied')),
	FOREIGN KEY(actor_id) REFERENCES users (id) ON DELETE SET NULL
);

CREATE TABLE auth_sessions (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	refresh_token_hash VARCHAR(64) NOT NULL,
	device VARCHAR(200),
	ip_hash VARCHAR(64),
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
	last_used_at TIMESTAMP WITH TIME ZONE,
	revoked_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	UNIQUE (refresh_token_hash)
);

CREATE TABLE consent_records (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	consent_type VARCHAR(60) NOT NULL,
	label VARCHAR(240) NOT NULL,
	status VARCHAR(16) NOT NULL,
	policy_version VARCHAR(24) NOT NULL,
	is_required BOOLEAN NOT NULL,
	evidence JSONB NOT NULL,
	updated_on TIMESTAMP WITH TIME ZONE NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_consent_status CHECK (status IN ('granted','withdrawn')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE data_source_provenance (
	id VARCHAR(36) NOT NULL,
	dataset_id VARCHAR(36),
	source_name VARCHAR(80) NOT NULL,
	source_url VARCHAR(500),
	source_identifier VARCHAR(200),
	retrieved_at TIMESTAMP WITH TIME ZONE NOT NULL,
	licence VARCHAR(240),
	permitted_use VARCHAR(240),
	terms_url VARCHAR(500),
	meta JSONB NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(dataset_id) REFERENCES datasets (id) ON DELETE SET NULL
);

CREATE TABLE deletion_requests (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	reason TEXT,
	status VARCHAR(24) NOT NULL,
	requested_at TIMESTAMP WITH TIME ZONE NOT NULL,
	processed_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	CONSTRAINT ck_deletion_status CHECK (status IN ('submitted','in_review','completed','rejected')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE documents (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	name VARCHAR(240) NOT NULL,
	category VARCHAR(40) NOT NULL,
	content_type VARCHAR(120) NOT NULL,
	size_bytes INTEGER NOT NULL,
	storage_path VARCHAR(400) NOT NULL,
	checksum VARCHAR(64),
	source VARCHAR(24) NOT NULL,
	uploaded_on DATE NOT NULL,
	deleted_at TIMESTAMP WITH TIME ZONE,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_document_category CHECK (category IN ('laboratory','prescription','clinical_note','allergy_evidence','other')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE expert_reviews (
	id VARCHAR(36) NOT NULL,
	patient_id VARCHAR(36) NOT NULL,
	professional_id VARCHAR(36),
	subject VARCHAR(240) NOT NULL,
	component VARCHAR(24) NOT NULL,
	severity VARCHAR(16) NOT NULL,
	status VARCHAR(24) NOT NULL,
	automated_finding TEXT,
	patient_message TEXT,
	professional_decision TEXT,
	notes TEXT,
	source VARCHAR(240),
	evidence_reviewed JSONB NOT NULL,
	assigned_to VARCHAR(36),
	requested_on TIMESTAMP WITH TIME ZONE NOT NULL,
	completed_on TIMESTAMP WITH TIME ZONE,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_review_component CHECK (component IN ('allergy','interaction','duplication','screening','medication','report')),
	CONSTRAINT ck_review_status CHECK (status IN ('pending','in_progress','completed','cancelled')),
	CONSTRAINT ck_review_severity CHECK (severity IN ('info','moderate','major','critical')),
	FOREIGN KEY(patient_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(professional_id) REFERENCES users (id),
	FOREIGN KEY(assigned_to) REFERENCES users (id)
);

CREATE TABLE feedback (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	target_type VARCHAR(60) NOT NULL,
	target_id VARCHAR(36),
	rating INTEGER,
	comment TEXT,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_feedback_rating CHECK (rating IS NULL OR (rating BETWEEN 1 AND 5)),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE health_measurements (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	label VARCHAR(120) NOT NULL,
	value VARCHAR(80) NOT NULL,
	unit VARCHAR(40),
	measured_on DATE,
	source VARCHAR(120),
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE health_reports (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	period_from DATE,
	period_to DATE,
	report_payload JSONB NOT NULL,
	status VARCHAR(16) NOT NULL,
	version INTEGER NOT NULL,
	generated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	shared_with JSONB NOT NULL,
	pdf_storage_path VARCHAR(300),
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_report_status CHECK (status IN ('generated','revoked')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE ingestion_runs (
	id VARCHAR(36) NOT NULL,
	dataset_id VARCHAR(36),
	dataset_name VARCHAR(200) NOT NULL,
	status VARCHAR(32) NOT NULL,
	records INTEGER NOT NULL,
	rejected INTEGER NOT NULL,
	duration_seconds FLOAT,
	started_at TIMESTAMP WITH TIME ZONE NOT NULL,
	completed_at TIMESTAMP WITH TIME ZONE,
	message TEXT,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_ingestion_status CHECK (status IN ('running','completed','completed_with_warnings','failed','not_configured')),
	FOREIGN KEY(dataset_id) REFERENCES datasets (id) ON DELETE SET NULL
);

CREATE TABLE interaction_evidence (
	id VARCHAR(36) NOT NULL,
	interaction_id VARCHAR(36) NOT NULL,
	ingredient_a_id VARCHAR(36) NOT NULL,
	ingredient_b_id VARCHAR(36) NOT NULL,
	evidence_source VARCHAR(240) NOT NULL,
	reference_url VARCHAR(500),
	retrieved_at TIMESTAMP WITH TIME ZONE NOT NULL,
	licence VARCHAR(240),
	permitted_use VARCHAR(240),
	notes TEXT,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(interaction_id) REFERENCES drug_interactions (id) ON DELETE CASCADE,
	FOREIGN KEY(ingredient_a_id) REFERENCES ingredients (id),
	FOREIGN KEY(ingredient_b_id) REFERENCES ingredients (id)
);

CREATE TABLE medical_history (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	condition_name VARCHAR(240) NOT NULL,
	condition_type VARCHAR(16) NOT NULL,
	recorded_by VARCHAR(200),
	recorded_on DATE,
	notes TEXT,
	status VARCHAR(16) NOT NULL,
	source VARCHAR(24) NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	deleted_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	CONSTRAINT ck_condition_type CHECK (condition_type IN ('patient','clinician')),
	CONSTRAINT ck_condition_status CHECK (status IN ('active','resolved','historical')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE model_versions (
	id VARCHAR(36) NOT NULL,
	name VARCHAR(160) NOT NULL,
	version VARCHAR(40) NOT NULL,
	kind VARCHAR(16) NOT NULL,
	intended_purpose TEXT NOT NULL,
	limitations TEXT,
	status VARCHAR(16) NOT NULL,
	model_card_path VARCHAR(240),
	dataset_id VARCHAR(36),
	evaluation JSONB NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_model_kind CHECK (kind IN ('rule','ml')),
	CONSTRAINT ck_model_status CHECK (status IN ('active','untrained','shadow','retired')),
	FOREIGN KEY(dataset_id) REFERENCES datasets (id)
);

CREATE TABLE notifications (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	type VARCHAR(40) NOT NULL,
	title VARCHAR(240) NOT NULL,
	body TEXT NOT NULL,
	link VARCHAR(300),
	is_read BOOLEAN NOT NULL,
	channel VARCHAR(16) NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_notification_channel CHECK (channel IN ('in_app','email','sms')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE offline_sync_records (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	record_type VARCHAR(48) NOT NULL,
	record_id VARCHAR(36) NOT NULL,
	client_version INTEGER NOT NULL,
	server_version INTEGER NOT NULL,
	checksum VARCHAR(64),
	last_synced_at TIMESTAMP WITH TIME ZONE,
	status VARCHAR(16) NOT NULL,
	conflict JSONB,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_sync_status CHECK (status IN ('synced','pending','conflict')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE professional_profiles (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	registration_number VARCHAR(80),
	specialty VARCHAR(120),
	facility VARCHAR(200),
	verification_status VARCHAR(24) NOT NULL,
	submitted_at TIMESTAMP WITH TIME ZONE NOT NULL,
	reviewed_by VARCHAR(36),
	reviewed_at TIMESTAMP WITH TIME ZONE,
	rejection_reason TEXT,
	evidence_reference VARCHAR(200),
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_professional_verification_status CHECK (verification_status IN ('pending','verified','rejected','suspended')),
	UNIQUE (user_id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(reviewed_by) REFERENCES users (id)
);

CREATE TABLE profiles (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	date_of_birth DATE,
	gender VARCHAR(32),
	blood_group VARCHAR(8),
	address TEXT,
	emergency_contact JSONB NOT NULL,
	preferences JSONB NOT NULL,
	member_since DATE,
	height_cm VARCHAR(16),
	weight_kg VARCHAR(16),
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	UNIQUE (user_id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE
);

CREATE TABLE verification_tokens (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	purpose VARCHAR(24) NOT NULL,
	token_hash VARCHAR(64) NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	expires_at TIMESTAMP WITH TIME ZONE NOT NULL,
	consumed_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	CONSTRAINT ck_verification_purpose CHECK (purpose IN ('email_verify','password_reset')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	UNIQUE (token_hash)
);

CREATE TABLE health_screenings (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	symptoms JSONB NOT NULL,
	duration_text VARCHAR(80),
	duration_days FLOAT,
	severity VARCHAR(16),
	history TEXT,
	area VARCHAR(160),
	level VARCHAR(16) NOT NULL,
	criteria_version VARCHAR(40) NOT NULL,
	result JSONB NOT NULL,
	consent_record_id VARCHAR(36),
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_screening_level CHECK (level IN ('low','moderate','high','urgent')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(consent_record_id) REFERENCES consent_records (id)
);

CREATE TABLE medicines (
	id VARCHAR(36) NOT NULL,
	source VARCHAR(32) NOT NULL,
	source_id VARCHAR(120),
	rxnorm_cui VARCHAR(32),
	name VARCHAR(240) NOT NULL,
	brand VARCHAR(240),
	strength VARCHAR(120),
	form VARCHAR(80),
	manufacturer VARCHAR(240),
	prescription_only BOOLEAN,
	label_warnings JSONB NOT NULL,
	local_names JSONB NOT NULL,
	data_completeness VARCHAR(24) NOT NULL,
	provenance_id VARCHAR(36),
	retrieved_at TIMESTAMP WITH TIME ZONE,
	is_active BOOLEAN NOT NULL,
	retired_at TIMESTAMP WITH TIME ZONE,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_medicines_completeness CHECK (data_completeness IN ('complete','partial','ingredients_missing','unverified')),
	FOREIGN KEY(provenance_id) REFERENCES data_source_provenance (id)
);

CREATE TABLE patient_access_grants (
	id VARCHAR(36) NOT NULL,
	patient_id VARCHAR(36) NOT NULL,
	professional_id VARCHAR(36) NOT NULL,
	scope JSONB NOT NULL,
	status VARCHAR(16) NOT NULL,
	consent_record_id VARCHAR(36),
	granted_at TIMESTAMP WITH TIME ZONE NOT NULL,
	expires_at TIMESTAMP WITH TIME ZONE,
	revoked_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	CONSTRAINT uq_patient_professional_grant UNIQUE (patient_id, professional_id),
	CONSTRAINT ck_access_grant_status CHECK (status IN ('active','revoked','expired')),
	FOREIGN KEY(patient_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(professional_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(consent_record_id) REFERENCES consent_records (id)
);

CREATE TABLE predictions (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	model_version_id VARCHAR(36),
	prediction_type VARCHAR(60) NOT NULL,
	target VARCHAR(120),
	result_label VARCHAR(120) NOT NULL,
	payload JSONB NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(model_version_id) REFERENCES model_versions (id)
);

CREATE TABLE report_shares (
	id VARCHAR(36) NOT NULL,
	report_id VARCHAR(36) NOT NULL,
	patient_id VARCHAR(36) NOT NULL,
	professional_id VARCHAR(36) NOT NULL,
	consent_record_id VARCHAR(36) NOT NULL,
	scope JSONB NOT NULL,
	shared_at TIMESTAMP WITH TIME ZONE NOT NULL,
	expires_at TIMESTAMP WITH TIME ZONE,
	revoked_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	FOREIGN KEY(report_id) REFERENCES health_reports (id) ON DELETE CASCADE,
	FOREIGN KEY(patient_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(professional_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(consent_record_id) REFERENCES consent_records (id)
);

CREATE TABLE medication_duplication_checks (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	first_medicine_id VARCHAR(36) NOT NULL,
	second_medicine_id VARCHAR(36) NOT NULL,
	category VARCHAR(32) NOT NULL,
	shared_ingredients JSONB NOT NULL,
	strengths_differ BOOLEAN NOT NULL,
	explanation TEXT NOT NULL,
	source TEXT,
	requires_review BOOLEAN NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_duplication_category CHECK (category IN ('confirmed','possible','none','insufficient')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(first_medicine_id) REFERENCES medicines (id),
	FOREIGN KEY(second_medicine_id) REFERENCES medicines (id)
);

CREATE TABLE medication_records (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	medicine_id VARCHAR(36),
	name VARCHAR(240) NOT NULL,
	brand VARCHAR(240),
	strength VARCHAR(120),
	form VARCHAR(80),
	dosage VARCHAR(240),
	frequency VARCHAR(40),
	times JSONB NOT NULL,
	started_on DATE,
	ended_on DATE,
	prescribed_by VARCHAR(200),
	source VARCHAR(24) NOT NULL,
	reason TEXT,
	active BOOLEAN NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	deleted_at TIMESTAMP WITH TIME ZONE,
	PRIMARY KEY (id),
	CONSTRAINT ck_medication_source CHECK (source IN ('patient','professional','imported')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(medicine_id) REFERENCES medicines (id)
);

CREATE TABLE medication_reminders (
	id VARCHAR(36) NOT NULL,
	user_id VARCHAR(36) NOT NULL,
	medicine_id VARCHAR(36),
	medicine_name VARCHAR(240) NOT NULL,
	dose VARCHAR(120),
	frequency VARCHAR(40),
	times JSONB NOT NULL,
	start_date DATE,
	end_date DATE,
	status VARCHAR(16) NOT NULL,
	notes TEXT,
	confirmed_by VARCHAR(200),
	created_by VARCHAR(16) NOT NULL,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_reminder_status CHECK (status IN ('active','paused','stopped')),
	CONSTRAINT ck_reminder_creator CHECK (created_by IN ('patient','professional')),
	FOREIGN KEY(user_id) REFERENCES users (id) ON DELETE CASCADE,
	FOREIGN KEY(medicine_id) REFERENCES medicines (id)
);

CREATE TABLE medicine_ingredients (
	id VARCHAR(36) NOT NULL,
	medicine_id VARCHAR(36) NOT NULL,
	ingredient_id VARCHAR(36) NOT NULL,
	role VARCHAR(16) NOT NULL,
	strength_value FLOAT,
	strength_unit VARCHAR(24),
	source_identifier VARCHAR(160),
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_medicine_ingredient_role CHECK (role IN ('active','inactive')),
	FOREIGN KEY(medicine_id) REFERENCES medicines (id) ON DELETE CASCADE,
	FOREIGN KEY(ingredient_id) REFERENCES ingredients (id) ON DELETE RESTRICT
);

CREATE TABLE pharmacy_products (
	id VARCHAR(36) NOT NULL,
	pharmacy_id VARCHAR(36) NOT NULL,
	medicine_id VARCHAR(36) NOT NULL,
	availability_status VARCHAR(24) NOT NULL,
	last_reported_at TIMESTAMP WITH TIME ZONE,
	price_note VARCHAR(120),
	updated_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_pharmacy_product_status CHECK (availability_status IN ('confirmed','reported','out_of_stock','unknown')),
	FOREIGN KEY(pharmacy_id) REFERENCES pharmacies (id) ON DELETE CASCADE,
	FOREIGN KEY(medicine_id) REFERENCES medicines (id) ON DELETE CASCADE
);

CREATE TABLE prediction_explanations (
	id VARCHAR(36) NOT NULL,
	prediction_id VARCHAR(36) NOT NULL,
	rationale TEXT NOT NULL,
	factors JSONB NOT NULL,
	sources JSONB NOT NULL,
	uncertainty TEXT,
	limitations TEXT,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	FOREIGN KEY(prediction_id) REFERENCES predictions (id) ON DELETE CASCADE
);

CREATE TABLE pharmacy_inventory_updates (
	id VARCHAR(36) NOT NULL,
	pharmacy_product_id VARCHAR(36) NOT NULL,
	status VARCHAR(24) NOT NULL,
	reported_by VARCHAR(120),
	source VARCHAR(80) NOT NULL,
	reported_at TIMESTAMP WITH TIME ZONE NOT NULL,
	verified BOOLEAN NOT NULL,
	notes TEXT,
	created_at TIMESTAMP WITH TIME ZONE NOT NULL,
	PRIMARY KEY (id),
	CONSTRAINT ck_inventory_update_status CHECK (status IN ('confirmed','reported','out_of_stock','unknown')),
	FOREIGN KEY(pharmacy_product_id) REFERENCES pharmacy_products (id) ON DELETE CASCADE
);

commit;
