"""Expert review and professional-workspace endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Request, status

from app.api.deps import (
    AuthContext,
    client_context,
    current_user,
    get_db,
    require_auth,
    require_professional,
)
from app.core.errors import NotFound
from app.database.repository import Repository
from app.schemas.clinical import ReviewCreate, ReviewDecision
from app.services import auth_service, record_service, review_service

router = APIRouter(tags=["Professional review"])


@router.get("/professionals", summary="List verified professionals who can receive shared records")
def list_professionals(user: dict = Depends(current_user), repo: Repository = Depends(get_db)) -> list[dict]:
    rows = repo.list("professional_profiles", filters={"verification_status": "verified"}, limit=200)
    result = []
    for row in rows:
        account = repo.get("users", row["user_id"])
        if not account or account.get("status") != "active":
            continue
        if account["role"] not in {"doctor", "pharmacist"}:
            continue
        result.append(
            {
                "id": account["id"],
                "name": account["full_name"],
                "role": account["role"],
                "specialty": row.get("specialty"),
                "registration": row.get("registration_number"),
                "facility": row.get("facility"),
                "verified": True,
            }
        )
    return result


@router.post("/reviews", status_code=status.HTTP_201_CREATED, summary="Request an expert review")
def create_review(
    payload: ReviewCreate,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return review_service.create(
        repo, auth.user, payload.model_dump(), context=client_context(request)
    )


@router.get("/reviews", summary="List the signed-in patient's review requests")
def my_reviews(user: dict = Depends(current_user), repo: Repository = Depends(get_db)) -> list[dict]:
    return review_service.list_for_patient(repo, user)


@router.get("/reviews/queue", summary="Professional review queue")
def review_queue(
    professional: dict = Depends(require_professional),
    repo: Repository = Depends(get_db),
) -> list[dict]:
    return review_service.queue_for_professional(repo, professional)


@router.post("/reviews/{review_id}/decision", summary="Record a professional decision")
def record_decision(
    review_id: str,
    payload: ReviewDecision,
    request: Request,
    professional: dict = Depends(require_professional),
    repo: Repository = Depends(get_db),
) -> dict:
    return review_service.decide(
        repo,
        professional,
        review_id,
        payload.model_dump(),
        context=client_context(request),
    )


@router.get("/professional/patients", summary="Patients who shared records with the professional")
def professional_patients(
    professional: dict = Depends(require_professional),
    repo: Repository = Depends(get_db),
) -> list[dict]:
    return review_service.patients_for_professional(repo, professional)


@router.get("/professional/patients/{patient_id}", summary="Full record for an authorised patient")
def professional_patient(
    patient_id: str,
    professional: dict = Depends(require_professional),
    repo: Repository = Depends(get_db),
) -> dict:
    record = review_service.patient_record(repo, professional, patient_id)
    patients = review_service.patients_for_professional(repo, professional)
    summary = next((item for item in patients if item["id"] == patient_id), None)
    if summary is None:
        raise NotFound()
    return {**record, "summary": summary}


@router.get("/professional/overview", summary="Professional workspace summary")
def professional_overview(
    professional: dict = Depends(require_professional),
    repo: Repository = Depends(get_db),
) -> dict:
    patients = review_service.patients_for_professional(repo, professional)
    queue = review_service.queue_for_professional(repo, professional)
    return {
        "patients": len(patients),
        "pendingReviews": sum(1 for item in queue if item["status"] in {"pending", "in_progress"}),
        "completedReviews": sum(1 for item in queue if item["status"] == "completed"),
        "openFindings": sum(item.get("openFindings") or 0 for item in patients),
        "verification": {
            "verified": True,
            "role": professional["role"],
        },
        "notice": "Only patients who explicitly shared their record are listed.",
    }
