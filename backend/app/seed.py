"""Idempotent demo seed.

The dataset in ``backend/data/processed/demo_catalogue.json`` is the Phase 1
*illustrative* demo catalogue. It is clearly labelled as demo data, carries
`demo_catalogue` provenance, and is used only to exercise the application. It
is not clinical evidence and must never be mixed into production evidence
without review.

The seed refuses to run when users already exist, so it cannot duplicate or
overwrite real data.
"""

from __future__ import annotations

import hashlib
import json
import re
from datetime import date, datetime, time, timezone
from pathlib import Path
from typing import Any

from app.core.ids import new_id, utcnow
from app.core.security import hash_password
from app.database.repository import Repository

DATA_FILE = Path(__file__).resolve().parents[1] / "data" / "processed" / "demo_catalogue.json"
DEMO_PROVENANCE_ID = "src-demo-catalogue"
DEMO_SOURCE_NOTE = "Illustrative demo data — not clinical evidence. Not for clinical use."

SOURCE_DEFINITIONS = [
    {
        "id": "src-dailymed",
        "source_name": "dailymed",
        "source_url": "https://dailymed.nlm.nih.gov/dailymed/",
        "licence": "Public domain US government work (NLM)",
        "permitted_use": "Medicine labelling, ingredients and warnings, with NLM attribution",
        "terms_url": "https://dailymed.nlm.nih.gov/dailymed/about-dailymed.cfm",
    },
    {
        "id": "src-rxnorm",
        "source_name": "rxnorm",
        "source_url": "https://rxnav.nlm.nih.gov/",
        "licence": "NLM RxNorm terms of service",
        "permitted_use": "Medicine name and ingredient normalisation",
        "terms_url": "https://www.nlm.nih.gov/research/umls/rxnorm/docs/termsofservice.html",
    },
    {
        "id": "src-snomed",
        "source_name": "snomed_ct",
        "source_url": "https://www.snomed.org/",
        "licence": "SNOMED CT affiliate/member licence required",
        "permitted_use": "Allergy terminology — disabled until a licence is confirmed",
        "terms_url": "https://www.snomed.org/snomed-ct/get-snomed",
    },
    {
        "id": "src-umls",
        "source_name": "umls",
        "source_url": "https://www.nlm.nih.gov/research/umls/",
        "licence": "UMLS licence and API key required",
        "permitted_use": "Terminology mapping — disabled until credentials are configured",
        "terms_url": "https://www.nlm.nih.gov/research/umls/knowledge_sources/metathesaurus/release/license_agreement.html",
    },
    {
        "id": "src-faers",
        "source_name": "openfda_faers",
        "source_url": "https://open.fda.gov/data/faers/",
        "licence": "Public domain US government work (FDA)",
        "permitted_use": "Adverse-event reporting context only; reports are not proof of causation",
        "terms_url": "https://open.fda.gov/terms/",
    },
    {
        "id": DEMO_PROVENANCE_ID,
        "source_name": "demo_catalogue",
        "source_url": "internal://phase-1-demo-catalogue",
        "licence": DEMO_SOURCE_NOTE,
        "permitted_use": "Prototype demonstration only",
        "terms_url": None,
    },
]

CLASS_MAP = {
    "penicillin": {"penicillin", "amoxicillin", "ampicillin", "clavulanate", "clavulanic acid", "piperacillin"},
    "nsaid": {"ibuprofen", "aspirin", "diclofenac", "naproxen", "mefenamic acid"},
    "sulfonamide": {"sulfamethoxazole", "sulfasalazine", "sulfadiazine"},
    "antihistamine": {"cetirizine", "chlorpheniramine", "diphenhydramine", "loratadine"},
    "cephalosporin": {"cephalexin", "cefixime", "ceftriaxone", "cefuroxime"},
}

DEFAULT_PREFERENCES = {
    "emailNotifications": True,
    "smsNotifications": False,
    "inAppNotifications": True,
    "medicationReminders": True,
    "productUpdates": False,
    "lowDataMode": False,
}


def _load() -> dict[str, Any]:
    with DATA_FILE.open("r", encoding="utf-8") as handle:
        return json.load(handle)


def _slug(value: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", (value or "").lower()).strip("-") or "item"


def _dt(value: Any) -> datetime | None:
    if not value:
        return None
    if isinstance(value, datetime):
        return value if value.tzinfo else value.replace(tzinfo=timezone.utc)
    text = str(value)
    try:
        if "T" in text:
            parsed = datetime.fromisoformat(text.replace("Z", "+00:00"))
            return parsed if parsed.tzinfo else parsed.replace(tzinfo=timezone.utc)
        parsed_date = date.fromisoformat(text[:10])
        return datetime.combine(parsed_date, time.min, tzinfo=timezone.utc)
    except ValueError:
        return None


def _d(value: Any) -> date | None:
    moment = _dt(value)
    return moment.date() if moment else None


def _ingredient_id(name: str) -> str:
    return "ing-" + hashlib.sha1(_slug(name).encode("utf-8")).hexdigest()[:16]


def seed_demo_data(repo: Repository) -> dict[str, Any]:
    if repo.count("users") > 0:
        return {"seeded": False, "reason": "users already exist"}

    data = _load()
    now = utcnow()
    password_hash = hash_password(data["demoPassword"])
    counts: dict[str, int] = {}

    def bump(table: str) -> None:
        counts[table] = counts.get(table, 0) + 1

    def insert_reference(table: str, values: dict[str, Any]) -> None:
        """Reference rows may already exist from 004_reference.sql."""
        if repo.get(table, values["id"]) is not None:
            return
        repo.insert(table, values)
        bump(table)

    # ---------------------------------------------------------- datasets
    dataset_ids: dict[str, str] = {}
    dataset_definitions = [
        ("demo-medicines", "Medicine catalogue (illustrative demo)", "demo", len(data["medicines"]), "Illustrative products and ingredients."),
        ("demo-interactions", "Interaction evidence set (illustrative demo)", "demo", len(data["interactions"]), "Illustrative severity and explanations; not a clinical database."),
        ("demo-pharmacy", "Pharmacy directory (illustrative demo)", "demo", len(data["pharmacies"]), "Availability is illustrative, not live stock."),
        ("dailymed-medicines", "DailyMed medicine labels", "unverified", 0, "Not ingested. Run the ingestion CLI with outbound network access."),
        ("rxnorm-terminology", "RxNorm terminology", "unverified", 0, "Not ingested. Run the ingestion CLI."),
        ("snomed-allergy", "SNOMED CT allergy terminology", "unverified", 0, "Requires a SNOMED CT licence before ingestion."),
        ("umls-mapping", "UMLS terminology mapping", "unverified", 0, "Requires a UMLS API key."),
        ("faers-signals", "openFDA FAERS adverse-event context", "unverified", 0, "Not ingested. FAERS reports are not proof of causation."),
        ("screening-training", "Screening ML training dataset", "unverified", 0, "No approved dataset. No model is trained."),
    ]
    for key, name, status, rows, note in dataset_definitions:
        dataset_id = f"ds-{key}"
        dataset_ids[key] = dataset_id
        insert_reference(
            "datasets",
            {
                "id": dataset_id,
                "name": name,
                "data_source_id": None,
                "licence": DEMO_SOURCE_NOTE if status == "demo" else None,
                "permitted_use": "Prototype demonstration only" if status == "demo" else None,
                "row_count": rows,
                "verification_status": status,
                "last_ingested_at": now if status == "demo" else None,
                "meta": {"note": note, "demo": status == "demo"},
                "created_at": now,
            },
        )

    dataset_for_source = {
        "dailymed": dataset_ids["dailymed-medicines"],
        "rxnorm": dataset_ids["rxnorm-terminology"],
        "snomed_ct": dataset_ids["snomed-allergy"],
        "umls": dataset_ids["umls-mapping"],
        "openfda_faers": dataset_ids["faers-signals"],
        "demo_catalogue": dataset_ids["demo-medicines"],
    }
    for definition in SOURCE_DEFINITIONS:
        insert_reference(
            "data_source_provenance",
            {
                "id": definition["id"],
                "dataset_id": dataset_for_source.get(definition["source_name"]),
                "source_name": definition["source_name"],
                "source_url": definition["source_url"],
                "source_identifier": None,
                "retrieved_at": now,
                "licence": definition["licence"],
                "permitted_use": definition["permitted_use"],
                "terms_url": definition["terms_url"],
                "meta": {"demo": definition["id"] == DEMO_PROVENANCE_ID},
                "created_at": now,
            },
        )

    # ------------------------------------------------------ model versions
    model_versions = [
        ("medora-allergy-engine", "1.1.0", "rule", "allergy_engine.md", "active", None),
        ("medora-interaction-engine", "1.1.0", "rule", "interaction_engine.md", "active", None),
        ("medora-duplication-engine", "1.1.0", "rule", "duplication_engine.md", "active", None),
        ("medora-screening-engine", "1.0.0", "rule", "screening_engine.md", "active", None),
        ("medora-screening-ml", "0.1.0", "ml", "screening_ml_not_trained.md", "untrained", dataset_ids["screening-training"]),
    ]
    for name, version, kind, card, status, dataset_id in model_versions:
        insert_reference(
            "model_versions",
            {
                "id": f"mdl-{_slug(name)}-{version.replace('.', '-')}",
                "name": name,
                "version": version,
                "kind": kind,
                "intended_purpose": (
                    "Transparent decision support using inspectable rules."
                    if kind == "rule"
                    else "Candidate symptom-triage model. Not trained because no approved dataset exists."
                ),
                "limitations": (
                    "Not clinically validated. Decision support only; never a diagnosis."
                    if kind == "rule"
                    else "No dataset, no training, no evaluation and no performance claim."
                ),
                "status": status,
                "model_card_path": f"backend/governance/model_cards/{card}",
                "dataset_id": dataset_id,
                "evaluation": {"status": "rule_based_no_statistical_evaluation"} if kind == "rule" else {"status": "not_trained"},
                "created_at": now,
            },
        )
        bump("model_versions")

    # ------------------------------------------------------------- users
    account_map = {account["id"]: account for account in data["accounts"]}
    professional_map = {item["id"]: item for item in data["professionals"]}

    demo_users: list[dict[str, Any]] = []
    for account in data["accounts"]:
        demo_users.append(
            {
                "id": account["id"],
                "email": account["email"],
                "username": account.get("username") or _slug(account["name"]),
                "full_name": account["name"],
                "role": account["role"],
                "professional_verified": bool(account.get("verified")) and account["role"] in {"doctor", "pharmacist"},
                "member_since": "2025-02-11" if account["id"] == "user-ananya" else "2025-01-08",
            }
        )
    extra_users = [
        ("user-arjun", "arjun.menon@medora.demo", "arjun", "Dr. Arjun Menon", "doctor", True),
        ("user-sneha", "sneha.kulkarni@medora.demo", "sneha", "Sneha Kulkarni", "pharmacist", True),
        ("user-ravi", "ravi.kumar@medora.demo", "ravi", "Ravi Kumar", "patient", True),
        ("user-fatima", "fatima.shaikh@medora.demo", "fatima", "Fatima Shaikh", "patient", True),
    ]
    for user_id, email, username, name, role, verified in extra_users:
        demo_users.append(
            {
                "id": user_id,
                "email": email,
                "username": username,
                "full_name": name,
                "role": role,
                "professional_verified": verified and role in {"doctor", "pharmacist"},
                "member_since": "2025-04-22" if user_id == "user-ravi" else "2025-06-07",
            }
        )

    for entry in demo_users:
        repo.insert(
            "users",
            {
                "id": entry["id"],
                "email": entry["email"],
                "username": entry["username"],
                "full_name": entry["full_name"],
                "mobile": "+91 98450 11223" if entry["id"] == "user-ananya" else None,
                "password_hash": password_hash,
                "role": entry["role"],
                "email_verified": True,
                "professional_verified": entry["professional_verified"],
                "preferred_language": "en",
                "status": "active",
                "supabase_user_id": None,
                "last_login_at": now,
                "created_at": _dt(entry["member_since"]),
                "updated_at": now,
                "deleted_at": None,
            },
        )
        bump("users")

    record = data["patientRecord"]
    patient_profile = record["patient"]
    profile_overrides = {
        "user-ananya": {
            "date_of_birth": _d(patient_profile.get("dob")),
            "gender": patient_profile.get("gender"),
            "blood_group": patient_profile.get("bloodGroup"),
            "address": patient_profile.get("address"),
            "emergency_contact": patient_profile.get("emergencyContact") or {},
            "preferences": record.get("preferences") or DEFAULT_PREFERENCES,
        },
        "user-ravi": {"date_of_birth": date(1968, 2, 14), "gender": "Male", "blood_group": "B+", "address": "Jayanagar, Bengaluru", "emergency_contact": {}, "preferences": DEFAULT_PREFERENCES},
        "user-fatima": {"date_of_birth": date(1985, 6, 30), "gender": "Female", "blood_group": "A+", "address": "Frazer Town, Bengaluru", "emergency_contact": {}, "preferences": DEFAULT_PREFERENCES},
    }
    for entry in demo_users:
        override = profile_overrides.get(entry["id"], {})
        repo.insert(
            "profiles",
            {
                "id": f"prf-{entry['id']}",
                "user_id": entry["id"],
                "date_of_birth": override.get("date_of_birth"),
                "gender": override.get("gender"),
                "blood_group": override.get("blood_group"),
                "address": override.get("address"),
                "emergency_contact": override.get("emergency_contact") or {"name": "", "relation": "", "phone": ""},
                "preferences": override.get("preferences") or DEFAULT_PREFERENCES,
                "member_since": _d(entry["member_since"]),
                "height_cm": None,
                "weight_kg": None,
                "created_at": _dt(entry["member_since"]),
                "updated_at": now,
            },
        )
        bump("profiles")

    # professional profiles
    for professional in data["professionals"]:
        account_id = {
            "pro-meera": "user-meera",
            "pro-arjun": "user-arjun",
            "pro-rahul": "user-rahul",
            "pro-sneha": "user-sneha",
            "pro-kavya": "user-kavya",
        }.get(professional["id"])
        if not account_id:
            continue
        user = next(item for item in demo_users if item["id"] == account_id)
        repo.insert(
            "professional_profiles",
            {
                "id": professional["id"],
                "user_id": account_id,
                "registration_number": professional.get("registration"),
                "specialty": professional.get("specialty"),
                "facility": professional.get("facility"),
                "verification_status": "verified" if professional.get("verified") else "pending",
                "submitted_at": _dt(user["member_since"]),
                "reviewed_by": "user-admin" if professional.get("verified") else None,
                "reviewed_at": now if professional.get("verified") else None,
                "rejection_reason": None,
                "evidence_reference": "Demo professional registration reference",
                "created_at": _dt(user["member_since"]),
                "updated_at": now,
            },
        )
        bump("professional_profiles")

    # consents
    consent_ids: dict[tuple[str, str], str] = {}
    sharing_status_by_user = {
        "user-ananya": "granted",
        "user-ravi": "granted",
        "user-fatima": "granted",
    }
    for entry in demo_users:
        definitions = [
            ("health_data_processing", "Health data processing for medicine safety features", True, "granted"),
            ("professional_sharing", "Share selected records with verified professionals", False, sharing_status_by_user.get(entry["id"], "withdrawn")),
            ("research_use", "Optional anonymised research use (not used in this prototype)", False, "withdrawn"),
        ]
        for consent_type, label, required, status in definitions:
            consent_id = f"cns-{entry['id']}-{consent_type}"
            consent_ids[(entry["id"], consent_type)] = consent_id
            repo.insert(
                "consent_records",
                {
                    "id": consent_id,
                    "user_id": entry["id"],
                    "consent_type": consent_type,
                    "label": label,
                    "status": status,
                    "policy_version": "2026-01",
                    "is_required": required,
                    "evidence": {"acceptedAt": now.isoformat(), "policyVersion": "2026-01", "source": "demo_seed"},
                    "updated_on": now,
                    "created_at": now,
                },
            )
            bump("consent_records")

    # -------------------------------------------------- medicine catalogue
    ingredient_names: set[str] = set()
    for medicine in data["medicines"]:
        ingredient_names.update(medicine.get("activeIngredients") or [])
        ingredient_names.update(medicine.get("inactiveIngredients") or [])

    for name in sorted(ingredient_names):
        normalized = name.strip().lower()
        class_key = next(
            (key for key, members in CLASS_MAP.items() if normalized in members),
            None,
        )
        repo.insert(
            "ingredients",
            {
                "id": _ingredient_id(name),
                "canonical_name": name,
                "normalized_name": normalized,
                "rxcui": None,
                "unii": None,
                "snomed_code": None,
                "umls_cui": None,
                "ingredient_class": class_key,
                "cross_reactivity_group": class_key,
                "terminology_source": "demo_catalogue",
                "is_active": True,
                "created_at": now,
                "updated_at": now,
            },
        )
        bump("ingredients")

    for medicine in data["medicines"]:
        repo.insert(
            "medicines",
            {
                "id": medicine["id"],
                "source": "demo_catalogue",
                "source_id": medicine["id"],
                "rxnorm_cui": None,
                "name": medicine["name"],
                "brand": medicine.get("brand"),
                "strength": medicine.get("strength"),
                "form": medicine.get("form"),
                "manufacturer": medicine.get("manufacturer"),
                "prescription_only": medicine.get("prescriptionOnly"),
                "label_warnings": {},
                "local_names": medicine.get("localNames") or {},
                "data_completeness": "ingredients_missing" if medicine.get("incompleteData") else "complete",
                "provenance_id": DEMO_PROVENANCE_ID,
                "retrieved_at": now,
                "is_active": True,
                "retired_at": None,
                "created_at": now,
                "updated_at": _dt(medicine.get("updatedAt")) or now,
            },
        )
        bump("medicines")
        for role, names in (("active", medicine.get("activeIngredients") or []), ("inactive", medicine.get("inactiveIngredients") or [])):
            for name in names:
                repo.insert(
                    "medicine_ingredients",
                    {
                        "id": new_id("mgi"),
                        "medicine_id": medicine["id"],
                        "ingredient_id": _ingredient_id(name),
                        "role": role,
                        "strength_value": None,
                        "strength_unit": None,
                        "source_identifier": medicine["id"],
                        "created_at": now,
                    },
                )
                bump("medicine_ingredients")

    # -------------------------------------------------------- interactions
    for interaction in data["interactions"]:
        repo.insert(
            "drug_interactions",
            {
                "id": interaction["id"],
                "interaction_code": interaction["id"],
                "description": interaction.get("explanation") or "",
                "severity": interaction.get("severity") or "unknown",
                "clinical_review_status": "demo_only",
                "explanation": interaction.get("explanation"),
                "effects": interaction.get("effects"),
                "limitations": "Illustrative demo evidence. Not a clinical database and not clinically reviewed.",
                "source": interaction.get("source") or DEMO_SOURCE_NOTE,
                "source_identifier": interaction["id"],
                "evidence_level": interaction.get("evidenceLevel"),
                "permitted_use": "Prototype demonstration only",
                "is_demo": True,
                "last_verified_at": _d(interaction.get("lastReviewed")),
                "created_at": now,
                "updated_at": now,
            },
        )
        bump("drug_interactions")
        first, second = interaction["ingredients"][:2]
        repo.insert(
            "interaction_evidence",
            {
                "id": new_id("iev"),
                "interaction_id": interaction["id"],
                "ingredient_a_id": _ingredient_id(first),
                "ingredient_b_id": _ingredient_id(second),
                "evidence_source": interaction.get("source") or DEMO_SOURCE_NOTE,
                "reference_url": None,
                "retrieved_at": now,
                "licence": DEMO_SOURCE_NOTE,
                "permitted_use": "Prototype demonstration only",
                "notes": "Illustrative demo evidence pair.",
                "created_at": now,
            },
        )
        bump("interaction_evidence")

    # ------------------------------------------------------------ pharmacy
    for pharmacy in data["pharmacies"]:
        repo.insert(
            "pharmacies",
            {
                "id": pharmacy["id"],
                "name": pharmacy["name"],
                "address": pharmacy["address"],
                "phone": pharmacy.get("phone"),
                "hours": pharmacy.get("hours"),
                "latitude": (pharmacy.get("coords") or {}).get("lat"),
                "longitude": (pharmacy.get("coords") or {}).get("lng"),
                "integration_type": pharmacy.get("integration") or "none",
                "partner_ref": None,
                "distance_km": pharmacy.get("distanceKm"),
                "is_open_now": pharmacy.get("openNow"),
                "is_active": True,
                "created_at": now,
                "updated_at": now,
            },
        )
        bump("pharmacies")
        for medicine_id, availability in (pharmacy.get("inventory") or {}).items():
            if medicine_id not in {medicine["id"] for medicine in data["medicines"]}:
                continue
            repo.insert(
                "pharmacy_products",
                {
                    "id": new_id("php"),
                    "pharmacy_id": pharmacy["id"],
                    "medicine_id": medicine_id,
                    "availability_status": availability.get("status") or "unknown",
                    "last_reported_at": _dt(availability.get("updatedAt")),
                    "price_note": None,
                    "updated_at": now,
                },
            )
            bump("pharmacy_products")

    # ------------------------------------------------ patient clinical data
    def insert_allergy(user_id: str, allergy: dict[str, Any]) -> None:
        repo.insert(
            "allergy_history",
            {
                "id": allergy["id"],
                "user_id": user_id,
                "allergen": allergy["allergen"],
                "snomed_code": None,
                "umls_cui": None,
                "allergy_type": allergy.get("type") or "known",
                "reaction": allergy.get("reaction"),
                "severity": allergy.get("severity") or "unknown",
                "date_of_reaction": _d(allergy.get("dateOfReaction")),
                "medicine_or_substance": allergy.get("medicineOrSubstance"),
                "professional_confirmed": bool(allergy.get("professionalConfirmed")),
                "confirmed_by_user_id": "user-meera" if allergy.get("professionalConfirmed") else None,
                "notes": allergy.get("notes"),
                "document_ref": allergy.get("document"),
                "created_at": now,
                "updated_at": now,
                "deleted_at": None,
            },
        )
        bump("allergy_history")

    def insert_medication(user_id: str, medication: dict[str, Any], active: bool) -> None:
        repo.insert(
            "medication_records",
            {
                "id": medication["id"],
                "user_id": user_id,
                "medicine_id": medication.get("medicineId"),
                "name": medication["name"],
                "brand": medication.get("brand"),
                "strength": medication.get("strength"),
                "form": medication.get("form"),
                "dosage": medication.get("dosage") or "",
                "frequency": medication.get("frequency"),
                "times": medication.get("times") or [],
                "started_on": _d(medication.get("startedOn")),
                "ended_on": _d(medication.get("endedOn")),
                "prescribed_by": medication.get("prescribedBy"),
                "source": medication.get("source") or ("patient" if "Patient" in str(medication.get("prescribedBy")) else "professional"),
                "reason": medication.get("reason"),
                "active": active,
                "created_at": now,
                "updated_at": now,
                "deleted_at": None,
            },
        )
        bump("medication_records")

    for condition in record.get("conditions") or []:
        repo.insert(
            "medical_history",
            {
                "id": condition["id"],
                "user_id": "user-ananya",
                "condition_name": condition["name"],
                "condition_type": condition.get("type") or "patient",
                "recorded_by": condition.get("recordedBy"),
                "recorded_on": _d(condition.get("recordedOn")),
                "notes": condition.get("notes"),
                "status": "active",
                "source": "clinician" if condition.get("type") == "clinician" else "patient",
                "created_at": now,
                "updated_at": now,
                "deleted_at": None,
            },
        )
        bump("medical_history")

    for allergy in record.get("allergies") or []:
        insert_allergy("user-ananya", allergy)
    for medication in record.get("medications") or []:
        insert_medication("user-ananya", medication, True)
    for medication in record.get("previousMedications") or []:
        insert_medication("user-ananya", medication, False)

    for measurement in record.get("measurements") or []:
        repo.insert(
            "health_measurements",
            {
                "id": measurement["id"],
                "user_id": "user-ananya",
                "label": measurement["label"],
                "value": measurement["value"],
                "unit": measurement.get("unit"),
                "measured_on": _d(measurement.get("measuredOn")),
                "source": measurement.get("source"),
                "created_at": now,
            },
        )
        bump("health_measurements")

    for document in record.get("documents") or []:
        repo.insert(
            "documents",
            {
                "id": document["id"],
                "user_id": "user-ananya",
                "name": document["name"],
                "category": document.get("category") or "other",
                "content_type": "application/octet-stream",
                "size_bytes": document.get("size") or 0,
                "storage_path": "",
                "checksum": None,
                "source": document.get("source") or "imported",
                "uploaded_on": _d(document.get("uploadedOn")),
                "deleted_at": None,
                "created_at": now,
            },
        )
        bump("documents")

    for screening in record.get("screeningHistory") or []:
        repo.insert(
            "health_screenings",
            {
                "id": screening["id"],
                "user_id": "user-ananya",
                "symptoms": screening.get("symptoms") or [],
                "duration_text": screening.get("duration"),
                "duration_days": 3,
                "severity": screening.get("severity"),
                "history": None,
                "area": ", ".join(screening.get("areas") or []),
                "level": screening.get("result") or "moderate",
                "criteria_version": "screening-rules-1.0.0",
                "result": {
                    "reportedSymptoms": screening.get("symptoms") or [],
                    "duration": screening.get("duration"),
                    "severity": screening.get("severity"),
                    "areas": screening.get("areas") or [],
                    "level": screening.get("result") or "moderate",
                    "nextStep": screening.get("nextStep"),
                    "professionalAssessmentAdvised": screening.get("professionalAssessmentAdvised"),
                    "emergency": False,
                    "criteriaVersion": "screening-rules-1.0.0",
                    "note": "Imported from the Phase 1 demo record.",
                },
                "consent_record_id": consent_ids.get(("user-ananya", "health_data_processing")),
                "created_at": _dt(screening.get("date")),
            },
        )
        bump("health_screenings")

    for reminder in record.get("reminders") or []:
        repo.insert(
            "medication_reminders",
            {
                "id": reminder["id"],
                "user_id": "user-ananya",
                "medicine_id": reminder.get("medicineId"),
                "medicine_name": reminder["medicineName"],
                "dose": reminder.get("dose"),
                "frequency": reminder.get("frequency"),
                "times": reminder.get("times") or [],
                "start_date": _d(reminder.get("startDate")),
                "end_date": _d(reminder.get("endDate")),
                "status": reminder.get("status") or "active",
                "notes": reminder.get("notes"),
                "confirmed_by": reminder.get("confirmedBy"),
                "created_by": reminder.get("createdBy") or "patient",
                "created_at": now,
                "updated_at": now,
            },
        )
        bump("medication_reminders")

    for notification in record.get("notifications") or []:
        repo.insert(
            "notifications",
            {
                "id": notification["id"],
                "user_id": "user-ananya",
                "type": notification.get("type") or "system",
                "title": notification["title"],
                "body": notification["body"],
                "link": notification.get("link"),
                "is_read": bool(notification.get("read")),
                "channel": "in_app",
                "created_at": _dt(notification.get("date")),
            },
        )
        bump("notifications")

    for session_index, session in enumerate(record.get("sessions") or []):
        repo.insert(
            "auth_sessions",
            {
                "id": session["id"],
                "user_id": "user-ananya",
                "refresh_token_hash": hashlib.sha256(f"demo-session-{session_index}".encode()).hexdigest(),
                "device": session.get("device"),
                "ip_hash": None,
                "created_at": _dt(session.get("lastActive")),
                "expires_at": _dt("2026-12-31"),
                "last_used_at": _dt(session.get("lastActive")),
                "revoked_at": None,
            },
        )
        bump("auth_sessions")

    # review history for the patient record
    reviewer_map = {"Dr. Meera Nair": "user-meera", "Rahul Shetty": "user-rahul"}
    for review in record.get("reviews") or []:
        repo.insert(
            "expert_reviews",
            {
                "id": review["id"],
                "patient_id": "user-ananya",
                "professional_id": reviewer_map.get(review.get("reviewer")),
                "subject": review["subject"],
                "component": review.get("component") or "medication",
                "severity": "moderate",
                "status": review.get("status") or "pending",
                "automated_finding": review.get("automatedFinding"),
                "patient_message": review.get("patientMessage"),
                "professional_decision": review.get("professionalDecision"),
                "notes": review.get("notes"),
                "source": "Demo review history",
                "evidence_reviewed": ["Illustrative demo evidence"],
                "assigned_to": reviewer_map.get(review.get("reviewer")),
                "requested_on": _dt(review.get("requestedOn")),
                "completed_on": _dt(review.get("completedOn")),
                "created_at": now,
                "updated_at": now,
            },
        )
        bump("expert_reviews")

    for review in data.get("professionalReviews") or []:
        if repo.get("expert_reviews", review["id"]):
            continue
        repo.insert(
            "expert_reviews",
            {
                "id": review["id"],
                "patient_id": review["patientId"],
                "professional_id": None,
                "subject": review["subject"],
                "component": review["component"],
                "severity": review.get("severity") or "moderate",
                "status": review.get("status") or "pending",
                "automated_finding": review.get("automatedFinding"),
                "patient_message": None,
                "professional_decision": None,
                "notes": None,
                "source": review.get("source"),
                "evidence_reviewed": [],
                "assigned_to": review.get("assignedTo"),
                "requested_on": _dt(review.get("requestedOn")),
                "completed_on": None,
                "created_at": now,
                "updated_at": now,
            },
        )
        bump("expert_reviews")

    # check history from the demo record
    allergy_model = repo.find_one("model_versions", name="medora-allergy-engine")
    interaction_model = repo.find_one("model_versions", name="medora-interaction-engine")
    for check in record.get("allergyChecks") or []:
        repo.insert(
            "predictions",
            {
                "id": check["id"],
                "user_id": "user-ananya",
                "model_version_id": (allergy_model or {}).get("id"),
                "prediction_type": "allergy_check",
                "target": check.get("medicineName"),
                "result_label": check.get("category"),
                "payload": {
                    "medicineId": check.get("medicineId"),
                    "medicineName": check.get("medicineName"),
                    "result": {"category": check.get("category"), "summary": check.get("summary")},
                },
                "created_at": _dt(check.get("date")),
            },
        )
        bump("predictions")
    for check in record.get("interactionChecks") or []:
        repo.insert(
            "predictions",
            {
                "id": check["id"],
                "user_id": "user-ananya",
                "model_version_id": (interaction_model or {}).get("id"),
                "prediction_type": "interaction_check",
                "target": ",".join(check.get("medicineNames") or []),
                "result_label": check.get("overall"),
                "payload": {
                    "medicineNames": check.get("medicineNames") or [],
                    "overall": check.get("overall"),
                    "findingCount": check.get("findingCount") or 0,
                    "summary": check.get("summary"),
                },
                "created_at": _dt(check.get("date")),
            },
        )
        bump("predictions")

    for duplication in record.get("duplicationChecks") or []:
        repo.insert(
            "medication_duplication_checks",
            {
                "id": duplication["id"],
                "user_id": "user-ananya",
                "first_medicine_id": duplication["first"] if duplication["first"] in {m["id"] for m in data["medicines"]} else "med-dolo-650",
                "second_medicine_id": duplication["second"] if duplication["second"] in {m["id"] for m in data["medicines"]} else "med-sinarest",
                "category": duplication.get("category") or "confirmed",
                "shared_ingredients": {
                    "firstBrand": duplication.get("first"),
                    "secondBrand": duplication.get("second"),
                    "shared": duplication.get("shared") or [],
                },
                "strengths_differ": True,
                "explanation": "Demo duplication finding imported from the Phase 1 record.",
                "source": DEMO_SOURCE_NOTE,
                "requires_review": True,
                "created_at": _dt(duplication.get("date")),
            },
        )
        bump("medication_duplication_checks")

    # Ravi and Fatima receive small, explicitly demo records
    ravi_conditions = [("cond-ravi-1", "Atrial fibrillation", "clinician"), ("cond-ravi-2", "Hypertension", "clinician")]
    for condition_id, name, kind in ravi_conditions:
        repo.insert(
            "medical_history",
            {
                "id": condition_id,
                "user_id": "user-ravi",
                "condition_name": name,
                "condition_type": kind,
                "recorded_by": "Dr. Meera Nair",
                "recorded_on": date(2024, 3, 4),
                "notes": "Demo record.",
                "status": "active",
                "source": "clinician",
                "created_at": now,
                "updated_at": now,
                "deleted_at": None,
            },
        )
        bump("medical_history")

    ravi_medications = [
        ("med-ravi-1", "med-warf-5", "Warfarin", "Warf 5", "5 mg", "Tablet", "1 tablet at night", "daily", ["21:00"]),
        ("med-ravi-2", "med-ecosprin-75", "Aspirin", "Ecosprin 75", "75 mg", "Tablet", "1 tablet daily", "daily", ["08:00"]),
        ("med-ravi-3", "med-amlopres-5", "Amlodipine", "Amlopres 5", "5 mg", "Tablet", "1 tablet daily", "daily", ["09:00"]),
        ("med-ravi-4", "med-atorva-10", "Atorvastatin", "Atorva 10", "10 mg", "Tablet", "1 tablet at night", "daily", ["21:00"]),
    ]
    for medication_id, medicine_id, name, brand, strength, form, dosage, frequency, times in ravi_medications:
        insert_medication(
            "user-ravi",
            {
                "id": medication_id,
                "medicineId": medicine_id,
                "name": name,
                "brand": brand,
                "strength": strength,
                "form": form,
                "dosage": dosage,
                "frequency": frequency,
                "times": times,
                "startedOn": "2024-03-04",
                "prescribedBy": "Dr. Meera Nair",
                "source": "professional",
            },
            True,
        )

    for condition_id, name in (("cond-fatima-1", "Asthma"), ("cond-fatima-2", "Migraine")):
        repo.insert(
            "medical_history",
            {
                "id": condition_id,
                "user_id": "user-fatima",
                "condition_name": name,
                "condition_type": "clinician",
                "recorded_by": "Dr. Meera Nair",
                "recorded_on": date(2023, 8, 11),
                "notes": "Demo record.",
                "status": "active",
                "source": "clinician",
                "created_at": now,
                "updated_at": now,
                "deleted_at": None,
            },
        )
        bump("medical_history")

    insert_allergy(
        "user-fatima",
        {
            "id": "alg-fatima-1",
            "allergen": "Aspirin",
            "type": "suspected",
            "reaction": "Lip swelling",
            "severity": "moderate",
            "dateOfReaction": "2022-04-18",
            "medicineOrSubstance": "Ecosprin 75",
            "professionalConfirmed": False,
            "notes": "Patient-reported; not formally assessed.",
        },
    )

    # --------------------------------------------------- access grants
    grant_pairs = [
        ("user-ananya", "user-meera"),
        ("user-ravi", "user-meera"),
        ("user-fatima", "user-meera"),
        ("user-ananya", "user-rahul"),
        ("user-fatima", "user-rahul"),
        ("user-ananya", "user-arjun"),
    ]
    for patient_id, professional_id in grant_pairs:
        consent_id = consent_ids.get((patient_id, "professional_sharing"))
        if not consent_id:
            continue
        repo.insert(
            "patient_access_grants",
            {
                "id": f"grant-{patient_id}-{professional_id}",
                "patient_id": patient_id,
                "professional_id": professional_id,
                "scope": ["records", "reports"],
                "status": "active",
                "consent_record_id": consent_id,
                "granted_at": now,
                "expires_at": None,
                "revoked_at": None,
            },
        )
        bump("patient_access_grants")

    # ---------------------------------------------------- ingestion runs
    run_definitions = [
        ("ing-demo-medicines", "demo-medicines", "Medicine catalogue (illustrative demo)", "completed", len(data["medicines"]), 0, 38.0, "Demo dataset loaded."),
        ("ing-demo-interactions", "demo-interactions", "Interaction evidence set (illustrative demo)", "completed", len(data["interactions"]), 0, 21.0, "Demo evidence loaded."),
        ("ing-demo-pharmacy", "demo-pharmacy", "Pharmacy directory (illustrative demo)", "completed", len(data["pharmacies"]), 0, 12.0, "Demo directory loaded."),
        ("ing-dailymed", "dailymed-medicines", "DailyMed medicine labels", "not_configured", 0, 0, None, "Not configured: run the DailyMed ingestion CLI with network access."),
        ("ing-snomed", "snomed-allergy", "SNOMED CT allergy terminology", "not_configured", 0, 0, None, "Blocked: SNOMED CT licence not confirmed."),
        ("ing-umls", "umls-mapping", "UMLS terminology mapping", "not_configured", 0, 0, None, "Blocked: MEDORA_UMLS_API_KEY not configured."),
        ("ing-faers", "faers-signals", "openFDA FAERS adverse-event context", "not_configured", 0, 0, None, "Not configured. FAERS is context only, never proof of causation."),
    ]
    for run_id, dataset_key, dataset_name, status, records, rejected, duration, message in run_definitions:
        repo.insert(
            "ingestion_runs",
            {
                "id": run_id,
                "dataset_id": dataset_ids.get(dataset_key),
                "dataset_name": dataset_name,
                "status": status,
                "records": records,
                "rejected": rejected,
                "duration_seconds": duration,
                "started_at": now,
                "completed_at": now if status == "completed" else None,
                "message": message,
                "created_at": now,
            },
        )
        bump("ingestion_runs")

    # ------------------------------------------------------- audit log
    name_to_id = {entry["full_name"]: entry["id"] for entry in demo_users}
    for index, log in enumerate(data.get("auditLogs") or []):
        actor_id = name_to_id.get(log.get("actor"))
        repo.insert(
            "audit_logs",
            {
                "id": log.get("id") or new_id("aud"),
                "actor_id": actor_id,
                "actor_role": "admin" if "verification" in log.get("action", "") else None,
                "action": log.get("action") or "system.event",
                "target_type": "mixed",
                "target_id": None,
                "outcome": "success",
                "ip_hash": None,
                "user_agent": log.get("session"),
                "details": {"demo": True, "target": log.get("target"), "sequence": index},
                "created_at": _dt(log.get("timestamp")) or now,
            },
        )
        bump("audit_logs")

    return {
        "seeded": True,
        "dataset": data.get("dataset"),
        "counts": counts,
        "demoPassword": "documented in README (demo accounts only)",
        "warning": "All seeded clinical content is illustrative demo data and must not be used clinically.",
    }
