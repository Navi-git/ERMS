import csv
from django.db.models import Count, Prefetch, Q, Sum
from django.http import HttpResponse
from django.utils.dateparse import parse_date
from rest_framework import status
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.accounts.audit import record_audit_log
from apps.accounts.models import AuditLog, User
from apps.accounts.permissions import IsSuperAdmin
from apps.companies.models import Company
from apps.jobs.models import EntityNote, Job, Report
from apps.jobs.serializers import EntityNoteSerializer
from apps.messaging.models import Message
from apps.moderation.models import (
    HelpFaq,
    HelpQuestion,
    HelpQuestionStatus,
    ReportActivity,
    ReportActivityType,
)
from apps.moderation.serializers import (
    AdminReportDetailSerializer,
    AdminReportListSerializer,
    AuditLogDetailSerializer,
    AuditLogListSerializer,
    HelpFaqSerializer,
    HelpQuestionSerializer,
    ReportActivitySerializer,
)
from apps.moderation.services.help_service import (
    convert_question_to_faq,
    dismiss_help_question,
    list_public_faqs,
    submit_help_question,
    vote_faq,
)
from apps.moderation.services.report_service import (
    add_report_activity,
    assign_report,
    create_report,
    get_reports_metrics,
    resolve_report,
)
from apps.moderation.services.settings_service import (
    get_general_settings,
    get_public_settings,
    update_general_settings,
)
from shared.exceptions.api import ApiError


class StandardAdminPagination(PageNumberPagination):
    page_size = 15
    page_size_query_param = "page_size"
    max_page_size = 100


def _build_target_snapshots_map(reports):
    """Batch-resolve target titles/subtitles for report list without N+1 queries."""
    job_ids = [r.target_id for r in reports if r.target_type == "job"]
    company_ids = [r.target_id for r in reports if r.target_type == "company"]
    user_ids = [r.target_id for r in reports if r.target_type == "user"]
    msg_ids = [r.target_id for r in reports if r.target_type == "message"]

    snapshots = {}
    if job_ids:
        for job in Job.objects.select_related("company").filter(id__in=job_ids):
            snapshots[("job", job.id)] = {
                "title": job.job_title,
                "subtitle": job.company.name if job.company else "Job Posting",
            }
    if company_ids:
        for comp in Company.objects.select_related("industry").filter(id__in=company_ids):
            snapshots[("company", comp.id)] = {
                "title": comp.name,
                "subtitle": comp.industry.value if comp.industry else "Company Profile",
            }
    if user_ids:
        for usr in User.objects.filter(id__in=user_ids):
            name = (usr.full_name or "").strip() or usr.email
            snapshots[("user", usr.id)] = {
                "title": name,
                "subtitle": f"{usr.role} • {usr.email}",
            }
    if msg_ids:
        for msg in Message.objects.select_related("sender").filter(id__in=msg_ids):
            sender_name = (
                (msg.sender.full_name or "").strip() or msg.sender.email
                if msg.sender
                else "Unknown"
            )
            snapshots[("message", msg.id)] = {
                "title": f"Message #{msg.id} (Conv #{msg.conversation_id})",
                "subtitle": f"From {sender_name}",
            }
    return snapshots


# ==============================================================================
# 1. REPORTS & MODERATION
# ==============================================================================


class PublicReportCreateView(APIView):
    """POST /api/v1/reports/ — Authenticated users report jobs, companies, users, or messages."""

    permission_classes = [IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request):
        target_type = (request.data.get("target_type") or "").strip().lower()
        target_id_raw = request.data.get("target_id")
        try:
            target_id = int(target_id_raw)
        except (TypeError, ValueError):
            raise ApiError("invalid_target_id", "A valid integer target_id is required.", 400)

        report = create_report(
            reporter=request.user,
            target_type=target_type,
            target_id=target_id,
            reason=request.data.get("reason", ""),
            title=request.data.get("title"),
            description=request.data.get("description", ""),
            evidence_file=request.FILES.get("evidence"),
            request=request,
        )
        return Response(
            {
                "id": report.id,
                "target_type": report.target_type,
                "target_id": report.target_id,
                "status": report.status,
                "message": "Report submitted successfully. Our Trust & Safety team will review it.",
            },
            status=status.HTTP_201_CREATED,
        )


class AdminReportListView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        qs = Report.objects.select_related("reporter", "resolved_by").prefetch_related(
            Prefetch(
                "activities",
                queryset=ReportActivity.objects.filter(
                    activity_type=ReportActivityType.ASSIGNED
                ).order_by("-created_at"),
                to_attr="prefetched_assign_activities",
            )
        )

        status_param = request.query_params.get("status", "").strip()
        target_type = request.query_params.get("target_type", "").strip()
        search = request.query_params.get("search", "").strip()

        if status_param and status_param != "all":
            qs = qs.filter(status=status_param)
        if target_type and target_type != "all":
            qs = qs.filter(target_type=target_type)
        if search:
            q_filter = Q(reason__icontains=search) | Q(title__icontains=search) | Q(description__icontains=search)
            if search.isdigit():
                q_filter |= Q(id=int(search))
            qs = qs.filter(q_filter)

        paginator = StandardAdminPagination()
        page = paginator.paginate_queryset(qs.order_by("-created_at"), request)
        snapshots = _build_target_snapshots_map(page)
        serializer = AdminReportListSerializer(
            page,
            many=True,
            context={"target_snapshots": snapshots},
        )
        response = paginator.get_paginated_response(serializer.data)
        response.data["metrics"] = get_reports_metrics()
        return response


class AdminReportDetailView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request, pk):
        report = (
            Report.objects.select_related("reporter", "resolved_by")
            .prefetch_related("activities__actor")
            .filter(id=pk)
            .first()
        )
        if not report:
            raise ApiError("report_not_found", "Report not found.", 404)
        serializer = AdminReportDetailSerializer(report)
        return Response(serializer.data, status=status.HTTP_200_OK)


class AdminReportAssignView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request, pk):
        assignee_id = request.data.get("assignee_id")
        if assignee_id is not None:
            try:
                assignee_id = int(assignee_id)
            except (TypeError, ValueError):
                raise ApiError("invalid_assignee", "assignee_id must be an integer.", 400)
        report, activity = assign_report(
            admin_user=request.user,
            report_id=pk,
            assignee_id=assignee_id,
            request=request,
        )
        return Response(
            {
                "report_id": report.id,
                "status": report.status,
                "activity": ReportActivitySerializer(activity).data,
            },
            status=status.HTTP_200_OK,
        )


class AdminReportActivityCreateView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def post(self, request, pk):
        activity_type = request.data.get("activity_type", ReportActivityType.NOTE)
        activity = add_report_activity(
            admin_user=request.user,
            report_id=pk,
            activity_type=activity_type,
            content=request.data.get("content", ""),
            evidence_file=request.FILES.get("file") or request.FILES.get("evidence"),
            request=request,
        )
        return Response(ReportActivitySerializer(activity).data, status=status.HTTP_201_CREATED)


class AdminReportResolveView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request, pk):
        action = (request.data.get("action") or "").strip()
        note = request.data.get("note", "")
        report = resolve_report(
            admin_user=request.user,
            report_id=pk,
            action=action,
            note=note,
            request=request,
        )
        detail = AdminReportDetailSerializer(
            Report.objects.select_related("reporter", "resolved_by")
            .prefetch_related("activities__actor")
            .get(id=report.id)
        )
        return Response(detail.data, status=status.HTTP_200_OK)


# ==============================================================================
# 2. ENTITY NOTES
# ==============================================================================

ALLOWED_ENTITY_NOTE_TYPES = {"job", "company", "user", "report", "application", "interview"}


class AdminEntityNotesView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        entity_type = (request.query_params.get("entity_type") or "").strip().lower()
        entity_id = request.query_params.get("entity_id")
        if entity_type not in ALLOWED_ENTITY_NOTE_TYPES or not str(entity_id or "").isdigit():
            raise ApiError("invalid_entity", "Valid entity_type and integer entity_id are required.", 400)

        notes = EntityNote.objects.filter(
            entity_type=entity_type,
            entity_id=int(entity_id),
        ).select_related("added_by").order_by("-created_at")
        return Response(EntityNoteSerializer(notes, many=True).data, status=status.HTTP_200_OK)

    def post(self, request):
        entity_type = (request.data.get("entity_type") or "").strip().lower()
        entity_id = request.data.get("entity_id")
        note_text = (request.data.get("note_text") or "").strip()

        if entity_type not in ALLOWED_ENTITY_NOTE_TYPES or not str(entity_id or "").isdigit():
            raise ApiError("invalid_entity", "Valid entity_type and integer entity_id are required.", 400)
        if not note_text:
            raise ApiError("note_required", "note_text cannot be empty.", 400)

        note = EntityNote.objects.create(
            entity_type=entity_type,
            entity_id=int(entity_id),
            note_text=note_text,
            added_by=request.user,
            is_internal=True,
        )
        record_audit_log(
            actor=request.user,
            action="entity_note_added",
            entity_type=entity_type,
            entity_id=int(entity_id),
            details={"note_id": note.id},
            request=request,
        )
        return Response(EntityNoteSerializer(note).data, status=status.HTTP_201_CREATED)


# ==============================================================================
# 3. AUDIT LOGS (APPEND-ONLY / READ-ONLY)
# ==============================================================================


def _filter_audit_logs_queryset(request):
    qs = AuditLog.objects.select_related("actor").all()
    actor = request.query_params.get("actor", "").strip()
    action = request.query_params.get("action", "").strip()
    entity_type = request.query_params.get("entity_type", "").strip()
    date_from = request.query_params.get("from", "").strip()
    date_to = request.query_params.get("to", "").strip()
    search = request.query_params.get("search", "").strip()

    if actor:
        if actor.isdigit():
            qs = qs.filter(actor_id=int(actor))
        else:
            qs = qs.filter(
                Q(actor__email__icontains=actor) | Q(actor__full_name__icontains=actor)
            )
    if action and action != "all":
        qs = qs.filter(action__icontains=action)
    if entity_type and entity_type != "all":
        qs = qs.filter(entity_type__iexact=entity_type)
    if date_from:
        parsed = parse_date(date_from)
        if parsed:
            qs = qs.filter(created_at__date__gte=parsed)
    if date_to:
        parsed = parse_date(date_to)
        if parsed:
            qs = qs.filter(created_at__date__lte=parsed)
    if search:
        qs = qs.filter(
            Q(action__icontains=search)
            | Q(entity_type__icontains=search)
            | Q(actor__email__icontains=search)
            | Q(actor__full_name__icontains=search)
        )
    return qs.order_by("-created_at")


class AdminAuditLogListView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        qs = _filter_audit_logs_queryset(request)
        paginator = StandardAdminPagination()
        page = paginator.paginate_queryset(qs, request)
        serializer = AuditLogListSerializer(page, many=True)
        return paginator.get_paginated_response(serializer.data)


class AdminAuditLogDetailView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request, pk):
        log = AuditLog.objects.select_related("actor").filter(id=pk).first()
        if not log:
            raise ApiError("audit_log_not_found", "Audit log entry not found.", 404)
        return Response(AuditLogDetailSerializer(log).data, status=status.HTTP_200_OK)


class AdminAuditLogExportView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        qs = _filter_audit_logs_queryset(request)[:2000]
        response = HttpResponse(content_type="text/csv")
        response["Content-Disposition"] = 'attachment; filename="audit_logs.csv"'

        writer = csv.writer(response)
        writer.writerow(["ID", "Timestamp", "Actor", "Actor Type", "Action", "Entity Type", "Entity ID", "IP Address"])
        for entry in qs:
            actor_label = entry.actor.email if entry.actor else "System"
            writer.writerow([
                entry.id,
                entry.created_at.isoformat() if entry.created_at else "",
                actor_label,
                entry.actor_type,
                entry.action,
                entry.entity_type or "",
                entry.entity_id or "",
                entry.ip_address or "",
            ])
        return response


# ==============================================================================
# 4. SYSTEM SETTINGS
# ==============================================================================


class PublicSettingsView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        return Response(get_public_settings(), status=status.HTTP_200_OK)


class AdminGeneralSettingsView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        return Response(get_general_settings(), status=status.HTTP_200_OK)

    def patch(self, request):
        updated = update_general_settings(
            admin_user=request.user,
            data=request.data,
            logo_file=request.FILES.get("logo"),
            request=request,
        )
        return Response(updated, status=status.HTTP_200_OK)


# ==============================================================================
# 5. HELP CENTER (PUBLIC / AUTHENTICATED / ADMIN)
# ==============================================================================


class PublicHelpFaqListView(APIView):
    permission_classes = [AllowAny]

    def get(self, request):
        audience = request.query_params.get("audience")
        category = request.query_params.get("category")
        search = request.query_params.get("search")
        faqs = list_public_faqs(audience=audience, category=category, search=search)
        return Response(
            {
                "results": HelpFaqSerializer(faqs, many=True).data,
                "categories": list(
                    list_public_faqs(audience=audience)
                    .values("category")
                    .annotate(count=Count("id"))
                    .order_by("category")
                ),
            },
            status=status.HTTP_200_OK,
        )


class PublicHelpFaqVoteView(APIView):
    permission_classes = [AllowAny]

    def post(self, request, pk):
        vote = (request.data.get("vote") or "").strip().lower()
        faq = vote_faq(faq_id=pk, vote=vote)
        return Response(HelpFaqSerializer(faq).data, status=status.HTTP_200_OK)


class AuthenticatedHelpQuestionCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        audience = (request.data.get("audience") or "").strip().lower()
        if not audience:
            audience = "recruiter" if request.user.role == "recruiter" else "candidate"
        question_text = request.data.get("question_text", "")
        inquiry = submit_help_question(
            user=request.user,
            audience=audience,
            question_text=question_text,
        )
        return Response(HelpQuestionSerializer(inquiry).data, status=status.HTTP_201_CREATED)


class AuthenticatedMyHelpQuestionsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        qs = HelpQuestion.objects.filter(submitted_by=request.user).select_related("linked_faq")
        return Response(HelpQuestionSerializer(qs, many=True).data, status=status.HTTP_200_OK)


class AdminHelpFaqListCreateView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        qs = HelpFaq.objects.all()
        audience = request.query_params.get("audience")
        category = request.query_params.get("category")
        search = request.query_params.get("search")
        if audience and audience != "all":
            qs = qs.filter(audience=audience)
        if category and category != "all":
            qs = qs.filter(category__iexact=category)
        if search:
            qs = qs.filter(Q(question__icontains=search) | Q(answer__icontains=search))

        total_published = HelpFaq.objects.filter(is_published=True).count()
        pending_inquiries = HelpQuestion.objects.filter(status=HelpQuestionStatus.OPEN).count()
        converted_count = HelpQuestion.objects.filter(status=HelpQuestionStatus.ANSWERED).count()

        sums = HelpFaq.objects.aggregate(
            yes_sum=Sum("helpful_yes_count"),
            no_sum=Sum("helpful_no_count"),
        )
        yes_total = sums["yes_sum"] or 0
        no_total = sums["no_sum"] or 0
        helpful_rate = round((yes_total / (yes_total + no_total)) * 100, 1) if (yes_total + no_total) else 100.0

        return Response(
            {
                "results": HelpFaqSerializer(qs.order_by("sort_order", "-created_at"), many=True).data,
                "metrics": {
                    "published_faqs": total_published,
                    "pending_inquiries": pending_inquiries,
                    "converted_total": converted_count,
                    "helpful_rate": helpful_rate,
                },
            },
            status=status.HTTP_200_OK,
        )

    def post(self, request):
        serializer = HelpFaqSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        faq = serializer.save()
        record_audit_log(
            actor=request.user,
            action="help_faq_created",
            entity_type="help_faq",
            entity_id=faq.id,
            new_values={"question": faq.question, "audience": faq.audience},
            request=request,
        )
        return Response(HelpFaqSerializer(faq).data, status=status.HTTP_201_CREATED)


class AdminHelpFaqDetailView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def patch(self, request, pk):
        faq = HelpFaq.objects.filter(id=pk).first()
        if not faq:
            raise ApiError("faq_not_found", "FAQ not found.", 404)
        serializer = HelpFaqSerializer(faq, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        faq = serializer.save()
        record_audit_log(
            actor=request.user,
            action="help_faq_updated",
            entity_type="help_faq",
            entity_id=faq.id,
            new_values={"is_published": faq.is_published, "question": faq.question},
            request=request,
        )
        return Response(HelpFaqSerializer(faq).data, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        faq = HelpFaq.objects.filter(id=pk).first()
        if not faq:
            raise ApiError("faq_not_found", "FAQ not found.", 404)
        faq_id = faq.id
        faq.delete()
        record_audit_log(
            actor=request.user,
            action="help_faq_deleted",
            entity_type="help_faq",
            entity_id=faq_id,
            request=request,
        )
        return Response(status=status.HTTP_204_NO_CONTENT)


class AdminHelpQuestionListView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        qs = HelpQuestion.objects.select_related("submitted_by", "linked_faq").all()
        status_param = request.query_params.get("status")
        audience = request.query_params.get("audience")
        search = request.query_params.get("search")
        if status_param and status_param != "all":
            qs = qs.filter(status=status_param)
        if audience and audience != "all":
            qs = qs.filter(audience=audience)
        if search:
            qs = qs.filter(question_text__icontains=search)
        return Response(HelpQuestionSerializer(qs.order_by("-created_at"), many=True).data, status=status.HTTP_200_OK)


class AdminHelpQuestionConvertView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request, pk):
        serializer = HelpFaqSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        inquiry, faq = convert_question_to_faq(
            admin_user=request.user,
            question_id=pk,
            faq_data=serializer.validated_data,
            request=request,
        )
        return Response(
            {
                "question": HelpQuestionSerializer(inquiry).data,
                "faq": HelpFaqSerializer(faq).data,
            },
            status=status.HTTP_201_CREATED,
        )


class AdminHelpQuestionDismissView(APIView):
    permission_classes = [IsAuthenticated, IsSuperAdmin]

    def post(self, request, pk):
        inquiry = dismiss_help_question(admin_user=request.user, question_id=pk, request=request)
        return Response(HelpQuestionSerializer(inquiry).data, status=status.HTTP_200_OK)
