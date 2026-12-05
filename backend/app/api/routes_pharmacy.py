"""Pharmacy discovery, availability and inventory-reporting endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Request

from app.api.deps import client_context, current_user, get_db, require_professional
from app.database.repository import Repository
from app.schemas.admin import InventoryReport
from app.services import pharmacy_service

router = APIRouter(prefix="/pharmacies", tags=["Pharmacy"])


@router.get("/search", summary="Search pharmacies and medicine availability")
def search_pharmacies(
    q: str = Query(default="", max_length=160),
    medicineId: str = Query(default="", max_length=64),  # noqa: N803 - matches the client contract
    ingredient: str = Query(default="", max_length=120),
    lat: float | None = Query(default=None, ge=-90, le=90),
    lng: float | None = Query(default=None, ge=-180, le=180),
    repo: Repository = Depends(get_db),
    user: dict = Depends(current_user),
) -> dict:
    """
    Availability statuses: confirmed only with a current connected inventory
    source; reported but not recently verified; out of stock; availability
    unknown; or no inventory integration. Includes legitimate sourcing guidance
    and never substitutes a medicine.
    """
    return pharmacy_service.search(
        repo,
        query=q,
        medicine_id=medicineId,
        ingredient=ingredient,
        latitude=lat,
        longitude=lng,
    )


@router.get("/availability", summary="Availability for a medicine across pharmacies")
def availability(
    medicineId: str = Query(min_length=1, max_length=64),  # noqa: N803
    repo: Repository = Depends(get_db),
    user: dict = Depends(current_user),
) -> list[dict]:
    return pharmacy_service.availability(repo, medicineId)


@router.get("", summary="List pharmacies in the directory")
def list_pharmacies(repo: Repository = Depends(get_db), user: dict = Depends(current_user)) -> list[dict]:
    return pharmacy_service.list_pharmacies(repo)


@router.post("/{pharmacy_id}/inventory", summary="Report pharmacy stock (verified pharmacist or admin)")
def report_inventory(
    pharmacy_id: str,
    payload: InventoryReport,
    request: Request,
    repo: Repository = Depends(get_db),
    professional: dict = Depends(require_professional),
) -> dict:
    return pharmacy_service.report_inventory(
        repo,
        professional,
        pharmacy_id,
        payload.model_dump(),
        context=client_context(request),
    )
