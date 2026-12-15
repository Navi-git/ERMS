from rest_framework import serializers

from .currency import convert_amount, get_tax_config, normalize_currency
from .models import (
    AddOn,
    CompanySubscription,
    Invoice,
    Payment,
    PaymentMethod,
    SubscriptionAddOn,
    SubscriptionBillingPeriod,
    SubscriptionPlan,
)


class SubscriptionPlanSerializer(serializers.ModelSerializer):
    display_currency = serializers.SerializerMethodField()
    display_monthly_price = serializers.SerializerMethodField()
    display_annual_price = serializers.SerializerMethodField()
    tax_rate = serializers.SerializerMethodField()
    tax_label = serializers.SerializerMethodField()

    class Meta:
        model = SubscriptionPlan
        fields = [
            "id",
            "name",
            "description",
            "monthly_price",
            "annual_price",
            "currency",
            "display_currency",
            "display_monthly_price",
            "display_annual_price",
            "tax_rate",
            "tax_label",
            "discount_percent",
            "icon",
            "max_job_postings",
            "max_active_jobs",
            "max_resume_scans",
            "max_interviews_per_day",
            "chat_enabled",
            "interview_scheduling_enabled",
            "company_profile_verification",
            "priority_support",
            "advanced_ats_enabled",
            "analytics_enabled",
            "display_order",
            "is_popular",
            "is_custom",
            "is_default_free",
            "is_active",
            "created_at",
            "updated_at",
        ]

    def _target_currency(self, obj):
        req_curr = self.context.get("currency")
        return normalize_currency(req_curr or obj.currency)

    def get_display_currency(self, obj):
        return self._target_currency(obj)

    def get_display_monthly_price(self, obj):
        return str(convert_amount(obj.monthly_price, obj.currency, self._target_currency(obj)))

    def get_display_annual_price(self, obj):
        return str(convert_amount(obj.annual_price, obj.currency, self._target_currency(obj)))

    def get_tax_rate(self, obj):
        rate, _ = get_tax_config(self._target_currency(obj))
        return str(rate)

    def get_tax_label(self, obj):
        _, label = get_tax_config(self._target_currency(obj))
        return label


class AdminSubscriptionPlanWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = SubscriptionPlan
        fields = [
            "name",
            "description",
            "monthly_price",
            "annual_price",
            "currency",
            "discount_percent",
            "icon",
            "max_job_postings",
            "max_active_jobs",
            "max_resume_scans",
            "max_interviews_per_day",
            "chat_enabled",
            "interview_scheduling_enabled",
            "company_profile_verification",
            "priority_support",
            "advanced_ats_enabled",
            "analytics_enabled",
            "display_order",
            "is_popular",
            "is_custom",
            "is_default_free",
            "is_active",
        ]


class AddOnSerializer(serializers.ModelSerializer):
    display_currency = serializers.SerializerMethodField()
    display_price = serializers.SerializerMethodField()

    class Meta:
        model = AddOn
        fields = [
            "id",
            "name",
            "description",
            "price",
            "currency",
            "display_currency",
            "display_price",
            "billing_period",
            "is_active",
        ]

    def _target_currency(self, obj):
        return normalize_currency(self.context.get("currency") or obj.currency)

    def get_display_currency(self, obj):
        return self._target_currency(obj)

    def get_display_price(self, obj):
        return str(convert_amount(obj.price, obj.currency, self._target_currency(obj)))


class SubscriptionAddOnSerializer(serializers.ModelSerializer):
    addon_name = serializers.CharField(source="addon.name", read_only=True)
    addon_description = serializers.CharField(source="addon.description", read_only=True)

    class Meta:
        model = SubscriptionAddOn
        fields = [
            "id",
            "addon",
            "addon_name",
            "addon_description",
            "quantity",
            "unit_price",
            "start_date",
            "end_date",
            "status",
        ]


class CompanySubscriptionSerializer(serializers.ModelSerializer):
    plan = SubscriptionPlanSerializer(read_only=True)
    scheduled_plan = SubscriptionPlanSerializer(read_only=True)
    company_name = serializers.CharField(source="company.name", read_only=True)
    active_addons = serializers.SerializerMethodField()

    class Meta:
        model = CompanySubscription
        fields = [
            "id",
            "company",
            "company_name",
            "plan",
            "status",
            "billing_period",
            "current_period_start_at",
            "current_period_end_at",
            "next_billing_at",
            "cancel_at_period_end",
            "cancelled_at",
            "grace_period_end_at",
            "auto_renewal",
            "scheduled_plan",
            "scheduled_billing_period",
            "active_addons",
            "created_at",
            "updated_at",
        ]

    def get_active_addons(self, obj):
        qs = obj.subscription_addons.select_related("addon").filter(status="active")
        return SubscriptionAddOnSerializer(qs, many=True).data


class PaymentMethodSerializer(serializers.ModelSerializer):
    class Meta:
        model = PaymentMethod
        fields = [
            "id",
            "provider",
            "provider_method_id",
            "type",
            "card_brand",
            "card_last4",
            "card_exp_month",
            "card_exp_year",
            "is_default",
            "status",
            "created_at",
        ]
        read_only_fields = ["id", "status", "created_at"]


class CreatePaymentMethodSerializer(serializers.Serializer):
    provider = serializers.CharField(max_length=50, default="mock")
    provider_method_id = serializers.CharField(max_length=255)
    type = serializers.CharField(max_length=30, default="credit_card")
    card_brand = serializers.CharField(max_length=50, required=False, allow_blank=True)
    card_last4 = serializers.CharField(max_length=4, required=False, allow_blank=True)
    card_exp_month = serializers.IntegerField(min_value=1, max_value=12, required=False)
    card_exp_year = serializers.IntegerField(min_value=2024, max_value=2099, required=False)
    is_default = serializers.BooleanField(default=False)


class InvoiceSerializer(serializers.ModelSerializer):
    company_name = serializers.CharField(source="company.name", read_only=True)
    billing_name = serializers.CharField(source="company.billing_name", read_only=True)
    billing_email = serializers.CharField(source="company.billing_email", read_only=True)
    billing_address = serializers.CharField(source="company.billing_address", read_only=True)
    plan_name = serializers.SerializerMethodField()
    payment_method_summary = serializers.SerializerMethodField()
    transaction_id = serializers.SerializerMethodField()

    class Meta:
        model = Invoice
        fields = [
            "id",
            "company",
            "company_name",
            "billing_name",
            "billing_email",
            "billing_address",
            "subscription",
            "plan_name",
            "invoice_number",
            "issue_date",
            "due_date",
            "paid_at",
            "subtotal",
            "tax_rate",
            "tax_amount",
            "total_amount",
            "currency",
            "status",
            "line_items",
            "provider_invoice_id",
            "pdf_url",
            "payment_method_summary",
            "transaction_id",
            "created_at",
        ]

    def get_plan_name(self, obj):
        return obj.subscription.plan.name if obj.subscription and obj.subscription.plan else None

    def get_payment_method_summary(self, obj):
        p = obj.payments.select_related("payment_method").filter(status="completed").first()
        if p and p.payment_method:
            pm = p.payment_method
            return f"{pm.card_brand or pm.type} ending in {pm.card_last4 or '****'}"
        return None

    def get_transaction_id(self, obj):
        p = obj.payments.filter(status="completed").first()
        return p.gateway_transaction_id if p else None


class PaymentSerializer(serializers.ModelSerializer):
    company_name = serializers.CharField(source="company.name", read_only=True)
    plan_name = serializers.SerializerMethodField()
    billing_period = serializers.SerializerMethodField()
    invoice_number = serializers.CharField(source="invoice.invoice_number", read_only=True)
    payment_method_summary = serializers.SerializerMethodField()

    class Meta:
        model = Payment
        fields = [
            "id",
            "company",
            "company_name",
            "subscription",
            "plan_name",
            "billing_period",
            "invoice",
            "invoice_number",
            "payment_method",
            "payment_method_summary",
            "parent_payment",
            "transaction_type",
            "billing_cycle_start_date",
            "billing_cycle_end_date",
            "amount",
            "currency",
            "gateway",
            "gateway_transaction_id",
            "status",
            "failure_reason",
            "metadata",
            "paid_at",
            "created_at",
        ]

    def get_plan_name(self, obj):
        if obj.subscription and obj.subscription.plan:
            return obj.subscription.plan.name
        return (obj.metadata or {}).get("plan_name")

    def get_billing_period(self, obj):
        if obj.subscription:
            return obj.subscription.billing_period
        return (obj.metadata or {}).get("billing_period")

    def get_payment_method_summary(self, obj):
        if obj.payment_method:
            pm = obj.payment_method
            return f"{pm.card_brand or pm.type} ••••{pm.card_last4 or ''}"
        return obj.gateway or "Gateway"


class CheckoutRequestSerializer(serializers.Serializer):
    plan_id = serializers.IntegerField()
    billing_period = serializers.ChoiceField(
        choices=SubscriptionBillingPeriod.choices,
        default=SubscriptionBillingPeriod.MONTHLY,
    )
    currency = serializers.CharField(max_length=3, required=False, allow_blank=True)
    payment_method_id = serializers.IntegerField(required=False, allow_null=True)
    gateway = serializers.ChoiceField(choices=[("mock", "mock"), ("stripe", "stripe")], required=False)
    success_url = serializers.CharField(required=False, allow_blank=True)
    cancel_url = serializers.CharField(required=False, allow_blank=True)


class BillingSettingsSerializer(serializers.Serializer):
    billing_name = serializers.CharField(max_length=255, required=False, allow_blank=True)
    billing_email = serializers.EmailField(max_length=255, required=False, allow_blank=True)
    billing_address = serializers.CharField(max_length=250, required=False, allow_blank=True)
    tax_id = serializers.CharField(max_length=100, required=False, allow_blank=True)
