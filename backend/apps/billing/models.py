"""ERD tables for Module 13: Subscriptions, Billing, Payments & Invoicing.

Tables:
- subscription_plans
- company_subscriptions
- add_ons
- subscription_add_ons
- payment_methods
- invoices
- payments
"""
from django.db import models


class SubscriptionBillingPeriod(models.TextChoices):
    MONTHLY = "monthly", "Monthly"
    ANNUAL = "annual", "Annual"


class SubscriptionStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    CANCELLED = "cancelled", "Cancelled"
    SUSPENDED = "suspended", "Suspended"
    EXPIRED = "expired", "Expired"


class PaymentStatus(models.TextChoices):
    PENDING = "pending", "Pending"
    COMPLETED = "completed", "Completed"
    FAILED = "failed", "Failed"
    REFUNDED = "refunded", "Refunded"


class PaymentMethodStatus(models.TextChoices):
    ACTIVE = "active", "Active"
    EXPIRED = "expired", "Expired"
    REMOVED = "removed", "Removed"


class TransactionType(models.TextChoices):
    CHARGE = "charge", "Charge"
    REFUND = "refund", "Refund"


class InvoiceStatus(models.TextChoices):
    DRAFT = "draft", "Draft"
    ISSUED = "issued", "Issued"
    PAID = "paid", "Paid"
    OVERDUE = "overdue", "Overdue"
    CANCELLED = "cancelled", "Cancelled"


class SubscriptionPlan(models.Model):
    """Subscription tiers with pricing, quotas, and feature flags."""

    name = models.CharField(max_length=100)
    description = models.TextField(null=True, blank=True)
    monthly_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    annual_price = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    currency = models.CharField(max_length=3, default="INR")
    discount_percent = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    icon = models.CharField(max_length=50, null=True, blank=True)

    # Quotas (None = Unlimited)
    max_job_postings = models.IntegerField(null=True, blank=True)
    max_active_jobs = models.IntegerField(null=True, blank=True)
    max_resume_scans = models.IntegerField(null=True, blank=True)
    max_interviews_per_day = models.IntegerField(null=True, blank=True)

    # Feature flags
    chat_enabled = models.BooleanField(default=True)
    interview_scheduling_enabled = models.BooleanField(default=True)
    company_profile_verification = models.BooleanField(default=True)
    priority_support = models.BooleanField(default=False)
    advanced_ats_enabled = models.BooleanField(default=False)
    analytics_enabled = models.BooleanField(default=False)

    # Display & classification
    display_order = models.IntegerField(default=0)
    is_popular = models.BooleanField(default=False)
    is_custom = models.BooleanField(default=False)
    is_default_free = models.BooleanField(default=False)
    is_active = models.BooleanField(default=True)

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "subscription_plans"
        ordering = ["display_order", "id"]

    def __str__(self):
        return f"{self.name} ({self.currency})"


class CompanySubscription(models.Model):
    """Active and historical subscription records per company."""

    company = models.ForeignKey(
        "companies.Company",
        on_delete=models.CASCADE,
        related_name="subscriptions",
    )
    plan = models.ForeignKey(
        SubscriptionPlan,
        on_delete=models.PROTECT,
        related_name="subscriptions",
    )
    status = models.CharField(
        max_length=20,
        choices=SubscriptionStatus.choices,
        default=SubscriptionStatus.ACTIVE,
    )
    billing_period = models.CharField(
        max_length=20,
        choices=SubscriptionBillingPeriod.choices,
        default=SubscriptionBillingPeriod.MONTHLY,
    )
    current_period_start_at = models.DateTimeField()
    current_period_end_at = models.DateTimeField()
    next_billing_at = models.DateTimeField(null=True, blank=True)
    cancel_at_period_end = models.BooleanField(default=False)
    cancelled_at = models.DateTimeField(null=True, blank=True)
    grace_period_end_at = models.DateTimeField(null=True, blank=True)
    auto_renewal = models.BooleanField(default=True)

    # Downgrade scheduling (applied when current period ends)
    scheduled_plan = models.ForeignKey(
        SubscriptionPlan,
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="scheduled_subscriptions",
    )
    scheduled_billing_period = models.CharField(
        max_length=20,
        choices=SubscriptionBillingPeriod.choices,
        null=True,
        blank=True,
    )

    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        db_table = "company_subscriptions"
        constraints = [
            models.UniqueConstraint(
                fields=["company"],
                condition=models.Q(status="active"),
                name="uniq_active_company_subscription",
            ),
        ]
        indexes = [
            models.Index(fields=["company", "status"], name="comp_sub_company_status_idx"),
            models.Index(fields=["current_period_end_at"], name="comp_sub_period_end_idx"),
        ]

    def __str__(self):
        return f"{self.company.name} - {self.plan.name} ({self.status})"


class AddOn(models.Model):
    """Optional purchasable add-ons for subscriptions."""

    name = models.CharField(max_length=100, unique=True)
    description = models.TextField(null=True, blank=True)
    price = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, default="INR")
    billing_period = models.CharField(
        max_length=20,
        choices=SubscriptionBillingPeriod.choices,
        default=SubscriptionBillingPeriod.MONTHLY,
    )
    is_active = models.BooleanField(default=True)

    class Meta:
        db_table = "add_ons"
        ordering = ["id"]

    def __str__(self):
        return self.name


class SubscriptionAddOn(models.Model):
    """Add-ons attached to a company subscription."""

    subscription = models.ForeignKey(
        CompanySubscription,
        on_delete=models.CASCADE,
        related_name="subscription_addons",
    )
    addon = models.ForeignKey(
        AddOn,
        on_delete=models.PROTECT,
        related_name="subscription_addons",
    )
    quantity = models.IntegerField(default=1)
    unit_price = models.DecimalField(max_digits=12, decimal_places=2)
    start_date = models.DateTimeField()
    end_date = models.DateTimeField(null=True, blank=True)
    status = models.CharField(max_length=30, default="active")

    class Meta:
        db_table = "subscription_add_ons"

    def __str__(self):
        return f"{self.subscription_id} - {self.addon.name} x{self.quantity}"


class PaymentMethod(models.Model):
    """Tokenized gateway payment method references (never raw card data)."""

    company = models.ForeignKey(
        "companies.Company",
        on_delete=models.CASCADE,
        related_name="payment_methods",
    )
    provider = models.CharField(max_length=50)
    provider_method_id = models.CharField(max_length=255)
    type = models.CharField(max_length=30)  # credit_card, bank_transfer, upi
    card_brand = models.CharField(max_length=50, null=True, blank=True)
    card_last4 = models.CharField(max_length=4, null=True, blank=True)
    card_exp_month = models.SmallIntegerField(null=True, blank=True)
    card_exp_year = models.SmallIntegerField(null=True, blank=True)
    is_default = models.BooleanField(default=False)
    status = models.CharField(
        max_length=20,
        choices=PaymentMethodStatus.choices,
        default=PaymentMethodStatus.ACTIVE,
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "payment_methods"
        ordering = ["-is_default", "-created_at"]

    def __str__(self):
        return f"{self.company.name} - {self.card_brand or self.type} ****{self.card_last4 or ''}"


class Invoice(models.Model):
    """Invoices mirroring subscription billing cycles."""

    company = models.ForeignKey(
        "companies.Company",
        on_delete=models.CASCADE,
        related_name="invoices",
    )
    subscription = models.ForeignKey(
        CompanySubscription,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="invoices",
    )
    invoice_number = models.CharField(max_length=100, unique=True)
    issue_date = models.DateField()
    due_date = models.DateField(null=True, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    subtotal = models.DecimalField(max_digits=12, decimal_places=2)
    tax_rate = models.DecimalField(max_digits=5, decimal_places=2, default=0)
    tax_amount = models.DecimalField(max_digits=12, decimal_places=2, default=0)
    total_amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, default="INR")
    status = models.CharField(
        max_length=20,
        choices=InvoiceStatus.choices,
        default=InvoiceStatus.DRAFT,
    )
    line_items = models.JSONField(default=dict)
    provider_invoice_id = models.CharField(max_length=255, null=True, blank=True)
    pdf_url = models.TextField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "invoices"
        ordering = ["-issue_date", "-id"]

    def __str__(self):
        return f"{self.invoice_number} ({self.status})"


class Payment(models.Model):
    """Payment charges and refunds (refunds link via parent_payment)."""

    company = models.ForeignKey(
        "companies.Company",
        on_delete=models.CASCADE,
        related_name="payments",
    )
    subscription = models.ForeignKey(
        CompanySubscription,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="payments",
    )
    invoice = models.ForeignKey(
        Invoice,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="payments",
    )
    payment_method = models.ForeignKey(
        PaymentMethod,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="payments",
    )
    parent_payment = models.ForeignKey(
        "self",
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="refunds",
    )
    transaction_type = models.CharField(
        max_length=20,
        choices=TransactionType.choices,
        default=TransactionType.CHARGE,
    )
    billing_cycle_start_date = models.DateField(null=True, blank=True)
    billing_cycle_end_date = models.DateField(null=True, blank=True)
    amount = models.DecimalField(max_digits=12, decimal_places=2)
    currency = models.CharField(max_length=3, default="INR")
    gateway = models.CharField(max_length=50, null=True, blank=True)
    gateway_transaction_id = models.CharField(max_length=255, null=True, blank=True)
    status = models.CharField(
        max_length=20,
        choices=PaymentStatus.choices,
        default=PaymentStatus.PENDING,
    )
    failure_reason = models.TextField(null=True, blank=True)
    metadata = models.JSONField(default=dict, blank=True)
    paid_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        db_table = "payments"
        ordering = ["-created_at"]
        indexes = [
            models.Index(fields=["company", "status", "paid_at"], name="payments_comp_status_paid_idx"),
            models.Index(fields=["subscription", "paid_at"], name="payments_sub_paid_idx"),
        ]
        constraints = [
            models.UniqueConstraint(
                fields=["gateway", "gateway_transaction_id"],
                condition=models.Q(gateway_transaction_id__isnull=False),
                name="uniq_payment_gateway_tx",
            ),
        ]

    def __str__(self):
        return f"{self.transaction_type} {self.currency} {self.amount} ({self.status})"
