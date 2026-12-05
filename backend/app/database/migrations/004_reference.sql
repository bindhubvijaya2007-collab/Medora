-- MEDORA Phase 2 — reference rows only (no patient or demo data).
-- Apply after 003_indexes.sql.
--
-- These rows register the rule engines that produce automated results and the
-- approved data sources with their access/licensing status. No clinical
-- evidence, medicine record or patient record is inserted here.

begin;

insert into public.model_versions
  (id, name, version, kind, intended_purpose, limitations, status, model_card_path, dataset_id, evaluation, created_at)
values
  ('mdl-medora-allergy-engine-1-1-0', 'medora-allergy-engine', '1.1.0', 'rule',
   'Transparent ingredient/allergy comparison using inspectable rules.',
   'Not clinically validated. Decision support only; never a diagnosis and never a guarantee of safety.',
   'active', 'backend/governance/model_cards/allergy_engine.md', null,
   '{"status":"rule_based_no_statistical_evaluation"}'::jsonb, now()),
  ('mdl-medora-interaction-engine-1-1-0', 'medora-interaction-engine', '1.1.0', 'rule',
   'Ingredient-pair interaction checks against permitted evidence records.',
   'Not clinically validated. Absence of a finding is not proof of safety.',
   'active', 'backend/governance/model_cards/interaction_engine.md', null,
   '{"status":"rule_based_no_statistical_evaluation"}'::jsonb, now()),
  ('mdl-medora-duplication-engine-1-1-0', 'medora-duplication-engine', '1.1.0', 'rule',
   'Detect shared or equivalent active ingredients between two products.',
   'Does not determine whether duplication is clinically inappropriate.',
   'active', 'backend/governance/model_cards/duplication_engine.md', null,
   '{"status":"rule_based_no_statistical_evaluation"}'::jsonb, now()),
  ('mdl-medora-screening-engine-1-0-0', 'medora-screening-engine', '1.0.0', 'rule',
   'Symptom urgency classification using inspectable red-flag rules.',
   'Prototype criteria, pending clinical validation. No diagnosis, probability or confidence score.',
   'active', 'backend/governance/model_cards/screening_engine.md', null,
   '{"status":"rule_based_no_statistical_evaluation"}'::jsonb, now()),
  ('mdl-medora-screening-ml-0-1-0', 'medora-screening-ml', '0.1.0', 'ml',
   'Candidate triage model. No approved dataset or target definition exists, so it is not trained.',
   'No dataset, training, evaluation or performance claim. Must not be enabled without governance sign-off.',
   'untrained', 'backend/governance/model_cards/screening_ml_not_trained.md', null,
   '{"status":"not_trained","reason":"no_approved_dataset"}'::jsonb, now())
on conflict (id) do nothing;

insert into public.datasets
  (id, name, data_source_id, licence, permitted_use, row_count, verification_status, last_ingested_at, meta, created_at)
values
  ('ds-dailymed-medicines', 'DailyMed medicine labels', null,
   'Public domain US government work (NLM)', 'Medicine labelling with NLM attribution', 0,
   'unverified', null, '{"note":"Not ingested. Run the DailyMed ingestion CLI with network access."}'::jsonb, now()),
  ('ds-rxnorm-terminology', 'RxNorm terminology', null,
   'NLM RxNorm terms of service', 'Medicine name and ingredient normalisation', 0,
   'unverified', null, '{"note":"Not ingested. Run the RxNorm ingestion CLI."}'::jsonb, now()),
  ('ds-snomed-allergy', 'SNOMED CT allergy terminology', null,
   'SNOMED CT affiliate/member licence required', 'Allergy terminology', 0,
   'unverified', null, '{"note":"Blocked until a SNOMED CT licence is confirmed."}'::jsonb, now()),
  ('ds-umls-mapping', 'UMLS terminology mapping', null,
   'UMLS licence and API key required', 'Terminology mapping', 0,
   'unverified', null, '{"note":"Blocked until a UMLS API key is configured."}'::jsonb, now()),
  ('ds-faers-signals', 'openFDA FAERS adverse-event context', null,
   'Public domain US government work (FDA)', 'Adverse-event context only; reports are not proof of causation', 0,
   'unverified', null, '{"note":"Not ingested. FAERS is context, never confirmed causation or allergy."}'::jsonb, now()),
  ('ds-screening-training', 'Screening ML training dataset', null,
   null, null, 0,
   'unverified', null, '{"note":"No approved dataset. No model is trained."}'::jsonb, now())
on conflict (id) do nothing;

insert into public.data_source_provenance
  (id, dataset_id, source_name, source_url, source_identifier, retrieved_at, licence, permitted_use, terms_url, meta, created_at)
values
  ('src-dailymed', 'ds-dailymed-medicines', 'dailymed',
   'https://dailymed.nlm.nih.gov/dailymed/', null, now(),
   'Public domain US government work (NLM)', 'Medicine labelling with NLM attribution',
   'https://dailymed.nlm.nih.gov/dailymed/about-dailymed.cfm', '{}'::jsonb, now()),
  ('src-rxnorm', 'ds-rxnorm-terminology', 'rxnorm',
   'https://rxnav.nlm.nih.gov/', null, now(),
   'NLM RxNorm terms of service', 'Medicine name and ingredient normalisation',
   'https://www.nlm.nih.gov/research/umls/rxnorm/docs/termsofservice.html', '{}'::jsonb, now()),
  ('src-snomed', 'ds-snomed-allergy', 'snomed_ct',
   'https://www.snomed.org/', null, now(),
   'SNOMED CT affiliate/member licence required', 'Allergy terminology — disabled until licensed',
   'https://www.snomed.org/snomed-ct/get-snomed', '{}'::jsonb, now()),
  ('src-umls', 'ds-umls-mapping', 'umls',
   'https://www.nlm.nih.gov/research/umls/', null, now(),
   'UMLS licence and API key required', 'Terminology mapping — disabled until configured',
   'https://www.nlm.nih.gov/research/umls/knowledge_sources/metathesaurus/release/license_agreement.html', '{}'::jsonb, now()),
  ('src-faers', 'ds-faers-signals', 'openfda_faers',
   'https://open.fda.gov/data/faers/', null, now(),
   'Public domain US government work (FDA)', 'Adverse-event reporting context only',
   'https://open.fda.gov/terms/', '{}'::jsonb, now())
on conflict (id) do nothing;

commit;
