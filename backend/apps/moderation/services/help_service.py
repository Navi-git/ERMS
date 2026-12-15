from django.db import transaction
from django.db.models import F, Q

from apps.accounts.audit import record_audit_log
from apps.moderation.models import HelpAudience, HelpFaq, HelpQuestion, HelpQuestionStatus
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

    return HelpQuestion.objects.create(
        submitted_by=user,
        audience=audience,
        question_text=question_text.strip(),
        status=HelpQuestionStatus.OPEN,
    )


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

    return inquiry, faq


def dismiss_help_question(*, admin_user, question_id: int, request=None):
    inquiry = HelpQuestion.objects.filter(id=question_id).first()
    if not inquiry:
        raise ApiError("question_not_found", "Help question not found.", 404)

    inquiry.status = HelpQuestionStatus.CLOSED
    inquiry.save(update_fields=["status"])

    record_audit_log(
        actor=admin_user,
        action="help_question_dismissed",
        entity_type="help_question",
        entity_id=inquiry.id,
        request=request,
    )
    return inquiry
