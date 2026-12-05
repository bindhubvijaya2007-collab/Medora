"""Health report generation, PDF export and consent-based sharing."""

from __future__ import annotations

import io
from datetime import date, datetime
from typing import Any
from xml.sax.saxutils import escape

from app.core.authz import is_verified_professional, require_patient_access
from app.core.errors import Forbidden, NotFound, ValidationFailure
from app.core.i18n import clinical_text
from app.core.ids import iso, new_id, utcnow
from app.database.repository import Repository
from app.services import audit_service, notification_service, profile_service, record_service

PDF_FONT_NAME = "Helvetica"


def generate(
    repo: Repository,
    user: dict[str, Any],
    *,
    from_date: date | None = None,
    to_date: date | None = None,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    context = context or {}
    profile_service.require_health_consent(repo, user)
    if from_date and to_date and from_date > to_date:
        raise ValidationFailure(details=[{"field": "from", "message": "The start date must be before the end date."}])

    report_id = new_id("rpt")
    payload = record_service.build_report(
        repo, user, from_date=from_date, to_date=to_date, report_id=report_id
    )
    now = utcnow()
    with repo.atomic():
        repo.insert(
            "health_reports",
            {
                "id": report_id,
                "user_id": user["id"],
                "period_from": from_date,
                "period_to": to_date,
                "report_payload": payload,
                "status": "generated",
                "version": 1,
                "generated_at": now,
                "shared_with": [],
                "pdf_storage_path": None,
                "created_at": now,
            },
        )
        notification_service.create(
            repo,
            user_id=user["id"],
            notification_type="report",
            title="Health report ready",
            body="Your consolidated health report has been generated. You can download it as a PDF or share it with a verified professional.",
            link="/app/reports",
        )
        audit_service.record(
            repo,
            actor=user,
            action="report.generated",
            target_type="health_report",
            target_id=report_id,
            context=context,
            details={"from": str(from_date), "to": str(to_date)},
        )
    return payload


def list_reports(repo: Repository, user: dict[str, Any], *, limit: int = 50) -> list[dict[str, Any]]:
    rows = repo.list(
        "health_reports",
        filters={"user_id": user["id"]},
        order_by="generated_at",
        descending=True,
        limit=limit,
    )
    return [
        {
            "id": row["id"],
            "generatedAt": iso(row.get("generated_at")),
            "period": {
                "from": record_service._text_date(row.get("period_from")) or None,
                "to": record_service._text_date(row.get("period_to")) or None,
            },
            "version": row.get("version") or 1,
            "status": row.get("status") or "generated",
            "counts": (row.get("report_payload") or {}).get("counts") or {},
            "sharedWith": row.get("shared_with") or [],
        }
        for row in rows
    ]


def get(repo: Repository, actor: dict[str, Any], report_id: str) -> dict[str, Any]:
    row = repo.get("health_reports", report_id)
    if not row:
        raise NotFound()
    require_patient_access(repo, actor, row["user_id"])
    return row.get("report_payload") or {}


def get_row(repo: Repository, actor: dict[str, Any], report_id: str) -> dict[str, Any]:
    row = repo.get("health_reports", report_id)
    if not row:
        raise NotFound()
    require_patient_access(repo, actor, row["user_id"])
    return row


# ----------------------------------------------------------------------- PDF
def _register_font() -> str:
    """Register a Unicode-capable font when available; otherwise Helvetica."""
    global PDF_FONT_NAME
    if PDF_FONT_NAME != "Helvetica":
        return PDF_FONT_NAME
    try:
        from reportlab.pdfbase import pdfmetrics
        from reportlab.pdfbase.ttfonts import TTFont

        for path in (
            "C:/Windows/Fonts/Nirmala.ttf",
            "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
            "/System/Library/Fonts/Supplemental/Arial Unicode.ttf",
        ):
            try:
                pdfmetrics.registerFont(TTFont("MedoraUnicode", path))
                PDF_FONT_NAME = "MedoraUnicode"
                return PDF_FONT_NAME
            except Exception:  # noqa: BLE001 - font availability is environment-specific
                continue
    except Exception:  # noqa: BLE001
        pass
    return PDF_FONT_NAME


def _safe(text: Any) -> str:
    value = "" if text is None else str(text)
    if PDF_FONT_NAME == "Helvetica":
        # Standard PDF fonts only cover Latin-1. The JSON export preserves the
        # original text; the PDF notes this limitation.
        value = value.encode("latin-1", "replace").decode("latin-1")
    return escape(value)


def render_pdf(report: dict[str, Any]) -> bytes:
    """Render a report to PDF. Missing information is never filled in."""
    from reportlab.lib import colors
    from reportlab.lib.pagesizes import A4
    from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
    from reportlab.lib.units import mm
    from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle

    font = _register_font()
    buffer = io.BytesIO()
    doc = SimpleDocTemplate(
        buffer,
        pagesize=A4,
        leftMargin=18 * mm,
        rightMargin=18 * mm,
        topMargin=18 * mm,
        bottomMargin=18 * mm,
        title="MEDORA Health Report",
        author="MEDORA",
        subject="Patient-authorised health report",
    )
    styles = getSampleStyleSheet()
    base = ParagraphStyle("MedoraBase", parent=styles["Normal"], fontName=font, fontSize=9.5, leading=13)
    h1 = ParagraphStyle("MedoraH1", parent=base, fontSize=18, leading=22, spaceAfter=6, textColor=colors.HexColor("#0f172a"))
    h2 = ParagraphStyle("MedoraH2", parent=base, fontSize=12, leading=16, spaceBefore=10, spaceAfter=4, textColor=colors.HexColor("#0f766e"))
    small = ParagraphStyle("MedoraSmall", parent=base, fontSize=8, leading=11, textColor=colors.HexColor("#475569"))
    warn = ParagraphStyle("MedoraWarn", parent=base, fontSize=9, leading=12, textColor=colors.HexColor("#9a3412"))

    story: list[Any] = []
    story.append(Paragraph("MEDORA Health Report", h1))
    patient = report.get("patient") or {}
    story.append(
        Paragraph(
            f"<b>Patient:</b> {_safe(patient.get('name'))} &nbsp;&nbsp; "
            f"<b>Record ID:</b> {_safe(patient.get('id'))}<br/>"
            f"<b>Generated:</b> {_safe(report.get('generatedAt'))} &nbsp;&nbsp; "
            f"<b>Period:</b> {_safe((report.get('period') or {}).get('from') or 'start')} to "
            f"{_safe((report.get('period') or {}).get('to') or 'today')}",
            base,
        )
    )
    story.append(Spacer(1, 6))
    prototype = report.get("prototypeLabel") or clinical_text("report.prototype_label")
    story.append(Paragraph(f"<b>Prototype notice:</b> {_safe(prototype.get('text') if isinstance(prototype, dict) else prototype)}", warn))
    story.append(Paragraph("Report generated in English to preserve the exact clinical wording. Kannada, Hindi, Telugu and Tamil interface translations are not clinically verified.", small))

    story.append(Paragraph("Patient profile", h2))
    profile_rows = [
        ["Full name", _safe(patient.get("name"))],
        ["Date of birth", _safe(patient.get("dob") or "Not recorded")],
        ["Sex", _safe(patient.get("gender") or "Not recorded")],
        ["Blood group", _safe(patient.get("bloodGroup") or "Not recorded")],
        ["Member since", _safe(patient.get("memberSince") or "Not recorded")],
        ["Language", _safe(patient.get("language"))],
    ]
    table = Table(profile_rows, colWidths=[45 * mm, 120 * mm])
    table.setStyle(
        TableStyle(
            [
                ("FONTNAME", (0, 0), (-1, -1), font),
                ("FONTSIZE", (0, 0), (-1, -1), 9),
                ("TEXTCOLOR", (0, 0), (0, -1), colors.HexColor("#334155")),
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 3),
            ]
        )
    )
    story.append(table)

    def section(title: str, lines: list[str]) -> None:
        story.append(Paragraph(title, h2))
        if not lines:
            story.append(Paragraph("No record available in the selected period. This is not evidence that the information does not exist.", small))
            return
        for line in lines:
            story.append(Paragraph(f"• {line}", base))

    section(
        "Known and suspected allergies",
        [
            f"{_safe(item.get('allergen'))} — {_safe(item.get('type'))}, severity {_safe(item.get('severity'))}"
            f"{', professionally confirmed' if item.get('professionalConfirmed') else ', not professionally confirmed'}"
            f". Reaction: {_safe(item.get('reaction') or 'not recorded')}"
            for item in report.get("allergies") or []
        ],
    )
    section(
        "Recorded health conditions",
        [
            f"{_safe(item.get('name'))} ({_safe(item.get('type'))}, {_safe(item.get('recordedOn'))}) — {_safe(item.get('notes') or 'no notes')}"
            for item in report.get("conditions") or []
        ],
    )
    section(
        "Current medicines",
        [
            f"{_safe(item.get('brand') or item.get('name'))} {_safe(item.get('strength'))} — {_safe(item.get('dosage') or 'dose not recorded')}"
            f" ({_safe(item.get('frequency') or 'schedule not recorded')}); source: {_safe(item.get('source'))}"
            for item in report.get("medications") or []
        ],
    )
    section(
        "Historical medicines",
        [
            f"{_safe(item.get('brand') or item.get('name'))} — {_safe(item.get('startedOn'))} to {_safe(item.get('endedOn') or 'not recorded')}. {_safe(item.get('reason') or '')}"
            for item in report.get("previousMedications") or []
        ],
    )
    section(
        "Health measurements",
        [
            f"{_safe(item.get('label'))}: {_safe(item.get('value'))} {_safe(item.get('unit'))} on {_safe(item.get('measuredOn'))} ({_safe(item.get('source'))})"
            for item in report.get("measurements") or []
        ],
    )
    section(
        "Uploaded documents",
        [
            f"{_safe(item.get('name'))} — {_safe(item.get('category'))}, uploaded {_safe(item.get('uploadedOn'))}"
            for item in report.get("documents") or []
        ],
    )
    section(
        "Automated allergy checks",
        [
            f"{_safe(item.get('date'))}: {_safe(item.get('medicineName'))} — {_safe(item.get('category'))}"
            for item in report.get("allergyChecks") or []
        ],
    )
    section(
        "Automated interaction checks",
        [
            f"{_safe(item.get('date'))}: {_safe(', '.join(item.get('medicineNames') or []))} — {_safe(item.get('overall'))}"
            for item in report.get("interactionChecks") or []
        ],
    )
    section(
        "Automated duplication checks",
        [
            f"{_safe(item.get('date'))}: {_safe(item.get('first'))} / {_safe(item.get('second'))} — {_safe(item.get('category'))}"
            for item in report.get("duplicationChecks") or []
        ],
    )
    section(
        "Symptom screening history",
        [
            f"{_safe(item.get('date'))}: {_safe(', '.join(item.get('symptoms') or []))} — screening level {_safe(item.get('result'))}; next step: {_safe(item.get('nextStep'))}"
            for item in report.get("screeningHistory") or []
        ],
    )
    section(
        "Expert review notes",
        [
            f"{_safe(item.get('requestedOn'))}: {_safe(item.get('subject'))} — status {_safe(item.get('status'))}"
            + (f"; decision: {_safe(item.get('professionalDecision'))}" if item.get("professionalDecision") else "")
            for item in report.get("reviews") or []
        ],
    )
    section(
        "Pending alerts",
        [f"{_safe(item.get('date'))}: {_safe(item.get('title'))} — {_safe(item.get('body'))}" for item in report.get("pendingAlerts") or []],
    )

    story.append(Paragraph("Data sources and verification", h2))
    for source in report.get("dataSources") or []:
        story.append(Paragraph(f"• {_safe(source.get('name'))}", base))
    verification = report.get("verificationStatus") or {}
    story.append(
        Paragraph(
            f"Clinician-confirmed allergies: {_safe(verification.get('clinicianConfirmedAllergies', 0))}; "
            f"unconfirmed allergies: {_safe(verification.get('unconfirmedAllergies', 0))}; "
            f"automated findings not clinically confirmed: {_safe(verification.get('automatedFindingsNotClinicallyConfirmed', 0))}.",
            base,
        )
    )
    story.append(Spacer(1, 6))
    for notice in report.get("notices") or []:
        story.append(Paragraph(f"<i>{_safe(notice)}</i>", small))

    def footer(canvas, doc_object):  # noqa: ANN001
        canvas.saveState()
        canvas.setFont(font, 8)
        canvas.setFillColor(colors.HexColor("#64748b"))
        canvas.drawString(18 * mm, 10 * mm, "MEDORA prototype — not clinically validated. Decision support only.")
        canvas.drawRightString(192 * mm, 10 * mm, f"Page {doc_object.page}")
        canvas.restoreState()

    doc.build(story, onFirstPage=footer, onLaterPages=footer)
    return buffer.getvalue()


def filename_for(report: dict[str, Any]) -> str:
    patient = report.get("patient") or {}
    safe_name = "".join(ch for ch in (patient.get("name") or "patient") if ch.isalnum() or ch in "-_") or "patient"
    stamp = datetime.now().strftime("%Y%m%d")
    return f"medora-health-report-{safe_name}-{stamp}.pdf"


# --------------------------------------------------------------------- sharing
def share(
    repo: Repository,
    user: dict[str, Any],
    report_id: str,
    *,
    professional_id: str,
    consent: bool,
    note: str | None = None,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    context = context or {}
    if not consent:
        raise MedoraConsentError()

    row = repo.get("health_reports", report_id)
    if not row or row["user_id"] != user["id"]:
        raise NotFound()

    professional = repo.get("users", professional_id)
    if not professional or not is_verified_professional(professional):
        raise ValidationFailure(
            details=[{"field": "professionalId", "message": "Select a verified doctor or pharmacist."}]
        )

    sharing_consent = repo.find_one(
        "consent_records", user_id=user["id"], consent_type="professional_sharing"
    )
    if not sharing_consent or sharing_consent.get("status") != "granted":
        raise MedoraConsentError(
            details={"message": "Grant the record-sharing consent in Settings before sharing a report."}
        )

    now = utcnow()
    with repo.atomic():
        repo.insert(
            "report_shares",
            {
                "id": new_id("shr"),
                "report_id": report_id,
                "patient_id": user["id"],
                "professional_id": professional_id,
                "consent_record_id": sharing_consent["id"],
                "scope": {"sections": "full_report", "note": note},
                "shared_at": now,
                "expires_at": None,
                "revoked_at": None,
            },
        )
        existing_grant = repo.find_one(
            "patient_access_grants", patient_id=user["id"], professional_id=professional_id
        )
        if existing_grant:
            repo.update(
                "patient_access_grants",
                existing_grant["id"],
                {"status": "active", "revoked_at": None, "consent_record_id": sharing_consent["id"]},
            )
        else:
            repo.insert(
                "patient_access_grants",
                {
                    "id": new_id("grant"),
                    "patient_id": user["id"],
                    "professional_id": professional_id,
                    "scope": ["records", "reports"],
                    "status": "active",
                    "consent_record_id": sharing_consent["id"],
                    "granted_at": now,
                    "expires_at": None,
                    "revoked_at": None,
                },
            )
        shared_with = list(row.get("shared_with") or [])
        shared_with.append(
            {
                "professionalId": professional_id,
                "name": professional["full_name"],
                "sharedAt": iso(now),
                "note": note,
            }
        )
        repo.update("health_reports", report_id, {"shared_with": shared_with})
        notification_service.create(
            repo,
            user_id=professional_id,
            notification_type="share",
            title="Health report shared with you",
            body=f"{user['full_name']} shared a health report for professional review.",
            link="/app/professional/patients",
        )
        audit_service.record(
            repo,
            actor=user,
            action="report.shared",
            target_type="health_report",
            target_id=report_id,
            context=context,
            details={"professionalId": professional_id},
        )

    return {
        "shared": True,
        "with": professional["full_name"],
        "sharedAt": iso(now),
        "message": "Report shared with the selected professional.",
    }


class MedoraConsentError(Forbidden):
    def __init__(self, details: Any = None) -> None:
        super().__init__("report.consent_required", code="consent_required", details=details)


def revoke_share(
    repo: Repository,
    user: dict[str, Any],
    report_id: str,
    professional_id: str,
    *,
    context: dict[str, Any] | None = None,
) -> dict[str, Any]:
    row = repo.get("health_reports", report_id)
    if not row or row["user_id"] != user["id"]:
        raise NotFound()
    now = utcnow()
    for share_row in repo.list("report_shares", filters={"report_id": report_id, "professional_id": professional_id}):
        repo.update("report_shares", share_row["id"], {"revoked_at": now})
    grant = repo.find_one("patient_access_grants", patient_id=user["id"], professional_id=professional_id)
    if grant:
        repo.update("patient_access_grants", grant["id"], {"status": "revoked", "revoked_at": now})
    remaining = [
        item for item in (row.get("shared_with") or []) if item.get("professionalId") != professional_id
    ]
    repo.update("health_reports", report_id, {"shared_with": remaining})
    audit_service.record(
        repo,
        actor=user,
        action="report.share_revoked",
        target_type="health_report",
        target_id=report_id,
        context=context or {},
        details={"professionalId": professional_id},
    )
    return {"reportId": report_id, "professionalId": professional_id, "revoked": True}
