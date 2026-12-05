"""Health report, PDF export and offline synchronisation endpoints."""

from __future__ import annotations

from fastapi import APIRouter, Depends, Query, Request, Response, status

from app.api.deps import AuthContext, client_context, current_user, get_db, require_auth
from app.database.repository import Repository
from app.schemas.clinical import ReportGenerateRequest, ReportShareRequest
from app.schemas.sync import SyncPushRequest
from app.services import report_service, sync_service

router = APIRouter(tags=["Health reports"])


@router.post("/reports", status_code=status.HTTP_201_CREATED, summary="Generate a consolidated health report")
def generate_report(
    payload: ReportGenerateRequest,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    """
    Generates a dated report from authorised records only. Patient-entered,
    imported, automated and clinician-confirmed information is labelled
    separately. Missing information is never fabricated.
    """
    return report_service.generate(
        repo,
        auth.user,
        from_date=payload.from_date,
        to_date=payload.to_date,
        context=client_context(request),
    )


@router.get("/reports", summary="List generated reports")
def list_reports(user: dict = Depends(current_user), repo: Repository = Depends(get_db)) -> list[dict]:
    return report_service.list_reports(repo, user)


@router.get("/reports/{report_id}", summary="Get a generated report")
def get_report(
    report_id: str,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return report_service.get(repo, auth.user, report_id)


@router.get("/reports/{report_id}/pdf", summary="Download a report as PDF", response_class=Response)
def download_report_pdf(
    report_id: str,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> Response:
    row = report_service.get_row(repo, auth.user, report_id)
    payload = row.get("report_payload") or {}
    pdf = report_service.render_pdf(payload)
    filename = report_service.filename_for(payload)
    return Response(
        content=pdf,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="{filename}"',
            "Cache-Control": "private, no-store",
            "X-Content-Type-Options": "nosniff",
        },
    )


@router.post("/reports/{report_id}/share", summary="Share a report with a verified professional after consent")
def share_report(
    report_id: str,
    payload: ReportShareRequest,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return report_service.share(
        repo,
        auth.user,
        report_id,
        professional_id=payload.professional_id,
        consent=payload.consent,
        note=payload.note,
        context=client_context(request),
    )


@router.delete("/reports/{report_id}/share/{professional_id}", summary="Revoke a report share")
def revoke_share(
    report_id: str,
    professional_id: str,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return report_service.revoke_share(
        repo, auth.user, report_id, professional_id, context=client_context(request)
    )


# --------------------------------------------------------------------- sync
@router.get("/sync/status", summary="Offline synchronisation status")
def sync_status(auth: AuthContext = Depends(require_auth), repo: Repository = Depends(get_db)) -> dict:
    return sync_service.status(repo, auth.user)


@router.post("/sync", summary="Synchronise offline records and detect conflicts")
def sync_now(
    payload: SyncPushRequest,
    request: Request,
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    return sync_service.sync(
        repo, auth.user, payload.model_dump(), context=client_context(request)
    )


@router.get("/sync/download", summary="Download a versioned offline bundle")
def download_bundle(
    types: str | None = Query(default=None, description="Comma-separated record types"),
    auth: AuthContext = Depends(require_auth),
    repo: Repository = Depends(get_db),
) -> dict:
    selected = [item.strip() for item in types.split(",")] if types else None
    return sync_service.bundle(
        repo, auth.user, types=selected, current_session_id=auth.session_id
    )
