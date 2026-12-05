"""Medicine catalogue, allergy, interaction and duplication schemas."""

from __future__ import annotations

from typing import Any

from pydantic import Field

from app.schemas.common import CamelModel


class IngredientOut(CamelModel):
    id: str
    name: str
    role: str
    strength: str | None = None
    rxcui: str | None = None
    unii: str | None = None
    snomed_code: str | None = None
    umls_cui: str | None = None
    ingredient_class: str | None = None


class MedicineOut(CamelModel):
    id: str
    name: str
    brand: str | None
    strength: str | None
    form: str | None
    manufacturer: str | None
    active_ingredients: list[str]
    inactive_ingredients: list[str]
    local_names: dict[str, str] = Field(default_factory=dict)
    source: str
    source_id: str | None = None
    rxnorm_cui: str | None = None
    updated_at: str | None = None
    retrieved_at: str | None = None
    prescription_only: bool | None = None
    data_completeness: str = "complete"
    provenance: dict[str, Any] | None = None
    warnings: list[str] = Field(default_factory=list)


class AllergyCheckRequest(CamelModel):
    allergies: list[dict[str, Any]] = Field(default_factory=list, max_length=100)


class InteractionCheckRequest(CamelModel):
    medicine_ids: list[str] = Field(min_length=2, max_length=25)


class DuplicationCheckRequest(CamelModel):
    first_id: str
    second_id: str

    def model_post_init(self, __context: Any) -> None:  # noqa: ANN401
        if self.first_id == self.second_id:
            raise ValueError("Select two different products to compare.")


class AvailabilityOut(CamelModel):
    status: str
    status_label: str
    updated_at: str | None = None
    stale: bool = False
    verified: bool = False
    source: str
    note: str | None = None
