import pytest
from django.core.files.uploadedfile import SimpleUploadedFile
from django.db import ProgrammingError, connection
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.audit import record_audit_log
from apps.accounts.models import AuditLog, User
from apps.companies.models import Company
from apps.jobs.models import Job, JobStatus, Report, ReportStatus
from apps.messaging.models import Conversation, Message
from apps.moderation.models import HelpFaq, HelpQuestion, HelpQuestionStatus, ReportActivity
from apps.notifications.models import Notification
from shared.constants.roles import Role


@pytest.fixture
def admin_user(db):
    return User.objects.create_user(
        email="superadmin@erms.test",
        password="Password123!",
        full_name="Super Admin",
        role=Role.SUPER_ADMIN.value,
        is_email_verified=True,
    )


@pytest.fixture
def candidate_user(db):
    return User.objects.create_user(
        email="candidate@erms.test",
        password="Password123!",
        full_name="Alex Walker",
        role=Role.CANDIDATE.value,
        is_email_verified=True,
    )


@pytest.fixture
def recruiter_user(db):
    return User.objects.create_user(
        email="recruiter@erms.test",
        password="Password123!",
        full_name="Sarah Jenkins",
        role=Role.RECRUITER.value,
        is_email_verified=True,
    )


@pytest.fixture
def sample_company(db, recruiter_user):
    return Company.objects.create(
        name="Quantum Dynamics",
        admin_user=recruiter_user,
    )


@pytest.fixture
def sample_job(db, sample_company, recruiter_user):
    return Job.objects.create(
        company=sample_company,
        created_by=recruiter_user,
        job_title="Senior Product Designer",
        job_description="Design systems and UX.",
        job_status=JobStatus.PUBLISHED,
    )


@pytest.mark.django_db
def test_report_create_duplicate_and_evidence(candidate_user, sample_job):
    client = APIClient()
    client.force_authenticate(user=candidate_user)

    evidence = SimpleUploadedFile("proof.png", b"\x89PNG\r\n\x1a\nfake", content_type="image/png")
    res = client.post(
        "/api/v1/reports/",
        {
            "target_type": "job",
            "target_id": sample_job.id,
            "reason": "Misleading salary",
            "description": "Salary contradicts JD.",
            "evidence": evidence,
        },
        format="multipart",
    )
    assert res.status_code == 201
    report_id = res.data["id"]
    assert ReportActivity.objects.filter(report_id=report_id, activity_type="evidence").count() == 1

    # Duplicate open report by same reporter on same target is blocked
    dup = client.post(
        "/api/v1/reports/",
        {
            "target_type": "job",
            "target_id": sample_job.id,
            "reason": "Spam",
        },
        format="json",
    )
    assert dup.status_code == 409


@pytest.mark.django_db
def test_admin_report_lifecycle_assign_note_and_resolve(admin_user, candidate_user, recruiter_user, sample_job):
    non_admin_client = APIClient()
    non_admin_client.force_authenticate(user=candidate_user)
    assert non_admin_client.get("/api/v1/admin/reports/").status_code == 403

    report = Report.objects.create(
        reporter=candidate_user,
        target_type="job",
        target_id=sample_job.id,
        reason="Fake job",
        status=ReportStatus.PENDING,
    )

    admin_client = APIClient()
    admin_client.force_authenticate(user=admin_user)

    # List
    list_res = admin_client.get("/api/v1/admin/reports/?status=pending")
    assert list_res.status_code == 200
    assert list_res.data["count"] == 1
    assert list_res.data["metrics"]["pending"] == 1

    # Assign
    assign_res = admin_client.post(f"/api/v1/admin/reports/{report.id}/assign/", {}, format="json")
    assert assign_res.status_code == 200
    assert assign_res.data["status"] == ReportStatus.IN_REVIEW

    # Add note activity
    act_res = admin_client.post(
        f"/api/v1/admin/reports/{report.id}/activities/",
        {"activity_type": "note", "content": "Verified mismatch in JD."},
        format="json",
    )
    assert act_res.status_code == 201

    # Detail includes assignee + target_snapshot
    detail_res = admin_client.get(f"/api/v1/admin/reports/{report.id}/")
    assert detail_res.status_code == 200
    assert detail_res.data["assignee"]["id"] == admin_user.id
    assert detail_res.data["target_snapshot"]["title"] == "Senior Product Designer"

    # Resolve with hold_job
    resolve_res = admin_client.post(
        f"/api/v1/admin/reports/{report.id}/resolve/",
        {"action": "hold_job", "note": "Placed on hold pending edit."},
        format="json",
    )
    assert resolve_res.status_code == 200
    assert resolve_res.data["status"] == ReportStatus.RESOLVED
    sample_job.refresh_from_db()
    assert sample_job.job_status == JobStatus.ON_HOLD


@pytest.mark.django_db
def test_report_resolve_warn_suspend_and_delete_message(
    admin_user, candidate_user, recruiter_user, sample_company
):
    admin_client = APIClient()
    admin_client.force_authenticate(user=admin_user)

    # Warn action sends notification
    r_warn = Report.objects.create(
        reporter=candidate_user,
        target_type="company",
        target_id=sample_company.id,
        reason="Spam",
        status=ReportStatus.PENDING,
    )
    res_warn = admin_client.post(
        f"/api/v1/admin/reports/{r_warn.id}/resolve/",
        {"action": "warn", "note": "Please update your company profile."},
        format="json",
    )
    assert res_warn.status_code == 200
    assert Notification.objects.filter(user=recruiter_user, title="Trust & Safety Warning").exists()

    # Delete message action
    conv = Conversation.objects.create(created_by=candidate_user)
    msg = Message.objects.create(conversation=conv, sender=recruiter_user, content="Offensive text")
    r_msg = Report.objects.create(
        reporter=candidate_user,
        target_type="message",
        target_id=msg.id,
        reason="Harassment",
        status=ReportStatus.PENDING,
    )
    res_msg = admin_client.post(
        f"/api/v1/admin/reports/{r_msg.id}/resolve/",
        {"action": "delete_message", "note": "Removed abusive message."},
        format="json",
    )
    assert res_msg.status_code == 200
    msg.refresh_from_db()
    assert msg.content == "[Removed by Trust & Safety Moderation]"

    # Suspend user action
    r_user = Report.objects.create(
        reporter=candidate_user,
        target_type="user",
        target_id=recruiter_user.id,
        reason="Scam",
        status=ReportStatus.PENDING,
    )
    res_user = admin_client.post(
        f"/api/v1/admin/reports/{r_user.id}/resolve/",
        {"action": "suspend_user", "note": "Confirmed scammer."},
        format="json",
    )
    assert res_user.status_code == 200
    recruiter_user.refresh_from_db()
    assert recruiter_user.suspended_at is not None


@pytest.mark.django_db
def test_entity_notes_generic_api(admin_user, sample_company):
    client = APIClient()
    client.force_authenticate(user=admin_user)

    post_res = client.post(
        "/api/v1/admin/entity-notes/",
        {"entity_type": "company", "entity_id": sample_company.id, "note_text": "Reviewed documents."},
        format="json",
    )
    assert post_res.status_code == 201

    get_res = client.get(f"/api/v1/admin/entity-notes/?entity_type=company&entity_id={sample_company.id}")
    assert get_res.status_code == 200
    assert len(get_res.data) == 1
    assert get_res.data[0]["note_text"] == "Reviewed documents."


@pytest.mark.django_db
def test_audit_log_read_export_and_append_only(admin_user):
    log = record_audit_log(
        actor=admin_user,
        action="test_action",
        entity_type="user",
        entity_id=admin_user.id,
        old_values={"a": 1},
        new_values={"a": 2},
    )

    client = APIClient()
    client.force_authenticate(user=admin_user)

    list_res = client.get("/api/v1/admin/audit-logs/?action=test_action")
    assert list_res.status_code == 200
    assert list_res.data["count"] >= 1

    detail_res = client.get(f"/api/v1/admin/audit-logs/{log.id}/")
    assert detail_res.status_code == 200
    assert detail_res.data["old_values"] == {"a": 1}
    assert detail_res.data["new_values"] == {"a": 2}

    csv_res = client.get("/api/v1/admin/audit-logs/export/")
    assert csv_res.status_code == 200
    assert "text/csv" in csv_res["Content-Type"]

    # Mutating HTTP methods are rejected
    assert client.post("/api/v1/admin/audit-logs/", {}, format="json").status_code == 405
    assert client.delete(f"/api/v1/admin/audit-logs/{log.id}/").status_code == 405

    # PostgreSQL trigger enforces append-only at DB level
    if connection.vendor == "postgresql":
        with pytest.raises(ProgrammingError):
            AuditLog.objects.filter(id=log.id).update(action="tampered")


@pytest.mark.django_db
def test_system_settings_and_no_svg(admin_user):
    pub_client = APIClient()
    pub_res = pub_client.get("/api/v1/settings/public/")
    assert pub_res.status_code == 200
    assert pub_res.data["platform_name"] == "TalentBridge"

    admin_client = APIClient()
    admin_client.force_authenticate(user=admin_user)

    # SVG logo rejected
    svg_file = SimpleUploadedFile("logo.svg", b"<svg></svg>", content_type="image/svg+xml")
    bad_res = admin_client.patch(
        "/api/v1/admin/settings/general/",
        {"platform_name": "NewName", "logo": svg_file},
        format="multipart",
    )
    assert bad_res.status_code == 400

    # Valid PNG + general fields accepted
    png_file = SimpleUploadedFile("logo.png", b"\x89PNG\r\n\x1a\nfake", content_type="image/png")
    ok_res = admin_client.patch(
        "/api/v1/admin/settings/general/",
        {
            "platform_name": "TalentBridge Pro",
            "contact_email": "support@talentbridge.io",
            "default_timezone": "America/New_York",
            "logo": png_file,
        },
        format="multipart",
    )
    assert ok_res.status_code == 200
    assert ok_res.data["platform_name"] == "TalentBridge Pro"
    assert ok_res.data["brand_logo_url"] != ""


@pytest.mark.django_db
def test_help_center_faqs_voting_and_question_conversion(admin_user, candidate_user):
    cand_client = APIClient()
    cand_client.force_authenticate(user=candidate_user)

    # Candidate submits a one-way question
    q_res = cand_client.post(
        "/api/v1/help/questions/",
        {"audience": "candidate", "question_text": "How do I withdraw an application?"},
        format="json",
    )
    assert q_res.status_code == 201
    q_id = q_res.data["id"]

    # Super admin receives a notification for the new help question
    from apps.notifications.models import Notification
    admin_notif = Notification.objects.filter(
        user=admin_user, source_type="help_question", source_id=q_id
    ).first()
    assert admin_notif is not None
    assert admin_notif.redirect_url == "/admin/help"

    # Candidate views own questions
    mine_res = cand_client.get("/api/v1/help/questions/mine/")
    assert mine_res.status_code == 200
    assert len(mine_res.data) == 1

    # Admin converts question to FAQ
    admin_client = APIClient()
    admin_client.force_authenticate(user=admin_user)
    conv_res = admin_client.post(
        f"/api/v1/admin/help/questions/{q_id}/convert/",
        {
            "audience": "candidate",
            "category": "Applications & Tracking",
            "question": "How do I withdraw an application?",
            "answer": "Open My Applications and click Withdraw.",
            "sort_order": 1,
            "is_published": True,
        },
        format="json",
    )
    assert conv_res.status_code == 201
    faq_id = conv_res.data["faq"]["id"]
    assert conv_res.data["question"]["status"] == HelpQuestionStatus.ANSWERED

    # Submitter receives a notification once their question is answered
    user_notif = Notification.objects.filter(
        user=candidate_user, source_type="help_question", source_id=q_id
    ).first()
    assert user_notif is not None
    assert user_notif.redirect_url == "/candidate/help"

    # Public lists FAQs & votes
    pub_client = APIClient()
    faq_list = pub_client.get("/api/v1/help/faqs/?audience=candidate")
    assert faq_list.status_code == 200
    assert len(faq_list.data["results"]) == 1

    vote_res = pub_client.post(f"/api/v1/help/faqs/{faq_id}/vote/", {"vote": "yes"}, format="json")
    assert vote_res.status_code == 200
    assert vote_res.data["helpful_yes_count"] == 1
