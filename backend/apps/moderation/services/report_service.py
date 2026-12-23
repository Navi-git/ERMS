import os
from datetime import timedelta
from django.db import IntegrityError, transaction
from django.db.models import Avg, Count, F, Q
from django.utils import timezone

from apps.accounts.admin_services import suspend_user as suspend_user_account
from apps.accounts.audit import record_audit_log
from apps.accounts.models import User
from apps.companies.models import Company
from apps.jobs.models import Job, JobStatus, Report, ReportStatus
from apps.messaging.models import Message
from apps.moderation.models import ReportActivity, ReportActivityType
from apps.notifications.models import NotificationType
from apps.notifications.services import notification_service
from shared.constants.roles import Role
from shared.exceptions.api import ApiError
from shared.storage import save_public_file

ALLOWED_TARGET_TYPES = ("job", "company", "user", "message")
ALLOWED_EVIDENCE_MIME_TYPES = {
    "image/png",
    "image/jpeg",
    "image/webp",
    "application/pdf",
}
ALLOWED_EVIDENCE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp", ".pdf"}
MAX_EVIDENCE_SIZE_BYTES = 5 * 1024 * 1024  # 5 MB

RESOLUTION_ACTIONS = (
    "dismiss",
    "warn",
    "hold_job",
    "close_job",
    "suspend_company",
    "suspend_user",
    "delete_message",
)


def _validate_evidence_file(file_obj):
    if not file_obj:
        return
    if file_obj.size > MAX_EVIDENCE_SIZE_BYTES:
        raise ApiError("file_too_large", "Evidence file must be 5MB or smaller.", 400)
    ext = os.path.splitext(file_obj.name or "")[1].lower()
    content_type = getattr(file_obj, "content_type", "") or ""
    if ext not in ALLOWED_EVIDENCE_EXTENSIONS and content_type not in ALLOWED_EVIDENCE_MIME_TYPES:
        raise ApiError(
            "invalid_file_type",
            "Only PNG, JPG, WebP, and PDF files are allowed as evidence.",
            400,
        )


def _save_evidence_file(report_id: int, file_obj) -> str:
    _validate_evidence_file(file_obj)
    safe_name = os.path.basename(file_obj.name or "evidence")
    rel_path = f"moderation/reports/{report_id}/{timezone.now().strftime('%Y%m%d%H%M%S')}_{safe_name}"
    _, url = save_public_file(rel_path, file_obj)
    return url


def _verify_target_exists(target_type: str, target_id: int):
    if target_type == "job":
        obj = Job.objects.select_related("company").filter(id=target_id).first()
    elif target_type == "company":
        obj = Company.objects.filter(id=target_id).first()
    elif target_type == "user":
        obj = User.objects.filter(id=target_id).first()
    elif target_type == "message":
        obj = Message.objects.select_related("conversation", "sender").filter(id=target_id).first()
    else:
        raise ApiError("invalid_target_type", f"Unsupported target_type '{target_type}'.", 400)

    if not obj:
        raise ApiError("target_not_found", f"{target_type.title()} #{target_id} was not found.", 404)
    return obj


def _resolve_target_owner_user(target_type: str, target_id: int):
    """Return the primary User associated with a reported target for warnings/notifications."""
    if target_type == "job":
        job = Job.objects.select_related("created_by", "company__admin_user").filter(id=target_id).first()
        if not job:
            return None
        return job.created_by or (job.company.admin_user if job.company else None)
    if target_type == "company":
        company = Company.objects.select_related("admin_user").filter(id=target_id).first()
        return company.admin_user if company else None
    if target_type == "user":
        return User.objects.filter(id=target_id).first()
    if target_type == "message":
        msg = Message.objects.select_related("sender").filter(id=target_id).first()
        return msg.sender if msg else None
    return None


def notify_admins_new_report(report: Report) -> None:
    """Create and push a real-time notification to active super admins for a new report."""
    reporter_label = "Anonymous"
    if report.reporter:
        reporter_label = report.reporter.full_name or report.reporter.email

    summary = report.title or report.reason or f"Reported {report.target_type} #{report.target_id}"
    preview = summary if len(summary) <= 120 else f"{summary[:117]}..."

    admins = User.objects.filter(role=Role.SUPER_ADMIN, is_active=True)
    if report.reporter_id:
        admins = admins.exclude(id=report.reporter_id)

    for admin in admins:
        notification_service.notify(
            user=admin,
            notification_type=NotificationType.SYSTEM,
            title=f"New {report.target_type.title()} Report",
            message=f"{reporter_label}: {preview}",
            redirect_url=f"/admin/reports/{report.id}",
            source_type="report",
            source_id=report.id,
        )


def create_report(
    *,
    reporter,
    target_type: str,
    target_id: int,
    reason: str,
    title: str = None,
    description: str = "",
    evidence_file=None,
    request=None,
):
    if target_type not in ALLOWED_TARGET_TYPES:
        raise ApiError(
            "invalid_target_type",
            f"target_type must be one of: {', '.join(ALLOWED_TARGET_TYPES)}.",
            400,
        )
    if not reason or not reason.strip():
        raise ApiError("reason_required", "A reason is required to submit a report.", 400)

    _verify_target_exists(target_type, target_id)
    _validate_evidence_file(evidence_file)

    if reporter and Report.objects.filter(
        reporter=reporter,
        target_type=target_type,
        target_id=target_id,
        status__in=[ReportStatus.PENDING, ReportStatus.IN_REVIEW],
    ).exists():
        raise ApiError(
            "duplicate_report",
            "You already have an open report for this item.",
            409,
        )

    try:
        with transaction.atomic():
            report = Report.objects.create(
                reporter=reporter,
                target_type=target_type,
                target_id=target_id,
                reason=reason.strip(),
                title=(title or f"Reported {target_type} #{target_id}")[:255],
                description=(description or "").strip(),
                status=ReportStatus.PENDING,
            )

            if evidence_file:
                file_url = _save_evidence_file(report.id, evidence_file)
                ReportActivity.objects.create(
                    report=report,
                    actor=reporter,
                    activity_type=ReportActivityType.EVIDENCE,
                    content="Initial evidence attached by reporter.",
                    file_url=file_url,
                )

            record_audit_log(
                actor=reporter,
                action="report_created",
                entity_type="report",
                entity_id=report.id,
                details={
                    "target_type": target_type,
                    "target_id": target_id,
                    "reason": report.reason,
                },
                request=request,
            )

            notify_admins_new_report(report)
    except IntegrityError:
        raise ApiError("duplicate_report", "You already have an open report for this item.", 409)

    return report


def assign_report(*, admin_user, report_id: int, assignee_id: int = None, request=None):
    report = Report.objects.filter(id=report_id).first()
    if not report:
        raise ApiError("report_not_found", "Report not found.", 404)

    target_assignee = admin_user
    if assignee_id is not None:
        target_assignee = User.objects.filter(id=assignee_id, role=Role.SUPER_ADMIN.value).first()
        if not target_assignee:
            raise ApiError("invalid_assignee", "Assignee must be an active Super Admin.", 400)

    with transaction.atomic():
        old_status = report.status
        if report.status == ReportStatus.PENDING:
            report.status = ReportStatus.IN_REVIEW
            report.save(update_fields=["status", "updated_at"])

        assignee_name = (target_assignee.full_name or "").strip() or target_assignee.email
        activity = ReportActivity.objects.create(
            report=report,
            actor=admin_user,
            activity_type=ReportActivityType.ASSIGNED,
            content=f"Assigned to {assignee_name}",
            metadata={
                "assignee_id": target_assignee.id,
                "assignee_name": assignee_name,
                "assignee_email": target_assignee.email,
            },
        )

        record_audit_log(
            actor=admin_user,
            action="report_assigned",
            entity_type="report",
            entity_id=report.id,
            old_values={"status": old_status},
            new_values={"status": report.status, "assignee_id": target_assignee.id},
            request=request,
        )

    return report, activity


def add_report_activity(
    *,
    admin_user,
    report_id: int,
    activity_type: str,
    content: str = "",
    evidence_file=None,
    request=None,
):
    report = Report.objects.filter(id=report_id).first()
    if not report:
        raise ApiError("report_not_found", "Report not found.", 404)

    if activity_type not in (ReportActivityType.NOTE, ReportActivityType.EVIDENCE):
        raise ApiError("invalid_activity_type", "Activity type must be 'note' or 'evidence'.", 400)

    if activity_type == ReportActivityType.NOTE and not (content or "").strip():
        raise ApiError("content_required", "Note content cannot be empty.", 400)

    if activity_type == ReportActivityType.EVIDENCE and not evidence_file and not (content or "").strip():
        raise ApiError("evidence_required", "Provide a file or evidence description.", 400)

    _validate_evidence_file(evidence_file)

    with transaction.atomic():
        file_url = _save_evidence_file(report.id, evidence_file) if evidence_file else None
        activity = ReportActivity.objects.create(
            report=report,
            actor=admin_user,
            activity_type=activity_type,
            content=(content or "").strip(),
            file_url=file_url,
        )
        record_audit_log(
            actor=admin_user,
            action=f"report_{activity_type}_added",
            entity_type="report",
            entity_id=report.id,
            details={"activity_id": activity.id},
            request=request,
        )

    return activity


def resolve_report(*, admin_user, report_id: int, action: str, note: str = "", request=None):
    if action not in RESOLUTION_ACTIONS:
        raise ApiError(
            "invalid_resolution_action",
            f"action must be one of: {', '.join(RESOLUTION_ACTIONS)}.",
            400,
        )

    report = Report.objects.filter(id=report_id).first()
    if not report:
        raise ApiError("report_not_found", "Report not found.", 404)

    clean_note = (note or "").strip()
    now = timezone.now()

    with transaction.atomic():
        old_status = report.status

        if action == "dismiss":
            new_status = ReportStatus.DISMISSED
        else:
            new_status = ReportStatus.RESOLVED

        # Execute side effects on the reported entity
        if action == "warn":
            owner = _resolve_target_owner_user(report.target_type, report.target_id)
            if owner:
                notification_service.notify(
                    user=owner,
                    notification_type="system",
                    title="Trust & Safety Warning",
                    message=clean_note or f"Your {report.target_type} was flagged for: {report.reason}. Please review platform guidelines.",
                )
        elif action in ("hold_job", "close_job"):
            if report.target_type != "job":
                raise ApiError("invalid_target_for_action", f"Action '{action}' only applies to job reports.", 400)
            job = Job.objects.filter(id=report.target_id).first()
            if not job:
                raise ApiError("target_not_found", "Reported job no longer exists.", 404)
            job.job_status = JobStatus.ON_HOLD if action == "hold_job" else JobStatus.CLOSED
            update_fields = ["job_status", "updated_at"]
            if action == "hold_job":
                job.on_hold_reason = clean_note or f"Placed on hold via Report #{report.id}"
                update_fields.append("on_hold_reason")
            else:
                job.closed_at = now
                update_fields.append("closed_at")
            job.save(update_fields=update_fields)
        elif action == "suspend_company":
            company_id = None
            if report.target_type == "company":
                company_id = report.target_id
            elif report.target_type == "job":
                job = Job.objects.filter(id=report.target_id).first()
                company_id = job.company_id if job else None
            else:
                raise ApiError("invalid_target_for_action", "Cannot suspend company for this report target.", 400)

            company = Company.objects.filter(id=company_id).first()
            if not company:
                raise ApiError("target_not_found", "Company not found.", 404)
            company.suspended_at = now
            company.suspended_by = admin_user
            company.save(update_fields=["suspended_at", "suspended_by", "updated_at"])
        elif action == "suspend_user":
            if report.target_type == "user":
                target_user_id = report.target_id
            elif report.target_type == "message":
                msg = Message.objects.filter(id=report.target_id).first()
                target_user_id = msg.sender_id if msg else None
            else:
                owner = _resolve_target_owner_user(report.target_type, report.target_id)
                target_user_id = owner.id if owner else None

            if not target_user_id:
                raise ApiError("target_not_found", "Target user not found.", 404)
            suspend_user_account(
                admin_user=admin_user,
                user_id=target_user_id,
                reason=clean_note or f"Suspended via Report #{report.id}: {report.reason}",
                request=request,
            )

            notify_admins_new_report(report)
        elif action == "delete_message":
            if report.target_type != "message":
                raise ApiError("invalid_target_for_action", "Action 'delete_message' only applies to message reports.", 400)
            msg = Message.objects.filter(id=report.target_id).first()
            if not msg:
                raise ApiError("target_not_found", "Message not found.", 404)
            msg.content = "[Removed by Trust & Safety Moderation]"
            msg.attachments_data = []
            msg.save(update_fields=["content", "attachments_data"])

        report.status = new_status
        report.resolution_action = action
        report.resolution_note = clean_note
        report.resolved_by = admin_user
        report.resolved_at = now
        report.save(
            update_fields=[
                "status",
                "resolution_action",
                "resolution_note",
                "resolved_by",
                "resolved_at",
                "updated_at",
            ]
        )

        ReportActivity.objects.create(
            report=report,
            actor=admin_user,
            activity_type=ReportActivityType.RESOLVED,
            content=clean_note or f"Resolved with action: {action}",
            metadata={"action": action, "status": new_status},
        )

        record_audit_log(
            actor=admin_user,
            action="report_resolved",
            entity_type="report",
            entity_id=report.id,
            old_values={"status": old_status},
            new_values={
                "status": new_status,
                "resolution_action": action,
                "resolution_note": clean_note,
            },
            request=request,
        )

    return report


def get_target_snapshot(report: Report) -> dict:
    """Build a safe display snapshot + flag counts for the reported entity."""
    now = timezone.now()
    thirty_days_ago = now - timedelta(days=30)

    open_flags_count = Report.objects.filter(
        target_type=report.target_type,
        target_id=report.target_id,
        status__in=[ReportStatus.PENDING, ReportStatus.IN_REVIEW],
    ).count()

    flags_last_30_days = Report.objects.filter(
        target_type=report.target_type,
        target_id=report.target_id,
        created_at__gte=thirty_days_ago,
    ).count()

    snapshot = {
        "target_type": report.target_type,
        "target_id": report.target_id,
        "exists": False,
        "title": f"{report.target_type.title()} #{report.target_id}",
        "subtitle": "",
        "status": None,
        "open_flags_count": open_flags_count,
        "flags_last_30_days": flags_last_30_days,
        "details": {},
    }

    if report.target_type == "job":
        job = Job.objects.select_related("company", "created_by", "work_mode").filter(id=report.target_id).first()
        if job:
            snapshot.update(
                {
                    "exists": True,
                    "title": job.job_title,
                    "subtitle": job.company.name if job.company else "",
                    "status": job.job_status,
                    "details": {
                        "company_id": job.company_id,
                        "company_name": job.company.name if job.company else None,
                        "company_suspended": bool(job.company and job.company.suspended_at),
                        "location": job.location,
                        "work_mode": job.work_mode.value if job.work_mode else None,
                        "employment_type": job.employment_type,
                        "salary_min": str(job.salary_min) if job.salary_min is not None else None,
                        "salary_max": str(job.salary_max) if job.salary_max is not None else None,
                        "salary_currency": job.salary_currency,
                        "description": job.job_description,
                    },
                }
            )
    elif report.target_type == "company":
        company = Company.objects.select_related("industry").filter(id=report.target_id).first()
        if company:
            snapshot.update(
                {
                    "exists": True,
                    "title": company.name,
                    "subtitle": company.industry.value if company.industry else "Company Profile",
                    "status": "suspended" if company.suspended_at else company.verification_status,
                    "details": {
                        "website": company.website_url,
                        "verification_status": company.verification_status,
                        "is_suspended": bool(company.suspended_at),
                    },
                }
            )
    elif report.target_type == "user":
        user = User.objects.filter(id=report.target_id).first()
        if user:
            full_name = (user.full_name or "").strip() or user.email
            snapshot.update(
                {
                    "exists": True,
                    "title": full_name,
                    "subtitle": f"{user.role} • {user.email}",
                    "status": "suspended" if user.suspended_at else ("active" if user.is_active else "inactive"),
                    "details": {
                        "email": user.email,
                        "role": user.role,
                        "is_suspended": bool(user.suspended_at),
                    },
                }
            )
    elif report.target_type == "message":
        msg = Message.objects.select_related("sender", "conversation").filter(id=report.target_id).first()
        if msg:
            sender_name = (
                (msg.sender.full_name or "").strip() or msg.sender.email
                if msg.sender
                else "Unknown"
            )
            snapshot.update(
                {
                    "exists": True,
                    "title": f"Message in Conversation #{msg.conversation_id}",
                    "subtitle": f"Sent by {sender_name}",
                    "status": "removed" if msg.content == "[Removed by Trust & Safety Moderation]" else "active",
                    "details": {
                        "conversation_id": msg.conversation_id,
                        "sender_id": msg.sender_id,
                        "sender_name": sender_name,
                        "content": msg.content,
                        "created_at": msg.created_at.isoformat() if msg.created_at else None,
                    },
                }
            )

    return snapshot


def get_reports_metrics() -> dict:
    now = timezone.now()
    day_ago = now - timedelta(days=1)

    counts = Report.objects.aggregate(
        total=Count("id"),
        pending=Count("id", filter=Q(status=ReportStatus.PENDING)),
        in_review=Count("id", filter=Q(status=ReportStatus.IN_REVIEW)),
        resolved=Count("id", filter=Q(status=ReportStatus.RESOLVED)),
        dismissed=Count("id", filter=Q(status=ReportStatus.DISMISSED)),
        resolved_24h=Count(
            "id",
            filter=Q(
                status__in=[ReportStatus.RESOLVED, ReportStatus.DISMISSED],
                resolved_at__gte=day_ago,
            ),
        ),
    )

    avg_delta = (
        Report.objects.filter(resolved_at__isnull=False)
        .annotate(duration=F("resolved_at") - F("created_at"))
        .aggregate(avg_duration=Avg("duration"))["avg_duration"]
    )
    avg_response_hours = round(avg_delta.total_seconds() / 3600, 1) if avg_delta else 0.0

    return {
        **counts,
        "open_flags": counts["pending"] + counts["in_review"],
        "avg_response_hours": avg_response_hours,
    }
