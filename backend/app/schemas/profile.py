"""Profile, consent and account-lifecycle schemas."""

from __future__ import annotations

from datetime import date
from typing import Any, Literal

from pydantic import Field

from app.schemas.common import CamelModel


class EmergencyContact(CamelModel):
    name: str = Field(default="", max_length=120)
    relation: str = Field(default="", max_length=60)
    phone: str = Field(default="", max_length=40)


class ProfileUpdate(CamelModel):
    name: str | None = Field(default=None, min_length=2, max_length=200)
    mobile: str | None = Field(default=None, max_length=32)
    dob: date | None = None
    gender: str | None = Field(default=None, max_length=32)
    blood_group: str | None = Field(default=None, max_length=8)
    address: str | None = Field(default=None, max_length=500)
    language: Literal["kn", "en", "hi", "te", "ta"] | None = None
    emergency_contact: EmergencyContact | None = None


class ConsentUpdate(CamelModel):
    status: Literal["granted", "withdrawn"]


class DeletionRequest(CamelModel):
    reason: str | None = Field(default=None, max_length=1000)


class ConsentOut(CamelModel):
    id: str
    label: str
    status: str
    updated_on: date
    required: bool
    consent_type: str | None = None
    policy_version: str | None = None


class ProfileOut(CamelModel):
    id: str
    name: str
    email: str
    mobile: str
    dob: str
    gender: str
    blood_group: str
    address: str
    member_since: str
    email_verified: bool
    language: str
    emergency_contact: EmergencyContact


class PreferencesUpdate(CamelModel):
    email_notifications: bool | None = None
    sms_notifications: bool | None = None
    in_app_notifications: bool | None = None
    medication_reminders: bool | None = None
    product_updates: bool | None = None
    low_data_mode: bool | None = None


class PreferencesOut(CamelModel):
    email_notifications: bool = True
    sms_notifications: bool = False
    in_app_notifications: bool = True
    medication_reminders: bool = True
    product_updates: bool = False
    low_data_mode: bool = False


class FeedbackCreate(CamelModel):
    target_type: str = Field(min_length=2, max_length=60)
    target_id: str | None = None
    rating: int | None = Field(default=None, ge=1, le=5)
    comment: str | None = Field(default=None, max_length=2000)


class DataExportOut(CamelModel):
    exported_at: str
    subject: str
    record: dict[str, Any]
    provenance: list[dict[str, Any]]
    notices: list[str]
