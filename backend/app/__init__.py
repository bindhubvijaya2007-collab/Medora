"""MEDORA Phase 2 backend package.

The backend is a FastAPI service that owns authentication, patient records,
medicine-safety rule engines, reporting, pharmacy discovery, offline
synchronisation, professional review and administration.

Design notes that apply to the whole package:

* Clinical decisions are produced by transparent, versioned rule engines
  (``app/services/*_engine.py``). No machine-learning model is trained or
  loaded because no approved, licensed training dataset exists (see
  ``backend/ai/README.md`` and ``backend/governance/model_cards``).
* Every automated result carries its sources, evidence status, uncertainty
  and limitations so it can be explained and audited.
* MEDORA is a prototype. Nothing in this package diagnoses a condition,
  prescribes treatment, or guarantees that a medicine is safe.
"""

__version__ = "2.0.0"
