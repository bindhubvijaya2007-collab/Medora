"""Administration, verification, dataset and audit endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Request

from app.api.deps import client_context, get_db, require_admin
from app.database.repository import Repository
from app.schemas.admin import DatasetCreate, RoleUpdate, SourceCreate, VerificationDecision
from app.services import admin_service, review_service

router = APIRouter(prefix="/admin", tags=["Administration"], dependencies=[Depends(require_admin)])


@router.get("/overview", summary="Platform overview")
def overview(admin: dict = Depends(require_admin), repo: Repository = Depends(get_db)) -> dict:
    return admin_service.overview(repo, admin)


@router.get("/users", summary="List users, roles and verification status")
def users(admin: dict = Depends(require_admin), repo: Repository = Depends(get_db)) -> list[dict]:
    return admin_service.users(repo, admin)


@router.post("/users/{user_id}/verification", summary="Approve or reject a professional verification")
def verify_professional(
    user_id: str,
    payload: VerificationDecision,
    request: Request,
    admin: dict = Depends(require_admin),
    repo: Repository = Depends(get_db),
) -> dict:
    return admin_service.verify_professional(
        repo,
        admin,
        user_id,
        approved=payload.approved,
        reason=payload.reason,
        context=client_context(request),
    )


@router.patch("/users/{user_id}/role", summary="Change a user's role")
def update_role(
    user_id: str,
    payload: RoleUpdate,
    request: Request,
    admin: dict = Depends(require_admin),
    repo: Repository = Depends(get_db),
) -> dict:
    """Administrators cannot demote themselves; verified status is never self-assigned."""
    return admin_service.update_role(
        repo, admin, user_id, payload.role, context=client_context(request)
    )


@router.get("/professional-verifications", summary="Pending professional verifications")
def pending_verifications(
    admin: dict = Depends(require_admin), repo: Repository = Depends(get_db)
) -> list[dict]:
    return admin_service.professional_verifications_pending(repo, admin)


@router.get("/sources", summary="Data-source and dataset provenance")
def sources(admin: dict = Depends(require_admin), repo: Repository = Depends(get_db)) -> list[dict]:
    return admin_service.sources(repo, admin)


@router.post("/sources", summary="Record a permitted data source with licence metadata")
def create_source(
    payload: SourceCreate,
    request: Request,
    admin: dict = Depends(require_admin),
    repo: Repository = Depends(get_db),
) -> dict:
    return admin_service.create_source(
        repo, admin, payload.model_dump(), context=client_context(request)
    )


@router.get("/datasets", summary="List datasets")
def datasets(admin: dict = Depends(require_admin), repo: Repository = Depends(get_db)) -> list[dict]:
    return admin_service.sources(repo, admin)


@router.post("/datasets", summary="Register a dataset with licence and permitted use")
def create_dataset(
    payload: DatasetCreate,
    request: Request,
    admin: dict = Depends(require_admin),
    repo: Repository = Depends(get_db),
) -> dict:
    return admin_service.create_dataset(
        repo, admin, payload.model_dump(), context=client_context(request)
    )


@router.get("/ingestion", summary="Ingestion run history")
def ingestion(admin: dict = Depends(require_admin), repo: Repository = Depends(get_db)) -> list[dict]:
    return admin_service.ingestion_runs(repo, admin)


@router.get("/audit-logs", summary="Audit log")
def audit_logs(
    limit: int = Query(default=100, ge=1, le=500),
    admin: dict = Depends(require_admin),
    repo: Repository = Depends(get_db),
) -> list[dict]:
    return admin_service.audit_logs(repo, admin, limit=limit)


@router.get("/errors", summary="Open operational errors")
def errors(admin: dict = Depends(require_admin), repo: Repository = Depends(get_db)) -> list[dict]:
    return admin_service.errors(repo, admin)


@router.get("/activity", summary="Recent administrative activity")
def activity(admin: dict = Depends(require_admin), repo: Repository = Depends(get_db)) -> list[dict]:
    return admin_service.activity(repo, admin)


@router.get("/consents", summary="Aggregated consent counts only")
def consents(admin: dict = Depends(require_admin), repo: Repository = Depends(get_db)) -> dict:
    return admin_service.consent_summary(repo, admin)


@router.get("/translations", summary="Translation coverage and verification status")
def translations(admin: dict = Depends(require_admin)) -> list[dict]:
    return admin_service.translation_coverage()


@router.get("/reviews", summary="All expert reviews")
def reviews(admin: dict = Depends(require_admin), repo: Repository = Depends(get_db)) -> list[dict]:
    return review_service.all_reviews(repo)


@router.get("/feedback", summary="User feedback")
def feedback(admin: dict = Depends(require_admin), repo: Repository = Depends(get_db)) -> list[dict]:
    return admin_service.feedback_list(repo, admin)
