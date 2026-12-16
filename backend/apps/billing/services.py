from datetime import timedelta
from decimal import Decimal, ROUND_HALF_UP
from django.conf import settings
from django.db import transaction
from django.db.models import Sum
from django.utils import timezone

from apps.jobs.models import Job, JobStatus
from apps.notifications.models import NotificationType
from apps.notifications.services import notification_service
from shared.exceptions.api import ApiError

from .currency import convert_amount, get_default_currency, get_tax_config, normalize_currency
from .gateways import get_gateway
from .models import (
    AddOn,
    CompanySubscription,
    Invoice,
    InvoiceStatus,
    Payment,
    PaymentMethod,
    PaymentMethodStatus,
    PaymentStatus,
    SubscriptionAddOn,
    SubscriptionBillingPeriod,
    SubscriptionPlan,
    SubscriptionStatus,
    TransactionType,
)
from .pdf_service import save_invoice_pdf


def _period_delta(billing_period: str) -> timedelta:
    return timedelta(days=365 if billing_period == SubscriptionBillingPeriod.ANNUAL else 30)


def get_default_free_plan() -> SubscriptionPlan | None:
    plan = SubscriptionPlan.objects.filter(is_default_free=True, is_active=True).first()
    if not plan:
        plan = SubscriptionPlan.objects.filter(monthly_price=0, is_active=True).order_by("display_order", "id").first()
    return plan


def get_or_assign_company_subscription(company) -> CompanySubscription | None:
    """Return active subscription or auto-assign the Free Starter plan if none exists."""
    sub = (
        CompanySubscription.objects.select_related("plan", "scheduled_plan")
        .filter(company=company, status=SubscriptionStatus.ACTIVE)
        .first()
    )
    if sub:
        return sub

    # Check if suspended or expired subscription exists without an active one
    latest = (
        CompanySubscription.objects.select_related("plan", "scheduled_plan")
        .filter(company=company)
        .order_by("-created_at")
        .first()
    )
    if latest and latest.status in (SubscriptionStatus.SUSPENDED, SubscriptionStatus.EXPIRED):
        return latest

    free_plan = get_default_free_plan()
    if not free_plan:
        return None

    now = timezone.now()
    sub = CompanySubscription.objects.create(
        company=company,
        plan=free_plan,
        status=SubscriptionStatus.ACTIVE,
        billing_period=SubscriptionBillingPeriod.MONTHLY,
        current_period_start_at=now,
        current_period_end_at=now + timedelta(days=3650),  # Free tier does not expire
        next_billing_at=None,
        auto_renewal=False,
    )
    return sub


def get_effective_limits_and_usage(company, subscription: CompanySubscription | None = None) -> dict:
    """Compute effective plan limits (including active add-ons) and current company usage."""
    sub = subscription or get_or_assign_company_subscription(company)
    plan = sub.plan if sub else get_default_free_plan()

    active_jobs_count = Job.objects.filter(
        company=company,
        job_status=JobStatus.PUBLISHED,
        is_draft=False,
    ).count()

    if sub:
        postings_in_period = Job.objects.filter(
            company=company,
            published_at__gte=sub.current_period_start_at,
        ).count()
    else:
        postings_in_period = Job.objects.filter(company=company, published_at__isnull=False).count()

    # Check extra active job slot add-ons
    extra_active_slots = 0
    if sub and sub.status == SubscriptionStatus.ACTIVE:
        extra_active_slots = (
            SubscriptionAddOn.objects.filter(
                subscription=sub,
                status="active",
                addon__name__icontains="Job Slot",
            ).aggregate(total=Sum("quantity"))["total"]
            or 0
        )

    max_active = None
    max_postings = None
    max_scans = None
    max_interviews_day = None
    chat_enabled = True
    interview_enabled = True

    if plan:
        max_active = (plan.max_active_jobs + extra_active_slots) if plan.max_active_jobs is not None else None
        max_postings = plan.max_job_postings
        max_scans = plan.max_resume_scans
        max_interviews_day = plan.max_interviews_per_day
        chat_enabled = plan.chat_enabled
        interview_enabled = plan.interview_scheduling_enabled

    if sub and sub.status in (SubscriptionStatus.EXPIRED, SubscriptionStatus.SUSPENDED):
        # Expired/suspended subscriptions block new job postings
        max_active = 0
        max_postings = 0

    return {
        "usage": {
            "active_jobs": active_jobs_count,
            "job_postings_in_period": postings_in_period,
        },
        "limits": {
            "max_active_jobs": max_active,
            "max_job_postings": max_postings,
            "max_resume_scans": max_scans,
            "max_interviews_per_day": max_interviews_day,
            "chat_enabled": chat_enabled,
            "interview_scheduling_enabled": interview_enabled,
        },
    }


def check_company_job_quota(company, action: str = "create") -> tuple[bool, str]:
    """Enforce max_active_jobs and max_job_postings for a company."""
    sub = get_or_assign_company_subscription(company)
    if not sub:
        return True, ""

    if sub.status == SubscriptionStatus.SUSPENDED:
        return False, "Your company subscription is suspended. Please update billing or contact support."
    if sub.status == SubscriptionStatus.EXPIRED:
        return False, "Your subscription has expired. Please renew or upgrade your plan to post jobs."

    info = get_effective_limits_and_usage(company, sub)
    usage = info["usage"]
    limits = info["limits"]

    max_active = limits["max_active_jobs"]
    max_postings = limits["max_job_postings"]

    if max_active is not None and usage["active_jobs"] >= max_active:
        return (
            False,
            f"Active job limit reached ({usage['active_jobs']}/{max_active}). Upgrade your plan or close an existing job.",
        )

    if action == "publish" and max_postings is not None and usage["job_postings_in_period"] >= max_postings:
        return (
            False,
            f"Billing period job posting limit reached ({usage['job_postings_in_period']}/{max_postings}). Upgrade your plan to publish more jobs.",
        )

    return True, ""


def check_company_feature(company, feature_flag: str) -> tuple[bool, str]:
    """Check boolean feature flag (`chat_enabled`, `interview_scheduling_enabled`) on active plan."""
    if not company:
        return True, ""
    sub = get_or_assign_company_subscription(company)
    if not sub:
        return True, ""
    if sub.status in (SubscriptionStatus.SUSPENDED, SubscriptionStatus.EXPIRED):
        return False, "Your company subscription is inactive. Please renew your plan to use this feature."
    if not getattr(sub.plan, feature_flag, True):
        label = feature_flag.replace("_", " ").title()
        return False, f"{label} is not included in your current plan ({sub.plan.name}). Please upgrade."
    return True, ""


def generate_invoice_number() -> str:
    """Thread-safe sequential invoice number: INV-YYYY-XXXX."""
    year = timezone.now().year
    prefix = f"INV-{year}-"
    with transaction.atomic():
        last = (
            Invoice.objects.select_for_update()
            .filter(invoice_number__startswith=prefix)
            .order_by("-id")
            .first()
        )
        seq = 1
        if last:
            try:
                seq = int(last.invoice_number.split("-")[-1]) + 1
            except (ValueError, IndexError):
                seq = Invoice.objects.filter(invoice_number__startswith=prefix).count() + 1
        return f"{prefix}{seq:04d}"


def calculate_plan_pricing(plan: SubscriptionPlan, billing_period: str, target_currency: str | None = None) -> dict:
    """Compute converted subtotal, tax, and total for a plan & billing period."""
    currency = normalize_currency(target_currency or plan.currency or get_default_currency())
    raw_price = plan.annual_price if billing_period == SubscriptionBillingPeriod.ANNUAL else plan.monthly_price
    subtotal = convert_amount(raw_price, plan.currency, currency)
    tax_rate, tax_label = get_tax_config(currency)
    tax_amount = (subtotal * tax_rate / Decimal("100")).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    total = (subtotal + tax_amount).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return {
        "currency": currency,
        "subtotal": subtotal,
        "tax_rate": tax_rate,
        "tax_label": tax_label,
        "tax_amount": tax_amount,
        "total_amount": total,
    }


@transaction.atomic
def initiate_checkout(
    *,
    company,
    plan: SubscriptionPlan,
    billing_period: str = SubscriptionBillingPeriod.MONTHLY,
    currency: str | None = None,
    payment_method_id: int | None = None,
    gateway_name: str | None = None,
    success_url: str = "",
    cancel_url: str = "",
) -> dict:
    """Create a pending Payment and Gateway Checkout session (never touches raw card data)."""
    if not plan.is_active:
        raise ApiError(code="plan_inactive", message="Selected subscription plan is not active.", status_code=400)
    if plan.is_custom:
        raise ApiError(
            code="custom_plan_contact_sales",
            message="Enterprise custom plans require contacting sales.",
            status_code=400,
        )

    pricing = calculate_plan_pricing(plan, billing_period, currency)
    payment_method = None
    if payment_method_id:
        payment_method = PaymentMethod.objects.filter(
            id=payment_method_id, company=company, status=PaymentMethodStatus.ACTIVE
        ).first()
        if not payment_method:
            raise ApiError(code="payment_method_not_found", message="Payment method not found.", status_code=404)

    now = timezone.now()
    period_end = now + _period_delta(billing_period)

    gw = get_gateway(gateway_name)
    payment = Payment.objects.create(
        company=company,
        payment_method=payment_method,
        transaction_type=TransactionType.CHARGE,
        billing_cycle_start_date=now.date(),
        billing_cycle_end_date=period_end.date(),
        amount=pricing["total_amount"],
        currency=pricing["currency"],
        gateway=gw.name,
        status=PaymentStatus.PENDING,
        metadata={
            "plan_id": plan.id,
            "plan_name": plan.name,
            "billing_period": billing_period,
            "subtotal": str(pricing["subtotal"]),
            "tax_rate": str(pricing["tax_rate"]),
            "tax_amount": str(pricing["tax_amount"]),
        },
    )

    if pricing["total_amount"] == Decimal("0.00"):
        # Free plan needs no gateway charge
        payment.gateway = "internal"
        payment.gateway_transaction_id = f"free_{payment.id}_{int(now.timestamp())}"
        payment.save(update_fields=["gateway", "gateway_transaction_id"])
        completed = complete_payment_and_activate(payment_id=payment.id)
        return {
            "payment": completed["payment"],
            "invoice": completed["invoice"],
            "subscription": completed["subscription"],
            "requires_redirect": False,
            "checkout_url": None,
            "gateway": "internal",
        }

    frontend_url = getattr(settings, "FRONTEND_URL", "http://localhost:5173")
    result = gw.create_checkout(
        payment_id=payment.id,
        amount=pricing["total_amount"],
        currency=pricing["currency"],
        description=f"TalentBridge {plan.name} Plan ({billing_period.title()})",
        customer_email=company.billing_email or company.email or (company.admin_user.email if company.admin_user else ""),
        success_url=success_url or f"{frontend_url}/recruiter/subscription?payment_id={payment.id}&status=success",
        cancel_url=cancel_url or f"{frontend_url}/recruiter/subscription?payment_id={payment.id}&status=cancelled",
        metadata={"company_id": company.id, "plan_id": plan.id, "billing_period": billing_period},
    )

    payment.gateway = result.gateway
    payment.gateway_transaction_id = result.gateway_transaction_id
    payment.save(update_fields=["gateway", "gateway_transaction_id"])

    return {
        "payment": payment,
        "invoice": None,
        "subscription": None,
        "requires_redirect": result.requires_redirect,
        "checkout_url": result.checkout_url,
        "gateway": result.gateway,
    }


@transaction.atomic
def complete_payment_and_activate(
    *,
    payment_id: int,
    gateway_transaction_id: str | None = None,
    card_info: dict | None = None,
) -> dict:
    """Idempotently mark a Payment completed, activate the new subscription, issue Invoice + PDF, and notify."""
    payment = Payment.objects.select_for_update().select_related("company").get(id=payment_id)

    if payment.status == PaymentStatus.COMPLETED:
        return {
            "payment": payment,
            "invoice": payment.invoice,
            "subscription": payment.subscription,
        }

    meta = payment.metadata or {}
    plan = SubscriptionPlan.objects.get(id=meta["plan_id"])
    billing_period = meta.get("billing_period", SubscriptionBillingPeriod.MONTHLY)
    company = payment.company
    now = timezone.now()
    period_end = now + _period_delta(billing_period)

    # Optionally save tokenized payment method reference if returned by gateway
    if card_info and not payment.payment_method:
        pm = PaymentMethod.objects.create(
            company=company,
            provider=payment.gateway or "mock",
            provider_method_id=card_info.get("provider_method_id", f"pm_{payment.id}"),
            type=card_info.get("type", "credit_card"),
            card_brand=card_info.get("card_brand", "Visa"),
            card_last4=card_info.get("card_last4", "4242"),
            card_exp_month=card_info.get("card_exp_month", 12),
            card_exp_year=card_info.get("card_exp_year", 2028),
            is_default=not PaymentMethod.objects.filter(company=company, status=PaymentMethodStatus.ACTIVE).exists(),
            status=PaymentMethodStatus.ACTIVE,
        )
        payment.payment_method = pm

    # Deactivate existing active subscription (preserve history)
    CompanySubscription.objects.filter(company=company, status=SubscriptionStatus.ACTIVE).update(
        status=SubscriptionStatus.CANCELLED,
        cancelled_at=now,
        auto_renewal=False,
    )

    is_free = bool(plan.is_default_free or payment.amount == Decimal("0.00"))
    subscription = CompanySubscription.objects.create(
        company=company,
        plan=plan,
        status=SubscriptionStatus.ACTIVE,
        billing_period=billing_period,
        current_period_start_at=now,
        current_period_end_at=now + timedelta(days=3650) if is_free else period_end,
        next_billing_at=None if is_free else period_end,
        auto_renewal=not is_free,
    )

    # Create Invoice
    subtotal = Decimal(str(meta.get("subtotal", payment.amount)))
    tax_rate = Decimal(str(meta.get("tax_rate", "0.00")))
    tax_amount = Decimal(str(meta.get("tax_amount", "0.00")))

    invoice = Invoice.objects.create(
        company=company,
        subscription=subscription,
        invoice_number=generate_invoice_number(),
        issue_date=now.date(),
        due_date=now.date(),
        paid_at=now,
        subtotal=subtotal,
        tax_rate=tax_rate,
        tax_amount=tax_amount,
        total_amount=payment.amount,
        currency=payment.currency,
        status=InvoiceStatus.PAID,
        line_items={
            "items": [
                {
                    "description": f"{plan.name} Plan - {billing_period.title()} Subscription",
                    "quantity": 1,
                    "unit_price": str(subtotal),
                    "amount": str(subtotal),
                }
            ]
        },
        provider_invoice_id=gateway_transaction_id or payment.gateway_transaction_id,
    )

    if gateway_transaction_id:
        payment.gateway_transaction_id = gateway_transaction_id
    payment.subscription = subscription
    payment.invoice = invoice
    payment.status = PaymentStatus.COMPLETED
    payment.paid_at = now
    payment.save()

    # Generate PDF & notify after commit
    save_invoice_pdf(invoice)

    if company.admin_user_id:
        transaction.on_commit(
            lambda: notification_service.notify(
                user_id=company.admin_user_id,
                notification_type=NotificationType.INVOICE_GENERATED,
                title=f"Invoice {invoice.invoice_number} Generated",
                message=f"Your payment for {plan.name} ({billing_period}) was successful.",
                action_url="/recruiter/subscription",
                reference_type="invoice",
                reference_id=invoice.id,
            )
        )

    return {
        "payment": payment,
        "invoice": invoice,
        "subscription": subscription,
    }


@transaction.atomic
def fail_payment(*, payment_id: int, reason: str = "Payment failed or declined.") -> Payment:
    payment = Payment.objects.select_for_update().select_related("company").get(id=payment_id)
    if payment.status == PaymentStatus.COMPLETED:
        return payment
    payment.status = PaymentStatus.FAILED
    payment.failure_reason = reason
    payment.save(update_fields=["status", "failure_reason"])

    if payment.company.admin_user_id:
        transaction.on_commit(
            lambda: notification_service.notify(
                user_id=payment.company.admin_user_id,
                notification_type=NotificationType.PAYMENT_FAILED,
                title="Subscription Payment Failed",
                message=f"Payment failed: {reason}",
                action_url="/recruiter/subscription",
                reference_type="payment",
                reference_id=payment.id,
            )
        )
    return payment


@transaction.atomic
def change_subscription_plan(
    *,
    company,
    new_plan: SubscriptionPlan,
    billing_period: str,
    currency: str | None = None,
    gateway_name: str | None = None,
) -> dict:
    """Upgrades apply immediately via checkout; downgrades schedule for period end."""
    current = get_or_assign_company_subscription(company)
    if current and current.plan_id == new_plan.id and current.billing_period == billing_period:
        raise ApiError(code="same_plan", message="You are already on this plan and billing cycle.", status_code=400)

    current_price = (
        current.plan.annual_price
        if current and current.billing_period == SubscriptionBillingPeriod.ANNUAL
        else (current.plan.monthly_price if current else Decimal("0"))
    )
    new_price = new_plan.annual_price if billing_period == SubscriptionBillingPeriod.ANNUAL else new_plan.monthly_price

    # Downgrade -> schedule for period end (unless current is free)
    if current and current.status == SubscriptionStatus.ACTIVE and not current.plan.is_default_free and new_price < current_price:
        current.scheduled_plan = new_plan
        current.scheduled_billing_period = billing_period
        current.save(update_fields=["scheduled_plan", "scheduled_billing_period", "updated_at"])
        return {
            "mode": "scheduled_downgrade",
            "subscription": current,
            "requires_checkout": False,
        }

    # Upgrade -> immediate checkout at full price
    checkout = initiate_checkout(
        company=company,
        plan=new_plan,
        billing_period=billing_period,
        currency=currency,
        gateway_name=gateway_name,
    )
    return {
        "mode": "upgrade",
        "requires_checkout": True,
        **checkout,
    }


@transaction.atomic
def cancel_subscription(company, immediate: bool = False) -> CompanySubscription:
    sub = CompanySubscription.objects.filter(company=company, status=SubscriptionStatus.ACTIVE).first()
    if not sub:
        raise ApiError(code="no_active_subscription", message="No active subscription found.", status_code=404)

    now = timezone.now()
    if immediate:
        sub.status = SubscriptionStatus.CANCELLED
        sub.cancelled_at = now
        sub.auto_renewal = False
        sub.save(update_fields=["status", "cancelled_at", "auto_renewal", "updated_at"])
        # Fall back to free plan
        get_or_assign_company_subscription(company)
    else:
        sub.cancel_at_period_end = True
        sub.auto_renewal = False
        sub.cancelled_at = now
        sub.save(update_fields=["cancel_at_period_end", "auto_renewal", "cancelled_at", "updated_at"])
    return sub


@transaction.atomic
def resume_subscription(company) -> CompanySubscription:
    sub = CompanySubscription.objects.filter(company=company, status=SubscriptionStatus.ACTIVE).first()
    if not sub:
        raise ApiError(code="no_active_subscription", message="No active subscription found.", status_code=404)
    sub.cancel_at_period_end = False
    sub.auto_renewal = not sub.plan.is_default_free
    sub.cancelled_at = None
    sub.scheduled_plan = None
    sub.scheduled_billing_period = None
    sub.save(
        update_fields=[
            "cancel_at_period_end",
            "auto_renewal",
            "cancelled_at",
            "scheduled_plan",
            "scheduled_billing_period",
            "updated_at",
        ]
    )
    return sub


@transaction.atomic
def add_payment_method(company, data: dict) -> PaymentMethod:
    is_default = data.get("is_default", False)
    has_existing = PaymentMethod.objects.filter(company=company, status=PaymentMethodStatus.ACTIVE).exists()
    if not has_existing:
        is_default = True
    if is_default:
        PaymentMethod.objects.filter(company=company, is_default=True).update(is_default=False)

    return PaymentMethod.objects.create(
        company=company,
        provider=data.get("provider", "stripe"),
        provider_method_id=data["provider_method_id"],
        type=data.get("type", "credit_card"),
        card_brand=data.get("card_brand"),
        card_last4=data.get("card_last4"),
        card_exp_month=data.get("card_exp_month"),
        card_exp_year=data.get("card_exp_year"),
        is_default=is_default,
        status=PaymentMethodStatus.ACTIVE,
    )


@transaction.atomic
def set_default_payment_method(company, pm_id: int) -> PaymentMethod:
    pm = PaymentMethod.objects.filter(id=pm_id, company=company, status=PaymentMethodStatus.ACTIVE).first()
    if not pm:
        raise ApiError(code="payment_method_not_found", message="Payment method not found.", status_code=404)
    PaymentMethod.objects.filter(company=company, is_default=True).update(is_default=False)
    pm.is_default = True
    pm.save(update_fields=["is_default"])
    return pm


@transaction.atomic
def remove_payment_method(company, pm_id: int) -> None:
    pm = PaymentMethod.objects.filter(id=pm_id, company=company).exclude(status=PaymentMethodStatus.REMOVED).first()
    if not pm:
        raise ApiError(code="payment_method_not_found", message="Payment method not found.", status_code=404)
    was_default = pm.is_default
    pm.status = PaymentMethodStatus.REMOVED
    pm.is_default = False
    pm.save(update_fields=["status", "is_default"])
    if was_default:
        next_pm = PaymentMethod.objects.filter(company=company, status=PaymentMethodStatus.ACTIVE).first()
        if next_pm:
            next_pm.is_default = True
            next_pm.save(update_fields=["is_default"])


@transaction.atomic
def issue_refund(
    payment: Payment,
    reason: str = "Admin issued refund",
    cancel_subscription: bool = False,
) -> Payment:
    if payment.transaction_type != TransactionType.CHARGE or payment.status != PaymentStatus.COMPLETED:
        raise ApiError(code="invalid_refund_target", message="Only completed charges can be refunded.", status_code=400)
    if payment.refunds.filter(status=PaymentStatus.COMPLETED).exists():
        raise ApiError(code="already_refunded", message="This payment has already been refunded.", status_code=400)

    gw = get_gateway(payment.gateway)
    refund_tx_id = gw.refund_payment(
        gateway_transaction_id=payment.gateway_transaction_id or "",
        amount=payment.amount,
        currency=payment.currency,
    )

    now = timezone.now()
    refund = Payment.objects.create(
        company=payment.company,
        subscription=payment.subscription,
        invoice=payment.invoice,
        payment_method=payment.payment_method,
        parent_payment=payment,
        transaction_type=TransactionType.REFUND,
        amount=payment.amount,
        currency=payment.currency,
        gateway=payment.gateway,
        gateway_transaction_id=refund_tx_id,
        status=PaymentStatus.COMPLETED,
        failure_reason=reason,
        paid_at=now,
    )
    payment.status = PaymentStatus.REFUNDED
    payment.save(update_fields=["status"])

    if cancel_subscription and payment.subscription_id:
        sub = payment.subscription
        if sub.status == SubscriptionStatus.ACTIVE and not sub.plan.is_default_free:
            sub.status = SubscriptionStatus.CANCELLED
            sub.cancelled_at = now
            sub.auto_renewal = False
            sub.cancel_at_period_end = False
            sub.save(
                update_fields=[
                    "status",
                    "cancelled_at",
                    "auto_renewal",
                    "cancel_at_period_end",
                    "updated_at",
                ]
            )

    return refund


@transaction.atomic
def process_subscription_lifecycle() -> dict:
    """Process period expirations, scheduled downgrades, grace periods, and expiry reminders."""
    now = timezone.now()
    stats = {"expired": 0, "downgraded": 0, "reminders_sent": 0}

    # 1. Subscriptions whose period ended
    ended = CompanySubscription.objects.select_related("company", "plan", "scheduled_plan").filter(
        status=SubscriptionStatus.ACTIVE,
        current_period_end_at__lte=now,
        plan__is_default_free=False,
    )
    for sub in ended:
        if sub.scheduled_plan:
            next_plan = sub.scheduled_plan
            next_period = sub.scheduled_billing_period or SubscriptionBillingPeriod.MONTHLY
            sub.status = SubscriptionStatus.CANCELLED
            sub.save(update_fields=["status", "updated_at"])
            CompanySubscription.objects.create(
                company=sub.company,
                plan=next_plan,
                status=SubscriptionStatus.ACTIVE,
                billing_period=next_period,
                current_period_start_at=now,
                current_period_end_at=now + _period_delta(next_period),
                next_billing_at=None if next_plan.is_default_free else now + _period_delta(next_period),
                auto_renewal=not next_plan.is_default_free,
            )
            stats["downgraded"] += 1
        elif sub.cancel_at_period_end or not sub.auto_renewal:
            sub.status = SubscriptionStatus.EXPIRED
            sub.save(update_fields=["status", "updated_at"])
            stats["expired"] += 1

    # 2. Expiring within 3 days -> notify
    soon = now + timedelta(days=3)
    expiring_soon = CompanySubscription.objects.select_related("company", "plan").filter(
        status=SubscriptionStatus.ACTIVE,
        plan__is_default_free=False,
        current_period_end_at__gt=now,
        current_period_end_at__lte=soon,
    )
    for sub in expiring_soon:
        if sub.company.admin_user_id:
            notification_service.notify(
                user_id=sub.company.admin_user_id,
                notification_type=NotificationType.SUBSCRIPTION_EXPIRING,
                title="Subscription Expiring Soon",
                message=f"Your {sub.plan.name} plan expires on {sub.current_period_end_at.strftime('%b %d, %Y')}.",
                action_url="/recruiter/subscription",
                reference_type="subscription",
                reference_id=sub.id,
            )
            stats["reminders_sent"] += 1

    return stats
