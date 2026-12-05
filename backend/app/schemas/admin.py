"""Administration, verification, datasets and pharmacy inventory schemas."""

from __future__ import annotations

from typing import Literal

from pydantic import Field

from app.schemas.common import CamelModel


class RoleUpdate(CamelModel):
    role: Literal["patient", "doctor", "pharmacist", "admin"]


class VerificationDecision(CamelModel):
    approved: bool
    reason: str | None = Field(default=None, max_length=1000)


class SourceCreate(CamelModel):
    name: str = Field(min_length=2, max_length=200)
    source_name: Literal["dailymed", "rxnorm", "snomed_ct", "umls", "openfda_faers"]
    source_url: str = Field(min_length=8, max_length=500)
    licence: str | None = Field(default=None, max_length=240)
    permitted_use: str | None = Field(default=None, max_length=240)
    terms_url: str | None = Field(default=None, max_length=500)


class DatasetCreate(CamelModel):
    name: str = Field(min_length=2, max_length=200)
    licence: str | None = Field(default=None, max_length=240)
    permitted_use: str | None = Field(default=None, max_length=240)
    verification_status: Literal["verified", "unverified", "demo", "rejected"] = "unverified"


class InventoryReport(CamelModel):
    medicine_id: str
    status: Literal["confirmed", "reported", "out_of_stock", "unknown"]
    source: str = Field(min_length=2, max_length=80)
    notes: str | None = Field(default=None, max_length=500)
