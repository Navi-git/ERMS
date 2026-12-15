from django.conf import settings
from django.db import models


class ReportActivityType(models.TextChoices):
    ASSIGNED = "assigned", "Assigned"
    NOTE = "note", "Moderator Note"
    EVIDENCE = "evidence", "Evidence Attached"
    STATUS_CHANGE = "status_change", "Status Change"
    RESOLVED = "resolved", "Resolved"


class ReportActivity(models.Model):
    """Activity timeline entries (assignments, notes, evidence, actions) for a Report."""

    report = models.ForeignKey(
        "jobs.Report",
        on_delete=models.CASCADE,
        related_name="activities",
        db_column="report_id",
    )
    actor = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="report_activities",
        db_column="actor_id",
    )
    activity_type = models.CharField(
        max_length=30,
        choices=ReportActivityType.choices,
    )
    content = models.TextField(null=True, blank=True)
    file_url = models.TextField(null=True, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "report_activities"
        ordering = ["created_at"]
        indexes = [
            models.Index(fields=["report", "created_at"], name="report_act_report_created_idx"),
        ]

    def __str__(self):
        return f"Report #{self.report_id} [{self.activity_type}]"


class SystemSetting(models.Model):
    """Non-secret platform configuration key-value store."""

    key = models.CharField(max_length=100, unique=True)
    value = models.JSONField(default=dict, blank=True)
    category = models.CharField(max_length=50, default="general")
    is_public = models.BooleanField(default=False)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="updated_system_settings",
        db_column="updated_by",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "system_settings"
        ordering = ["category", "key"]

    def __str__(self):
        return f"{self.category}.{self.key}"


class HelpAudience(models.TextChoices):
    CANDIDATE = "candidate", "Candidate"
    RECRUITER = "recruiter", "Recruiter"
    BOTH = "both", "Both"


class HelpFaq(models.Model):
    """Admin-curated Help Center FAQ entries for candidates and/or recruiters."""

    audience = models.CharField(
        max_length=20,
        choices=HelpAudience.choices,
        default=HelpAudience.BOTH,
    )
    category = models.CharField(max_length=80)
    question = models.TextField()
    answer = models.TextField()
    sort_order = models.IntegerField(default=0)
    is_published = models.BooleanField(default=True)
    helpful_yes_count = models.PositiveIntegerField(default=0)
    helpful_no_count = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "help_faqs"
        ordering = ["sort_order", "-created_at"]
        indexes = [
            models.Index(fields=["audience", "is_published"], name="help_faqs_aud_pub_idx"),
        ]

    def __str__(self):
        return f"[{self.audience}] {self.question[:60]}"


class HelpQuestionStatus(models.TextChoices):
    OPEN = "open", "Open"
    ANSWERED = "answered", "Answered"
    CLOSED = "closed", "Closed"


class HelpQuestion(models.Model):
    """One-way Help Center inquiries submitted by candidates or recruiters."""

    submitted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="help_questions",
        db_column="submitted_by",
    )
    audience = models.CharField(
        max_length=20,
        choices=[
            (HelpAudience.CANDIDATE, "Candidate"),
            (HelpAudience.RECRUITER, "Recruiter"),
        ],
    )
    question_text = models.TextField()
    status = models.CharField(
        max_length=20,
        choices=HelpQuestionStatus.choices,
        default=HelpQuestionStatus.OPEN,
    )
    linked_faq = models.ForeignKey(
        HelpFaq,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="source_questions",
        db_column="linked_faq_id",
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "help_questions"
        ordering = ["-created_at"]

    def __str__(self):
        return f"Question #{self.id} ({self.status})"
