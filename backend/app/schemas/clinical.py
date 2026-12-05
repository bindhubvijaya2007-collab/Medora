"""Clinical record, screening, report and expert-review schemas."""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

from pydantic import Field, model_validator

from app.schemas.common import CamelModel

Severity = Literal["mild", "moderate", "severe", "unknown"]
AllergyType = Literal["known", "suspected"]
ReviewComponent = Literal["allergy", "interaction", "duplication", "screening", "medication", "report"]


class AllergyCreate(CamelModel):
    allergen: str = Field(min_length=2, max_length=240)
    type: AllergyType = "known"
    reaction: str | None = Field(default=None, max_length=2000)
    severity: Severity = "unknown"
    date_of_reaction: date | None = None
    medicine_or_substance: str | None = Field(default=None, max_length=240)
    notes: str | None = Field(default=None, max_length=2000)
    document: str | None = Field(default=None, max_length=240)
    snomed_code: str | None = Field(default=None, max_length=64)
    umls_cui: str | None = Field(default=None, max_length=32)


class AllergyUpdate(CamelModel):
    allergen: str | None = Field(default=None, min_length=2, max_length=240)
    type: AllergyType | None = None
    reaction: str | None = Field(default=None, max_length=2000)
    severity: Severity | None = None
    date_of_reaction: date | None = None
    medicine_or_substance: str | None = Field(default=None, max_length=240)
    notes: str | None = Field(default=None, max_length=2000)
    document: str | None = Field(default=None, max_length=240)
    professional_confirmed: bool | None = None


class AllergyOut(CamelModel):
    id: str
    allergen: str
    type: str
    reaction: str | None
    severity: str
    date_of_reaction: str | None
    medicine_or_substance: str | None
    professional_confirmed: bool
    confirmed_by: str | None
    notes: str | None
    document: str | None
    snomed_code: str | None = None
    umls_cui: str | None = None


class MedicationCreate(CamelModel):
    medicine_id: str | None = None
    name: str = Field(min_length=1, max_length=240)
    brand: str | None = Field(default=None, max_length=240)
    strength: str | None = Field(default=None, max_length=120)
    form: str | None = Field(default=None, max_length=80)
    dosage: str | None = Field(default=None, max_length=240)
    frequency: str | None = Field(default=None, max_length=40)
    times: list[str] = Field(default_factory=list, max_length=12)
    started_on: date | None = None
    prescribed_by: str | None = Field(default=None, max_length=200)
    source: Literal["patient", "professional", "imported"] = "patient"
    reason: str | None = Field(default=None, max_length=500)


class ReminderCreate(CamelModel):
    medicine_id: str | None = None
    medicine_name: str = Field(min_length=1, max_length=240)
    dose: str | None = Field(default=None, max_length=120)
    frequency: str | None = Field(default=None, max_length=40)
    times: list[str] = Field(default_factory=list, max_length=12)
    start_date: date | None = None
    end_date: date | None = None
    notes: str | None = Field(default=None, max_length=500)


class ScreeningRequest(CamelModel):
    symptoms: str = Field(min_length=2, max_length=4000)
    duration: str | int | float | None = None
    unit: Literal["hours", "days", "weeks"] = "days"
    severity: Literal["mild", "moderate", "severe"] = "moderate"
    history: str | None = Field(default=None, max_length=2000)
    other: str | None = Field(default=None, max_length=1000)

    @model_validator(mode="after")
    def _symptoms_not_blank(self) -> "ScreeningRequest":
        if not self.symptoms.strip():
            raise ValueError("At least one symptom is required.")
        return self


class ScreeningOut(CamelModel):
    generated_at: str
    reported_symptoms: list[str]
    duration: str
    duration_days: float
    severity: str
    history: str | None
    areas: list[str]
    level: Literal["low", "moderate", "high", "urgent"]
    urgent_flags: list[str]
    warning_signs: list[str]
    uncertainty: str
    next_step: str
    professional_assessment_advised: bool
    emergency: bool
    emergency_guidance: dict[str, Any] | None
    criteria_version: str
    criteria_used: list[dict[str, Any]]
    sources: list[dict[str, Any]]
    limitations: list[str]
    unsupported_conditions: list[dict[str, Any]]
    disclaimer: dict[str, Any]
    notice: dict[str, Any]


class ReportGenerateRequest(CamelModel):
    from_date: date | None = Field(default=None, alias="from")
    to_date: date | None = Field(default=None, alias="to")


class ReportShareRequest(CamelModel):
    professional_id: str
    consent: bool = False
    note: str | None = Field(default=None, max_length=500)


class ReviewCreate(CamelModel):
    component: ReviewComponent
    subject: str = Field(min_length=3, max_length=240)
    message: str = Field(min_length=3, max_length=2000)
    patient_message: str | None = Field(default=None, max_length=2000)
    findings: list[dict[str, Any]] = Field(default_factory=list, max_length=20)
    severity: Literal["info", "moderate", "major", "critical"] = "moderate"
    automated_finding: str | None = Field(default=None, max_length=2000)
    source: str | None = Field(default=None, max_length=240)


class ReviewDecision(CamelModel):
    decision: str = Field(min_length=3, max_length=4000)
    notes: str | None = Field(default=None, max_length=4000)
    evidence_reviewed: list[str] = Field(default_factory=list, max_length=50)
