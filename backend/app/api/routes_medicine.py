"""Medicine catalogue and medicine-safety endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Request, status

from app.api.deps import AuthContext, client_context, current_user, get_db, language_for, require_auth
from app.core.errors import ValidationFailure
from app.database.repository import Repository
from app.schemas.clinical import ScreeningRequest
from app.schemas.medicine import AllergyCheckRequest, DuplicationCheckRequest, InteractionCheckRequest
from app.services import (
    allergy_service,
    duplication_service,
    interaction_service,
    medicine_service,
    screening_service,
)

router = APIRouter(tags=["Medicine safety"])


@router.get("/medicines", summary="List or search the medicine catalogue")
def list_medicines(
    q: str | None = Query(default=None, max_length=120),
    limit: int = Query(default=100, ge=1, le=200),
    offset: int = Query(default=0, ge=0),
    repo: Repository = Depends(get_db),
) -> dict:
    """
    Search by brand, generic name or ingredient. Results retain their source,
    source identifier, retrieval date and completeness. An empty catalogue means
    ingestion has not been run; no medicine data is invented.
    """
    return medicine_service.list_catalogue(repo, limit=limit, offset=offset, query=q)


@router.get("/medicines/search", summary="Search medicines by name or ingredient")
def search_medicines(
    q: str = Query(min_length=1, max_length=120),
    limit: int = Query(default=25, ge=1, le=100),
    repo: Repository = Depends(get_db),
) -> list[dict]:
    return medicine_service.search(repo, q, limit=limit)


@router.get("/medicines/{medicine_id}", summary="Get a medicine record")
def get_medicine(medicine_id: str, repo: Repository = Depends(get_db)) -> dict:
    return medicine_service.get(repo, medicine_id)


@router.get("/medicines/{medicine_id}/ingredients", summary="Get active and inactive ingredients")
def get_ingredients(medicine_id: str, repo: Repository = Depends(get_db)) -> dict:
    return medicine_service.ingredients_payload(repo, medicine_id)


@router.post("/medicines/{medicine_id}/allergy-check", summary="Check a medicine against recorded allergies")
def check_allergy(
    medicine_id: str,
    payload: AllergyCheckRequest,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
    language: str = Depends(language_for),
) -> dict:
    """
    Runs the allergy engine. Categories: known allergy conflict, potentially
    relevant relationship requiring professional review, no recorded allergy
    match found, insufficient information. A no-match result never means safe.
    """
    return allergy_service.check(
        repo,
        auth.user,
        medicine_id,
        allergy_payload=payload.allergies,
        language=language,
        context=client_context(request),
    )


@router.post("/interactions/check", summary="Check a medicine list for drug interactions")
def check_interactions(
    payload: InteractionCheckRequest,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
    language: str = Depends(language_for),
) -> dict:
    """Independent interaction engine with evidence, severity and serious alert text."""
    if len(set(payload.medicine_ids)) < 2:
        raise ValidationFailure(
            details=[{"field": "medicineIds", "message": "Select at least two different medicines."}]
        )
    return interaction_service.check(
        repo,
        auth.user,
        payload.medicine_ids,
        language=language,
        context=client_context(request),
    )


@router.post("/duplication/check", summary="Compare two products for ingredient duplication")
def check_duplication(
    payload: DuplicationCheckRequest,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
    language: str = Depends(language_for),
) -> dict:
    """Independent duplication engine. Never concludes that duplication is inappropriate."""
    return duplication_service.check(
        repo,
        auth.user,
        payload.first_id,
        payload.second_id,
        language=language,
        context=client_context(request),
    )


@router.post("/screening", status_code=status.HTTP_201_CREATED, summary="Run symptom-based health screening")
def run_screening(
    payload: ScreeningRequest,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
    language: str = Depends(language_for),
) -> dict:
    """
    Returns a screening classification and next step — never a diagnosis, disease
    probability or confidence score. Emergency criteria produce emergency guidance.
    """
    return screening_service.run(
        repo,
        auth.user,
        payload.model_dump(),
        language=language,
        context=client_context(request),
    )


@router.get("/screening", summary="List screening history")
def screening_history(user: dict = Depends(current_user), repo: Repository = Depends(get_db)) -> list[dict]:
    return screening_service.history(repo, user)
