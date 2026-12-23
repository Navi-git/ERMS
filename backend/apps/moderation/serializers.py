from rest_framework import serializers

from apps.accounts.models import AuditLog
from apps.jobs.models import Report
from apps.moderation.models import (
    HelpFaq,
    HelpQuestion,
    ReportActivity,
    ReportActivityType,
)
from apps.moderation.services.report_service import get_target_snapshot


def _format_user_brief(user):
    if not user:
        return None
    full_name = (user.full_name or "").strip() or user.email
    return {
        "id": user.id,
        "name": full_name,
        "email": user.email,
        "role": user.role,
    }


class ReportActivitySerializer(serializers.ModelSerializer):
    actor = serializers.SerializerMethodField()

    class Meta:
        model = ReportActivity
        fields = [
            "id",
            "activity_type",
            "actor",
            "content",
            "file_url",
            "metadata",
            "created_at",
        ]

    def get_actor(self, obj):
        return _format_user_brief(obj.actor)


class AdminReportListSerializer(serializers.ModelSerializer):
    reporter = serializers.SerializerMethodField()
    assignee = serializers.SerializerMethodField()
    target_summary = serializers.SerializerMethodField()

    class Meta:
        model = Report
        fields = [
            "id",
            "target_type",
            "target_id",
            "reason",
            "title",
            "description",
            "status",
            "resolution_action",
            "reporter",
            "assignee",
            "target_summary",
            "created_at",
            "resolved_at",
        ]

    def get_reporter(self, obj):
        return _format_user_brief(obj.reporter)

    def get_assignee(self, obj):
        # Use prefetched activities when available to avoid N+1 queries
        activities = getattr(obj, "prefetched_assign_activities", None)
        if activities is None:
            latest = (
                ReportActivity.objects.filter(
                    report=obj,
                    activity_type=ReportActivityType.ASSIGNED,
                )
                .order_by("-created_at")
                .first()
            )
        else:
            latest = activities[0] if activities else None

        if not latest or not latest.metadata:
            return None
        return {
            "id": latest.metadata.get("assignee_id"),
            "name": latest.metadata.get("assignee_name"),
            "email": latest.metadata.get("assignee_email"),
        }

    def get_target_summary(self, obj):
        snapshots = self.context.get("target_snapshots") or {}
        key = (obj.target_type, obj.target_id)
        if key in snapshots:
            return snapshots[key]
        return {
            "title": obj.title or f"{obj.target_type.title()} #{obj.target_id}",
            "subtitle": "",
        }


class AdminReportDetailSerializer(AdminReportListSerializer):
    activities = ReportActivitySerializer(many=True, read_only=True)
    resolved_by = serializers.SerializerMethodField()
    target_snapshot = serializers.SerializerMethodField()

    class Meta(AdminReportListSerializer.Meta):
        fields = AdminReportListSerializer.Meta.fields + [
            "resolution_note",
            "resolved_by",
            "activities",
            "target_snapshot",
            "updated_at",
        ]

    def get_resolved_by(self, obj):
        return _format_user_brief(obj.resolved_by)

    def get_target_snapshot(self, obj):
        return get_target_snapshot(obj)


class AuditLogListSerializer(serializers.ModelSerializer):
    actor_name = serializers.SerializerMethodField()
    actor_email = serializers.SerializerMethodField()

    class Meta:
        model = AuditLog
        fields = [
            "id",
            "actor_id",
            "actor_name",
            "actor_email",
            "actor_type",
            "action",
            "entity_type",
            "entity_id",
            "details",
            "ip_address",
            "created_at",
        ]

    def get_actor_name(self, obj):
        if not obj.actor:
            return "System"
        return (obj.actor.full_name or "").strip() or obj.actor.email

    def get_actor_email(self, obj):
        return obj.actor.email if obj.actor else None


class AuditLogDetailSerializer(AuditLogListSerializer):
    class Meta(AuditLogListSerializer.Meta):
        fields = AuditLogListSerializer.Meta.fields + [
            "old_values",
            "new_values",
            "user_agent",
            "request_id",
        ]


class HelpFaqSerializer(serializers.ModelSerializer):
    class Meta:
        model = HelpFaq
        fields = [
            "id",
            "audience",
            "category",
            "question",
            "answer",
            "sort_order",
            "is_published",
            "helpful_yes_count",
            "helpful_no_count",
            "created_at",
            "updated_at",
        ]
        read_only_fields = ["helpful_yes_count", "helpful_no_count", "created_at", "updated_at"]


class HelpQuestionSerializer(serializers.ModelSerializer):
    submitted_by = serializers.SerializerMethodField()
    linked_faq_question = serializers.CharField(source="linked_faq.question", read_only=True, default=None)

    class Meta:
        model = HelpQuestion
        fields = [
            "id",
            "submitted_by",
            "audience",
            "question_text",
            "status",
            "linked_faq_id",
            "linked_faq_question",
            "created_at",
        ]

    def get_submitted_by(self, obj):
        return _format_user_brief(obj.submitted_by)
