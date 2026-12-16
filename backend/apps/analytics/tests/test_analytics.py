from datetime import timedelta
from decimal import Decimal

import pytest
from django.core.cache import cache
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.applications.models import Application, ApplicationStageProgress, ApplicationStatus
from apps.billing.models import (
    CompanySubscription,
    Payment,
    PaymentStatus,
    SubscriptionBillingPeriod,
    SubscriptionPlan,
    SubscriptionStatus,
    TransactionType,
)
from apps.candidates.models import CandidateProfile, CandidateSkill, Resume
from apps.companies.models import Company, CompanyVerificationStatus
from apps.interviews.models import Interview, InterviewStatus, InterviewType
from apps.jobs.models import EmploymentType, Job, JobSkill, JobStage, JobStatus, StageType, ViewEvent
from apps.master_data.models import MasterDataItem
from apps.notifications.models import Notification, NotificationType
from apps.offers.models import Offer, OfferStatus
from shared.constants.roles import Role


@pytest.fixture(autouse=True)
def clear_analytics_cache():
    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def seed_analytics_data(db):
    now = timezone.now()

    admin = User.objects.create_user(
        email="admin_ana@test.com",
        password="Password123!",
        full_name="Super Admin",
        role=Role.SUPER_ADMIN,
        is_email_verified=True,
    )
    recruiter = User.objects.create_user(
        email="rec_ana@test.com",
        password="Password123!",
        full_name="Lead Recruiter",
        role=Role.RECRUITER,
        is_email_verified=True,
        last_login_at=now,
    )
    cand_user = User.objects.create_user(
        email="cand_ana@test.com",
        password="Password123!",
        full_name="Alex Candidate",
        role=Role.CANDIDATE,
        is_email_verified=True,
        last_login_at=now,
    )

    company = Company.objects.create(
        name="Nexus Dynamics",
        admin_user=recruiter,
        verification_status=CompanyVerificationStatus.APPROVED,
    )

    skill_py = MasterDataItem.objects.create(
        category="skill",
        value="Python",
        key="python-ana",
    )
    skill_react = MasterDataItem.objects.create(
        category="skill",
        value="React",
        key="react-ana",
    )
    cat_eng = MasterDataItem.objects.create(
        category="job_category",
        value="Software Engineering",
        key="swe-ana",
    )
    dept_eng = MasterDataItem.objects.create(
        category="department",
        value="Engineering",
        key="eng-dept-ana",
    )

    cand_profile = CandidateProfile.objects.create(user=cand_user, headline="Fullstack Engineer")
    CandidateSkill.objects.create(candidate=cand_profile, skill=skill_py)
    resume = Resume.objects.create(
        candidate=cand_profile,
        title="Alex CV",
        file_name="alex_cv.pdf",
        file_url="https://example.com/alex_cv.pdf",
        file_type="application/pdf",
        is_default=True,
    )

    job1 = Job.objects.create(
        company=company,
        created_by=recruiter,
        job_title="Backend Engineer",
        job_category=cat_eng,
        department=dept_eng,
        employment_type=EmploymentType.FULL_TIME,
        location="Remote",
        job_status=JobStatus.PUBLISHED,
        published_at=now - timedelta(days=5),
    )
    JobSkill.objects.create(job=job1, skill=skill_py)

    job2 = Job.objects.create(
        company=company,
        created_by=recruiter,
        job_title="Frontend Engineer",
        job_category=cat_eng,
        department=dept_eng,
        employment_type=EmploymentType.FULL_TIME,
        location="Remote",
        job_status=JobStatus.PUBLISHED,
        published_at=now - timedelta(days=2),
    )
    JobSkill.objects.create(job=job2, skill=skill_py)
    JobSkill.objects.create(job=job2, skill=skill_react)

    stage_screen = JobStage.objects.create(
        job=job1, name="Screening", stage_order=2, stage_type=StageType.SCREENING
    )

    app1 = Application.objects.create(
        job=job1,
        candidate=cand_profile,
        resume=resume,
        application_status=ApplicationStatus.REVIEWING,
        source="referral",
        reviewed_at=None,
    )
    ApplicationStageProgress.objects.create(
        application=app1,
        job_stage=stage_screen,
    )
    # Backdate applied_at for overdue check
    Application.objects.filter(id=app1.id).update(applied_at=now - timedelta(days=4))

    iv1 = Interview.objects.create(
        application=app1,
        job=job1,
        scheduled_by=recruiter,
        job_stage=stage_screen,
        interview_type=InterviewType.TECHNICAL,
        scheduled_at=now - timedelta(hours=3),
        duration_minutes=45,
        interview_status=InterviewStatus.SCHEDULED,
        feedback_submitted=False,
    )

    Offer.objects.create(
        application=app1,
        created_by=recruiter,
        salary=120000,
        status=OfferStatus.ACCEPTED,
        sent_at=now - timedelta(days=1),
        responded_at=now,
    )

    ViewEvent.objects.create(viewer=recruiter, entity_type="profile", entity_id=cand_profile.id)
    ViewEvent.objects.create(viewer=cand_user, entity_type="job", entity_id=job1.id)

    Notification.objects.create(
        user=recruiter,
        notification_type=NotificationType.APPLICATION_RECEIVED,
        title="New application received",
        message="Alex Candidate applied for Backend Engineer",
    )

    plan = SubscriptionPlan.objects.create(
        name="Enterprise",
        monthly_price=Decimal("300.00"),
        annual_price=Decimal("2400.00"),
    )
    sub = CompanySubscription.objects.create(
        company=company,
        plan=plan,
        billing_period=SubscriptionBillingPeriod.ANNUAL,
        status=SubscriptionStatus.ACTIVE,
        current_period_start_at=now,
        current_period_end_at=now + timedelta(days=365),
    )
    Payment.objects.create(
        company=company,
        subscription=sub,
        amount=Decimal("2400.00"),
        currency="USD",
        transaction_type=TransactionType.CHARGE,
        status=PaymentStatus.COMPLETED,
        paid_at=now,
    )

    return {
        "admin": admin,
        "recruiter": recruiter,
        "cand_user": cand_user,
        "company": company,
        "job1": job1,
        "job2": job2,
        "app1": app1,
        "iv1": iv1,
    }


def test_role_access_controls(seed_analytics_data):
    client = APIClient()
    client.force_authenticate(user=seed_analytics_data["cand_user"])
    assert client.get("/api/v1/analytics/company/dashboard/").status_code == 403
    assert client.get("/api/v1/analytics/admin/dashboard/").status_code == 403

    client.force_authenticate(user=seed_analytics_data["recruiter"])
    assert client.get("/api/v1/analytics/candidate/dashboard/").status_code == 403
    assert client.get("/api/v1/analytics/admin/analytics/").status_code == 403


def test_candidate_dashboard(seed_analytics_data):
    client = APIClient()
    client.force_authenticate(user=seed_analytics_data["cand_user"])
    res = client.get("/api/v1/analytics/candidate/dashboard/")
    assert res.status_code == 200
    data = res.data
    assert data["kpis"]["total_applied"] == 1
    assert data["kpis"]["profile_views"] == 1
    assert len(data["weekly_activity"]) == 6
    assert len(data["recommended_jobs"]) == 1
    assert data["recommended_jobs"][0]["id"] == seed_analytics_data["job2"].id
    assert data["recommended_jobs"][0]["match_percentage"] == 50


def test_company_dashboard_timeline_and_analytics(seed_analytics_data):
    client = APIClient()
    client.force_authenticate(user=seed_analytics_data["recruiter"])

    dash = client.get("/api/v1/analytics/company/dashboard/")
    assert dash.status_code == 200
    assert dash.data["kpis"]["active_jobs"] == 2
    assert dash.data["kpis"]["total_applications"] == 1
    assert dash.data["funnel"]["screened"] == 1
    assert len(dash.data["recent_activity"]) == 1

    today_str = timezone.localdate().isoformat()
    tl = client.get(f"/api/v1/analytics/company/timeline/?date={today_str}")
    assert tl.status_code == 200
    assert len(tl.data["todays_interviews"]) == 1
    assert len(tl.data["overdue_work"]["pending_feedback"]) == 1
    assert len(tl.data["overdue_work"]["unmarked_interviews"]) == 1

    ana = client.get("/api/v1/analytics/company/analytics/?range=30d")
    assert ana.status_code == 200
    assert ana.data["kpis"]["offer_acceptance_rate"] == 100.0
    assert ana.data["channel_attribution"][0]["source"] == "referral"
    assert len(ana.data["requisition_performance"]) == 2


def test_admin_dashboard_and_platform_analytics(seed_analytics_data):
    client = APIClient()
    client.force_authenticate(user=seed_analytics_data["admin"])

    dash = client.get("/api/v1/analytics/admin/dashboard/")
    assert dash.status_code == 200
    assert dash.data["kpis"]["total_users"] == 3
    assert dash.data["kpis"]["active_subscriptions"] == 1
    # Annual 2400 / 12 = 200.00 MRR
    assert Decimal(dash.data["kpis"]["platform_mrr"]) == Decimal("200.00")

    ana = client.get("/api/v1/analytics/admin/analytics/?range=30d")
    assert ana.status_code == 200
    assert ana.data["views_summary"]["job_views"] == 1
    assert ana.data["views_summary"]["profile_views"] == 1
    assert len(ana.data["top_categories"]) == 1
    assert len(ana.data["active_companies"]) == 1
