"""Symptom-based health risk screening (rule-based, versioned, non-diagnostic).

The engine applies a small, inspectable set of red-flag and persistence rules.
It returns a *screening classification* and a recommended next step — never a
diagnosis, disease probability, confidence score or prescription.

These criteria are prototype criteria and are explicitly marked as pending
clinical validation. No validated condition-specific screening instrument is
bundled, so the engine refuses to produce condition-specific risk scores.
"""

from __future__ import annotations

import re
from typing import Any

from app.core.i18n import clinical_text
from app.services.clinical_common import (
    PROTOTYPE_NOTICE,
    engine_metadata,
    matched_terms,
    non_negated_text,
    normalise,
)

ENGINE_NAME = "medora-screening-engine"
ENGINE_VERSION = "1.0.0"
CRITERIA_VERSION = "screening-rules-1.0.0"

EMERGENCY_RULES: list[dict[str, Any]] = [
    {
        "id": "scr-emergency-breathing",
        "label": "Severe breathing difficulty",
        "terms": ["cannot breathe", "difficulty breathing", "severe shortness of breath", "gasping", "blue lips"],
        "guidance": "Breathing difficulty can be an emergency. Seek emergency care now.",
    },
    {
        "id": "scr-emergency-cardiac",
        "label": "Chest pain or pressure",
        "terms": ["chest pain", "crushing chest", "chest pressure", "pain in the chest", "chest tightness"],
        "guidance": "Chest pain or pressure needs urgent assessment.",
    },
    {
        "id": "scr-emergency-neurological",
        "label": "Possible stroke warning signs",
        "terms": ["face drooping", "slurred speech", "sudden weakness", "weakness on one side", "cannot speak"],
        "guidance": "Sudden weakness, facial droop or slurred speech needs emergency assessment.",
    },
    {
        "id": "scr-emergency-consciousness",
        "label": "Loss of consciousness or seizure",
        "terms": ["unconscious", "fainted", "fainting", "seizure", "convulsion", "not waking"],
        "guidance": "Loss of consciousness or a seizure needs emergency assessment.",
    },
    {
        "id": "scr-emergency-bleeding",
        "label": "Severe bleeding",
        "terms": ["severe bleeding", "uncontrolled bleeding", "vomiting blood", "coughing blood", "blood in vomit"],
        "guidance": "Severe or uncontrolled bleeding needs emergency care.",
    },
    {
        "id": "scr-emergency-mental-health",
        "label": "Immediate risk of harm",
        "terms": ["suicidal", "thoughts of harming myself", "want to die", "harm myself"],
        "guidance": "Immediate risk of harm needs urgent human support. Contact local emergency services or a crisis line now.",
    },
]

HIGH_RISK_RULES: list[dict[str, Any]] = [
    {
        "id": "scr-high-fever",
        "label": "Fever lasting three days or more",
        "terms": ["fever", "high temperature"],
        "min_days": 3,
        "guidance": "A fever lasting three days or more should be assessed by a clinician.",
    },
    {
        "id": "scr-high-dehydration",
        "label": "Signs of dehydration",
        "terms": ["cannot keep fluids down", "no urine", "very dizzy", "sunken eyes"],
        "min_days": 0,
        "guidance": "Signs of dehydration need same-day medical assessment.",
    },
    {
        "id": "scr-high-breathing",
        "label": "Worsening respiratory symptoms",
        "terms": ["wheezing", "rapid breathing", "shortness of breath"],
        "min_days": 2,
        "guidance": "Worsening breathing symptoms should be assessed promptly.",
    },
]

AREA_RULES: list[dict[str, Any]] = [
    {"id": "area-respiratory", "concern": "Respiratory symptoms", "terms": ["cough", "breath", "sore throat", "wheez", "phlegm", "chest", "cold"]},
    {"id": "area-neurological", "concern": "Neurological symptoms", "terms": ["headache", "dizzy", "dizziness", "weakness", "numb", "vision", "confusion", "migraine"]},
    {"id": "area-gastrointestinal", "concern": "Gastrointestinal symptoms", "terms": ["vomit", "nausea", "diarr", "stomach", "abdominal", "constipation"]},
    {"id": "area-dermatological", "concern": "Skin or allergic symptoms", "terms": ["rash", "itch", "hives", "skin", "swelling"]},
    {"id": "area-musculoskeletal", "concern": "Musculoskeletal symptoms", "terms": ["joint", "back pain", "muscle", "sprain"]},
    {"id": "area-general", "concern": "General symptoms", "terms": ["fever", "fatigue", "tired", "weight loss", "chills"]},
]

WARNING_SIGNS = [
    "New or worsening shortness of breath",
    "Chest pain or pressure",
    "Fainting, confusion or difficulty waking",
    "Severe or uncontrolled bleeding",
    "A high fever that does not settle, especially with a stiff neck or rash",
    "A seizure, sudden weakness on one side, facial droop or slurred speech",
]

AREA_WARNING_SIGNS = {
    "Respiratory symptoms": "Breathing that becomes rapid or laboured",
    "Gastrointestinal symptoms": "Inability to keep fluids down, or signs of dehydration",
    "Neurological symptoms": "Sudden weakness on one side, facial droop or slurred speech",
    "Skin or allergic symptoms": "Swelling of the lips, tongue or throat, or difficulty breathing",
}

NEXT_STEPS = {
    "urgent": "Seek emergency care now. Do not wait for an online review.",
    "high": "Arrange a medical assessment today. If symptoms worsen, seek emergency care.",
    "moderate": "Book an appointment with a doctor or visit a clinic if symptoms persist beyond 48 hours.",
    "low": "Monitor your symptoms. If they persist, worsen, or new warning signs appear, seek medical advice.",
}

_NON_LATIN = re.compile(r"[\u0900-\u0D7F]")


def _split_symptoms(text: str) -> list[str]:
    parts = re.split(r"[\n,;]+", text)
    cleaned = [part.strip() for part in parts if part.strip()]
    # Keep the user's own words; never rewrite clinical meaning.
    return cleaned[:50]


def _to_days(duration: str | int | float | None, unit: str) -> float:
    if duration is None or duration == "":
        return 0.0
    try:
        value = float(duration)
    except (TypeError, ValueError):
        return 0.0
    if unit == "weeks":
        return value * 7
    if unit == "hours":
        return value / 24
    return value


def screen_symptoms(payload: dict[str, Any], *, language: str = "en") -> dict[str, Any]:
    """Run the screening rule set over the reported symptoms."""
    symptoms_text = str(payload.get("symptoms") or "")
    other_text = str(payload.get("other") or "")
    history_text = str(payload.get("history") or "")
    combined = f"{symptoms_text} {other_text} {history_text}"
    # Negated clauses ("no chest pain") are not treated as reported symptoms.
    lowered = normalise(non_negated_text(combined))

    duration_days = _to_days(payload.get("duration"), str(payload.get("unit") or "days"))
    severity = str(payload.get("severity") or "moderate")
    reported = _split_symptoms(symptoms_text)

    criteria_used: list[dict[str, Any]] = []
    emergency_flags: list[dict[str, Any]] = []

    for rule in EMERGENCY_RULES:
        matched = matched_terms(lowered, rule["terms"])
        criteria_used.append(
            {
                "ruleId": rule["id"],
                "description": rule["label"],
                "matched": matched,
                "satisfied": bool(matched),
                "category": "emergency",
            }
        )
        if matched:
            emergency_flags.append({"ruleId": rule["id"], "label": rule["label"], "matchedTerms": matched, "guidance": rule["guidance"]})

    high_flags: list[dict[str, Any]] = []
    for rule in HIGH_RISK_RULES:
        matched = matched_terms(lowered, rule["terms"])
        satisfied = bool(matched) and duration_days >= float(rule.get("min_days", 0))
        criteria_used.append(
            {
                "ruleId": rule["id"],
                "description": rule["label"],
                "matched": matched,
                "satisfied": satisfied,
                "category": "high_risk",
                "minimumDurationDays": rule.get("min_days", 0),
            }
        )
        if satisfied:
            high_flags.append({"ruleId": rule["id"], "label": rule["label"], "guidance": rule["guidance"]})

    areas: list[str] = []
    for rule in AREA_RULES:
        matched = matched_terms(lowered, rule["terms"])
        if matched:
            areas.append(rule["concern"])
            criteria_used.append(
                {
                    "ruleId": rule["id"],
                    "description": f"Area of concern: {rule['concern']}",
                    "matched": matched,
                    "satisfied": True,
                    "category": "area",
                }
            )

    non_english_text = bool(_NON_LATIN.search(combined))
    english_terms_matched = any(item["matched"] for item in criteria_used)

    persistent = duration_days >= 7
    level = "low"
    rationale: list[str] = []

    if emergency_flags:
        level = "urgent"
        rationale.append("An emergency warning sign was reported.")
    elif high_flags or severity == "severe":
        level = "high"
        rationale.append(
            "Severe reported severity or a high-risk persistence rule was met." if high_flags else "Severe severity was reported."
        )
    elif severity == "moderate" or persistent or len(reported) >= 3:
        level = "moderate"
        if persistent:
            rationale.append("Symptoms have lasted seven days or more.")
        if len(reported) >= 3:
            rationale.append("Three or more symptoms were reported.")
        if severity == "moderate":
            rationale.append("Moderate severity was reported.")
    else:
        rationale.append("No emergency, high-risk or persistence criteria were met.")

    insufficient_text_assessment = non_english_text and not english_terms_matched
    if insufficient_text_assessment and level == "low":
        level = "moderate"
        rationale.append(
            "The symptom text is not in English and did not match the prototype's English symptom terms, "
            "so automated text analysis is limited."
        )

    warning_signs = list(WARNING_SIGNS)
    for area in areas:
        extra = AREA_WARNING_SIGNS.get(area)
        if extra and extra not in warning_signs:
            warning_signs.append(extra)

    emergency_guidance = None
    if level == "urgent":
        emergency = clinical_text("screening.emergency", language)
        emergency_guidance = {
            "text": emergency["text"],
            "english": emergency["english"],
            "language": emergency["language"],
            "notice": emergency["notice"],
            "translationStatus": "not_localised" if language != "en" else "verified",
            "emergencyNumbers": {
                "note": "Use your local emergency number. The numbers below are commonly used in India; confirm the correct number for your location.",
                "ambulance": "108",
                "general": "112",
            },
            "instructions": [
                "Call emergency services and describe the symptoms and when they started.",
                "Do not drive yourself if you feel faint, breathless or confused.",
                "Stay with someone until help arrives if possible.",
            ],
        }

    disclaimer = clinical_text("screening.disclaimer", language)
    unsupported = [
        {
            "condition": "A confirmed diagnosis of any condition",
            "reason": "Screening classifies urgency only. It cannot confirm or exclude a diagnosis.",
        },
        {
            "condition": "Condition-specific disease probability or risk score",
            "reason": "No validated screening instrument is bundled in this prototype, so no probability or confidence score is produced.",
        },
        {
            "condition": "Paediatric, pregnancy and acute mental-health assessment",
            "reason": "These require validated population-specific tools and professional assessment.",
        },
    ]
    if insufficient_text_assessment:
        unsupported.append(
            {
                "condition": "Automated interpretation of non-English symptom text",
                "reason": "The prototype's symptom-term matching currently uses English terms; a clinician should assess the reported symptoms directly.",
            }
        )

    return {
        "generatedAt": None,
        "engine": engine_metadata(ENGINE_NAME, ENGINE_VERSION),
        "criteriaVersion": CRITERIA_VERSION,
        "reportedSymptoms": reported,
        "duration": f"{payload.get('duration') or '—'} {payload.get('unit') or 'days'}",
        "durationDays": round(duration_days, 2),
        "severity": severity,
        "history": history_text or None,
        "areas": areas or ["No specific area identified from the entered text"],
        "possibleAreaOfConcern": areas or ["No specific area identified from the entered text"],
        "level": level,
        "resultClassification": level,
        "urgentFlags": [item["label"] for item in emergency_flags],
        "emergencyRuleDetails": emergency_flags,
        "highRiskFlags": high_flags,
        "criteriaUsed": criteria_used,
        "warningSigns": warning_signs,
        "rationale": rationale,
        "uncertainty": (
            "This screening uses only the text you entered. It does not examine you, does not read "
            "laboratory results, and cannot rule out serious conditions that share these symptoms. "
            "The rule set itself has not been clinically validated in this prototype."
        ),
        "nextStep": NEXT_STEPS[level],
        "professionalAssessmentAdvised": level != "low",
        "emergency": level == "urgent",
        "emergencyGuidance": emergency_guidance,
        "insufficientTextAssessment": insufficient_text_assessment,
        "languageAssessment": {
            "inputContainsNonLatinScript": non_english_text,
            "englishTermsMatched": english_terms_matched,
            "automatedTextAnalysis": "limited" if insufficient_text_assessment else "applied",
        },
        "unsupportedConditions": unsupported,
        "sources": [
            {
                "name": "MEDORA prototype screening rule set",
                "identifier": CRITERIA_VERSION,
                "clinicalReviewStatus": "pending_clinical_review",
                "note": "Red-flag symptom categories and persistence thresholds require clinical validation before clinical use.",
            }
        ],
        "limitations": [
            "Not a diagnosis and not a substitute for clinical assessment.",
            "No disease probability, risk percentage or confidence score is produced.",
            "English symptom terms are matched automatically in this prototype.",
            "Does not recommend prescription treatment or a dose.",
        ],
        "disclaimer": disclaimer,
        "prototypeNotice": PROTOTYPE_NOTICE,
        "notice": disclaimer if language != "en" else None,
    }
