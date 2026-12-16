import pytest
from decimal import Decimal
from django.urls import reverse
from django.utils import timezone
from rest_framework.test import APIClient

from apps.accounts.models import User
from apps.billing.models import (
    CompanySubscription,
    Invoice,
    Payment,
    PaymentStatus,
    SubscriptionPlan,
    SubscriptionStatus,
    TransactionType,
)
from apps.billing.services import check_company_feature, check_company_job_quota, process_subscription_lifecycle
from apps.companies.models import Company, CompanyVerificationStatus
from apps.jobs.models import Job, JobStatus
from apps.jobs.services import create_job_draft
from shared.constants.roles import Role


@pytest.fixture
def api_client():
    return APIClient()


@pytest.fixture
def recruiter_with_company(db):
    user = User.objects.create_user(
        email="recruiter_bill@test.com",
        password="Password123!",
        full_name="Recruiter Billing",
        role=Role.RECRUITER,
    )
    company = Company.objects.create(
        name="Acme Billing Corp",
        email="hr@acmebilling.com",
        admin_user=user,
        verification_status=CompanyVerificationStatus.APPROVED,
    )
    return user, company


@pytest.fixture
def super_admin(db):
    return User.objects.create_user(
        email="admin_bill@test.com",
        password="Password123!",
        full_name="Admin Billing",
        role=Role.SUPER_ADMIN,
    )


@pytest.mark.django_db
def test_public_plans_default_inr_and_currency_switch(api_client):
    res_inr = api_client.get("/api/v1/billing/plans/")
    assert res_inr.status_code == 200
    assert res_inr.data["currency"] == "INR"
    assert res_inr.data["tax_label"] == "GST"
    assert Decimal(res_inr.data["tax_rate"]) == Decimal("18.0")
    assert len(res_inr.data["plans"]) >= 4

    res_usd = api_client.get("/api/v1/billing/plans/?currency=USD")
    assert res_usd.status_code == 200
    assert res_usd.data["currency"] == "USD"
    assert res_usd.data["tax_label"] == "VAT"
    starter = next(p for p in res_usd.data["plans"] if p["name"] == "Starter")
    assert Decimal(starter["display_monthly_price"]) < Decimal(starter["monthly_price"])


@pytest.mark.django_db
def test_recruiter_checkout_confirm_invoice_pdf_and_idempotency(api_client, recruiter_with_company):
    user, company = recruiter_with_company
    api_client.force_authenticate(user=user)

    pro_plan = SubscriptionPlan.objects.get(name="Professional")

    # 1. Initiate checkout in INR (18% GST)
    res = api_client.post(
        "/api/v1/recruiter/billing/subscription/checkout/",
        {"plan_id": pro_plan.id, "billing_period": "monthly", "currency": "INR", "gateway": "mock"},
        format="json",
    )
    assert res.status_code == 201
    payment_id = res.data["payment"]["id"]
    assert res.data["payment"]["status"] == PaymentStatus.PENDING
    assert res.data["payment"]["currency"] == "INR"

    # 2. Confirm mock payment -> activates subscription + creates invoice + PDF
    confirm_res = api_client.post(f"/api/v1/recruiter/billing/payments/{payment_id}/confirm/", {}, format="json")
    assert confirm_res.status_code == 200
    assert confirm_res.data["payment"]["status"] == PaymentStatus.COMPLETED
    assert confirm_res.data["subscription"]["plan"]["id"] == pro_plan.id
    assert confirm_res.data["invoice"]["status"] == "paid"
    invoice_id = confirm_res.data["invoice"]["id"]

    # 3. Idempotent replay does not create duplicate invoice
    replay_res = api_client.post(f"/api/v1/recruiter/billing/payments/{payment_id}/confirm/", {}, format="json")
    assert replay_res.status_code == 200
    assert Invoice.objects.filter(company=company).count() == 1

    # 4. Download Invoice PDF
    pdf_res = api_client.get(f"/api/v1/recruiter/billing/invoices/{invoice_id}/pdf/")
    assert pdf_res.status_code == 200
    assert pdf_res["Content-Type"] == "application/pdf"
    assert pdf_res.content.startswith(b"%PDF")


@pytest.mark.django_db
def test_downgrade_scheduling_cancel_and_resume(api_client, recruiter_with_company):
    user, company = recruiter_with_company
    api_client.force_authenticate(user=user)

    pro = SubscriptionPlan.objects.get(name="Professional")
    starter = SubscriptionPlan.objects.get(name="Starter")

    # Activate Pro first
    chk = api_client.post(
        "/api/v1/recruiter/billing/subscription/checkout/",
        {"plan_id": pro.id, "billing_period": "monthly", "currency": "INR", "gateway": "mock"},
        format="json",
    )
    api_client.post(f"/api/v1/recruiter/billing/payments/{chk.data['payment']['id']}/confirm/", {}, format="json")

    # Downgrade to Starter -> scheduled at period end
    chg = api_client.post(
        "/api/v1/recruiter/billing/subscription/change/",
        {"plan_id": starter.id, "billing_period": "monthly"},
        format="json",
    )
    assert chg.status_code == 200
    assert chg.data["mode"] == "scheduled_downgrade"
    assert chg.data["subscription"]["scheduled_plan"]["id"] == starter.id

    # Cancel at period end & resume
    cancel_res = api_client.post("/api/v1/recruiter/billing/subscription/cancel/", {"immediate": False}, format="json")
    assert cancel_res.status_code == 200
    assert cancel_res.data["subscription"]["cancel_at_period_end"] is True

    resume_res = api_client.post("/api/v1/recruiter/billing/subscription/resume/", {}, format="json")
    assert resume_res.status_code == 200
    assert resume_res.data["subscription"]["cancel_at_period_end"] is False
    assert resume_res.data["subscription"]["scheduled_plan"] is None


@pytest.mark.django_db
def test_quota_and_feature_enforcement(recruiter_with_company):
    user, company = recruiter_with_company

    # Free plan allows 2 active jobs
    for i in range(2):
        Job.objects.create(
            company=company,
            created_by=user,
            job_title=f"Engineer {i}",
            job_status=JobStatus.PUBLISHED,
            is_draft=False,
            published_at=timezone.now(),
        )

    allowed, msg = check_company_job_quota(company, action="create")
    assert not allowed
    assert "Active job limit reached" in msg

    # Creating a 3rd job via service raises job_quota_exceeded
    with pytest.raises(Exception) as exc:
        create_job_draft(user, {"job_title": "Blocked 3rd Job"})
    assert "Active job limit reached" in str(exc.value)

    # Feature flag enforcement
    sub = CompanySubscription.objects.filter(company=company, status=SubscriptionStatus.ACTIVE).first()
    sub.plan.chat_enabled = False
    sub.plan.save()
    chat_ok, _ = check_company_feature(company, "chat_enabled")
    assert not chat_ok


@pytest.mark.django_db
def test_admin_plans_refund_and_revenue_summary(api_client, recruiter_with_company, super_admin):
    recruiter, company = recruiter_with_company
    pro = SubscriptionPlan.objects.get(name="Professional")

    # Recruiter completes a payment
    api_client.force_authenticate(user=recruiter)
    chk = api_client.post(
        "/api/v1/recruiter/billing/subscription/checkout/",
        {"plan_id": pro.id, "billing_period": "monthly", "currency": "INR", "gateway": "mock"},
        format="json",
    )
    payment_id = chk.data["payment"]["id"]
    api_client.post(f"/api/v1/recruiter/billing/payments/{payment_id}/confirm/", {}, format="json")

    # Admin checks revenue summary & issues refund
    api_client.force_authenticate(user=super_admin)
    rev_res = api_client.get("/api/v1/admin/billing/revenue/summary/")
    assert rev_res.status_code == 200
    assert Decimal(rev_res.data["total_revenue"]) > Decimal("0")

    refund_res = api_client.post(
        f"/api/v1/admin/billing/payments/{payment_id}/refund/",
        {"reason": "Customer requested refund"},
        format="json",
    )
    assert refund_res.status_code == 201
    assert refund_res.data["refund"]["transaction_type"] == TransactionType.REFUND
    assert refund_res.data["refund"]["parent_payment"] == payment_id
    assert Payment.objects.get(id=payment_id).status == PaymentStatus.REFUNDED
    # Default refund without cancel_subscription keeps subscription active
    assert Payment.objects.get(id=payment_id).subscription.status == SubscriptionStatus.ACTIVE


@pytest.mark.django_db
def test_admin_refund_can_optionally_cancel_subscription(api_client, recruiter_with_company, super_admin):
    _, company = recruiter_with_company
    api_client.force_authenticate(user=recruiter_with_company[0])
    growth = SubscriptionPlan.objects.filter(is_default_free=False).first()
    assert growth is not None
    chk = api_client.post(
        "/api/v1/recruiter/billing/subscription/checkout/",
        {"plan_id": growth.id, "billing_period": "monthly", "currency": "INR", "gateway": "mock"},
        format="json",
    )
    assert chk.status_code in (200, 201)
    pay_id = chk.data["payment"]["id"]
    api_client.post(f"/api/v1/recruiter/billing/payments/{pay_id}/confirm/", {}, format="json")

    api_client.force_authenticate(user=super_admin)
    refund_res = api_client.post(
        f"/api/v1/admin/billing/payments/{pay_id}/refund/",
        {"reason": "Full cancellation", "cancel_subscription": True},
        format="json",
    )
    assert refund_res.status_code == 201
    sub = Payment.objects.get(id=pay_id).subscription
    sub.refresh_from_db()
    assert sub.status == SubscriptionStatus.CANCELLED
    assert sub.auto_renewal is False
    assert sub.cancelled_at is not None
    # Active subscription helper falls back to Free plan
    active_sub = CompanySubscription.objects.filter(company=company, status=SubscriptionStatus.ACTIVE).first()
    assert active_sub is None
