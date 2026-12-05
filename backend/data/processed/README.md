# Processed data

`demo_catalogue.json` is the **Phase 1 illustrative demo catalogue**. It powers
the demo accounts and UI only.

* It is labelled `demo_catalogue` provenance and `demo_only` clinical review.
* It is **not** clinical evidence, not a licensed terminology subset, and must
  never be presented as verified medical information.
* It must never be merged into production interaction evidence without
  licensed sourcing and clinical review.
* It is not produced by, or copied from, DailyMed, RxNorm, SNOMED CT, UMLS or
  openFDA.

Real catalogue data is fetched through `backend/data/ingestion` from the five
approved sources and stored in PostgreSQL with provenance rows. No processed
copy of a licensed dataset is committed to this repository.
