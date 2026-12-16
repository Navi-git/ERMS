from django.db import transaction
from django.db.models import F, Q

from apps.accounts.audit import record_audit_log
from apps.accounts.models import User
from apps.moderation.models import HelpAudience, HelpFaq, HelpQuestion, HelpQuestionStatus
from apps.notifications.models import NotificationType
from apps.notifications.services import notification_service
from shared.constants.roles import Role
from shared.exceptions.api import ApiError


def list_public_faqs(*, audience: str = None, category: str = None, search: str = None):
    qs = HelpFaq.objects.filter(is_published=True)
    if audience in (HelpAudience.CANDIDATE, HelpAudience.RECRUITER):
        qs = qs.filter(Q(audience=audience) | Q(audience=HelpAudience.BOTH))
    if category:
        qs = qs.filter(category__iexact=category.strip())
    if search:
        term = search.strip()
        qs = qs.filter(Q(question__icontains=term) | Q(answer__icontains=term) | Q(category__icontains=term))
    return qs.order_by("sort_order", "-created_at")


def vote_faq(*, faq_id: int, vote: str):
    if vote not in ("yes", "no"):
        raise ApiError("invalid_vote", "Vote must be 'yes' or 'no'.", 400)

    faq = HelpFaq.objects.filter(id=faq_id, is_published=True).first()
    if not faq:
        raise ApiError("faq_not_found", "FAQ not found.", 404)

    field = "helpful_yes_count" if vote == "yes" else "helpful_no_count"
    HelpFaq.objects.filter(id=faq.id).update(**{field: F(field) + 1})
    faq.refresh_from_db()
    return faq


def submit_help_question(*, user, audience: str, question_text: str):
    if audience not in (HelpAudience.CANDIDATE, HelpAudience.RECRUITER):
        raise ApiError("invalid_audience", "Audience must be 'candidate' or 'recruiter'.", 400)
    if not question_text or not question_text.strip():
        raise ApiError("question_required", "Question text cannot be empty.", 400)

    clean_text = question_text.strip()
    with transaction.atomic():
        inquiry = HelpQuestion.objects.create(
            submitted_by=user,
            audience=audience,
            question_text=clean_text,
            status=HelpQuestionStatus.OPEN,
        )

        sender_label = getattr(user, "full_name", None) or getattr(user, "email", "A user")
        preview = clean_text if len(clean_text) <= 120 else f"{clean_text[:117]}..."
        admins = User.objects.filter(role=Role.SUPER_ADMIN, is_active=True)
        for admin in admins:
            notification_service.notify(
                user=admin,
                notification_type=NotificationType.SYSTEM,
                title=f"New {audience.title()} Help Question",
                message=f"{sender_label}: {preview}",
                redirect_url="/admin/help",
                source_type="help_question",
                source_id=inquiry.id,
            )

    return inquiry


def convert_question_to_faq(*, admin_user, question_id: int, faq_data: dict, request=None):
    inquiry = HelpQuestion.objects.filter(id=question_id).first()
    if not inquiry:
        raise ApiError("question_not_found", "Help question not found.", 404)

    with transaction.atomic():
        faq = HelpFaq.objects.create(
            audience=faq_data.get("audience") or inquiry.audience,
            category=faq_data["category"].strip(),
            question=faq_data["question"].strip(),
            answer=faq_data["answer"].strip(),
            sort_order=faq_data.get("sort_order", 0),
            is_published=faq_data.get("is_published", True),
        )
        inquiry.status = HelpQuestionStatus.ANSWERED
        inquiry.linked_faq = faq
        inquiry.save(update_fields=["status", "linked_faq"])

        record_audit_log(
            actor=admin_user,
            action="help_question_converted_to_faq",
            entity_type="help_question",
            entity_id=inquiry.id,
            new_values={"faq_id": faq.id, "is_published": faq.is_published},
            request=request,
        )

        if inquiry.submitted_by_id:
            target_url = "/recruiter/help" if inquiry.audience == HelpAudience.RECRUITER else "/candidate/help"
            q_preview = faq.question if len(faq.question) <= 100 else f"{faq.question[:97]}..."
            notification_service.notify(
                user=inquiry.submitted_by,
                notification_type=NotificationType.SYSTEM,
                title="Your Help Question Was Answered",
                message=f"An admin answered your question: {q_preview}",
                redirect_url=target_url,
                source_type="help_question",
                source_id=inquiry.id,
            )

    return inquiry, faq


def dismiss_help_question(*, admin_user, question_id: int, request=None):
    inquiry = HelpQuestion.objects.filter(id=question_id).first()
    if not inquiry:
        raise ApiError("question_not_found", "Help question not found.", 404)

    with transaction.atomic():
        inquiry.status = HelpQuestionStatus.CLOSED
        inquiry.save(update_fields=["status"])

        record_audit_log(
            actor=admin_user,
            action="help_question_dismissed",
            entity_type="help_question",
            entity_id=inquiry.id,
            request=request,
        )

        if inquiry.submitted_by_id:
            target_url = "/recruiter/help" if inquiry.audience == HelpAudience.RECRUITER else "/candidate/help"
            q_preview = inquiry.question_text if len(inquiry.question_text) <= 100 else f"{inquiry.question_text[:97]}..."
            notification_service.notify(
                user=inquiry.submitted_by,
                notification_type=NotificationType.SYSTEM,
                title="Help Question Closed",
                message=f"Your help inquiry was reviewed and closed: {q_preview}",
                redirect_url=target_url,
                source_type="help_question",
                source_id=inquiry.id,
            )

    return inquiry
