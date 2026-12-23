from datetime import timedelta
from decimal import Decimal
from django.db.models import Count, Q, Sum
from django.db.models.functions import TruncDate
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.companies.models import Company
from shared.constants.roles import Role
from shared.exceptions.api import ApiError

from .currency import get_default_currency, get_supported_currencies, get_tax_config, normalize_currency
from .gateways import get_gateway
from .models import (
    AddOn,
    CompanySubscription,
    Invoice,
    Payment,
    PaymentMethod,
    PaymentMethodStatus,
    PaymentStatus,
    SubscriptionAddOn,
    SubscriptionPlan,
    SubscriptionStatus,
    TransactionType,
)
from .pdf_service import generate_invoice_pdf_bytes
from .serializers import (
    AddOnSerializer,
    AdminSubscriptionPlanWriteSerializer,
    BillingSettingsSerializer,
    CheckoutRequestSerializer,
    CompanySubscriptionSerializer,
    CreatePaymentMethodSerializer,
    InvoiceSerializer,
    PaymentMethodSerializer,
    PaymentSerializer,
    SubscriptionPlanSerializer,
)
from .services import (
    add_payment_method,
    calculate_plan_pricing,
    cancel_subscription,
    change_subscription_plan,
    complete_payment_and_activate,
    fail_payment,
    get_effective_limits_and_usage,
    get_or_assign_company_subscription,
    initiate_checkout,
    issue_refund,
    remove_payment_method,
    resume_subscription,
    set_default_payment_method,
)


def _get_recruiter_company(user) -> Company:
    if getattr(user, "role", None) != Role.RECRUITER:
        raise ApiError(code="forbidden", message="Recruiter access required.", status_code=403)
    company = Company.objects.filter(admin_user=user).first() or getattr(user, "company", None)
    if not company:
        raise ApiError(code="no_company_found", message="No company profile associated with your account.", status_code=404)
    return company


def _require_super_admin(user):
    if getattr(user, "role", None) != Role.SUPER_ADMIN and not getattr(user, "is_superuser", False):
        raise ApiError(code="forbidden", message="Super Admin access required.", status_code=403)


# ---------------------------------------------------------------------------
# Public Endpoints
# ---------------------------------------------------------------------------


class PublicPlanListView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        currency = normalize_currency(request.query_params.get("currency"))
        plans = SubscriptionPlan.objects.filter(is_active=True).order_by("display_order", "id")
        tax_rate, tax_label = get_tax_config(currency)
        return Response(
            {
                "currency": currency,
                "supported_currencies": get_supported_currencies(),
                "tax_rate": str(tax_rate),
                "tax_label": tax_label,
                "plans": SubscriptionPlanSerializer(plans, many=True, context={"currency": currency}).data,
            }
        )


class PublicAddOnListView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def get(self, request):
        currency = normalize_currency(request.query_params.get("currency"))
        addons = AddOn.objects.filter(is_active=True).order_by("id")
        return Response(
            {
                "currency": currency,
                "addons": AddOnSerializer(addons, many=True, context={"currency": currency}).data,
            }
        )


# ---------------------------------------------------------------------------
# Recruiter Subscription & Billing Endpoints
# ---------------------------------------------------------------------------


class RecruiterSubscriptionView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        company = _get_recruiter_company(request.user)
        currency = normalize_currency(request.query_params.get("currency"))
        sub = get_or_assign_company_subscription(company)
        limits_usage = get_effective_limits_and_usage(company, sub)
        return Response(
            {
                "currency": currency,
                "supported_currencies": get_supported_currencies(),
                "subscription": CompanySubscriptionSerializer(sub, context={"currency": currency}).data if sub else None,
                **limits_usage,
            }
        )


class RecruiterCheckoutView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        company = _get_recruiter_company(request.user)
        ser = CheckoutRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data

        plan = SubscriptionPlan.objects.filter(id=v["plan_id"], is_active=True).first()
        if not plan:
            raise ApiError(code="plan_not_found", message="Subscription plan not found.", status_code=404)

        result = initiate_checkout(
            company=company,
            plan=plan,
            billing_period=v["billing_period"],
            currency=v.get("currency") or get_default_currency(),
            payment_method_id=v.get("payment_method_id"),
            gateway_name=v.get("gateway"),
            success_url=v.get("success_url", ""),
            cancel_url=v.get("cancel_url", ""),
        )
        return Response(
            {
                "payment": PaymentSerializer(result["payment"]).data,
                "invoice": InvoiceSerializer(result["invoice"]).data if result["invoice"] else None,
                "subscription": CompanySubscriptionSerializer(result["subscription"]).data if result["subscription"] else None,
                "requires_redirect": result["requires_redirect"],
                "checkout_url": result["checkout_url"],
                "gateway": result["gateway"],
            },
            status=status.HTTP_201_CREATED,
        )


class RecruiterMockConfirmPaymentView(APIView):
    """Confirms a pending simulated/mock payment (or tests success modal polling)."""

    permission_classes = [IsAuthenticated]

    def post(self, request, payment_id: int):
        company = _get_recruiter_company(request.user)
        payment = Payment.objects.filter(id=payment_id, company=company).first()
        if not payment:
            raise ApiError(code="payment_not_found", message="Payment not found.", status_code=404)

        action = request.data.get("action", "complete")
        if action == "fail":
            failed = fail_payment(payment_id=payment.id, reason=request.data.get("reason", "Simulated card decline."))
            return Response({"payment": PaymentSerializer(failed).data})

        card_info = request.data.get("card_info") or {
            "provider_method_id": f"mock_pm_{company.id}",
            "type": "credit_card",
            "card_brand": "Visa",
            "card_last4": "4242",
            "card_exp_month": 12,
            "card_exp_year": 2028,
        }
        completed = complete_payment_and_activate(payment_id=payment.id, card_info=card_info)
        return Response(
            {
                "payment": PaymentSerializer(completed["payment"]).data,
                "invoice": InvoiceSerializer(completed["invoice"]).data if completed["invoice"] else None,
                "subscription": CompanySubscriptionSerializer(completed["subscription"]).data
                if completed["subscription"]
                else None,
            }
        )


class RecruiterChangePlanView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        company = _get_recruiter_company(request.user)
        ser = CheckoutRequestSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        v = ser.validated_data

        plan = SubscriptionPlan.objects.filter(id=v["plan_id"], is_active=True).first()
        if not plan:
            raise ApiError(code="plan_not_found", message="Subscription plan not found.", status_code=404)

        res = change_subscription_plan(
            company=company,
            new_plan=plan,
            billing_period=v["billing_period"],
            currency=v.get("currency"),
            gateway_name=v.get("gateway"),
        )
        payload = {
            "mode": res["mode"],
            "requires_checkout": res["requires_checkout"],
        }
        if res.get("subscription"):
            payload["subscription"] = CompanySubscriptionSerializer(res["subscription"]).data
        if res.get("payment"):
            payload["payment"] = PaymentSerializer(res["payment"]).data
            payload["checkout_url"] = res.get("checkout_url")
            payload["requires_redirect"] = res.get("requires_redirect", False)
            payload["gateway"] = res.get("gateway")
        if res.get("invoice"):
            payload["invoice"] = InvoiceSerializer(res["invoice"]).data
        return Response(payload)


class RecruiterCancelSubscriptionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        company = _get_recruiter_company(request.user)
        immediate = bool(request.data.get("immediate", False))
        sub = cancel_subscription(company, immediate=immediate)
        return Response({"subscription": CompanySubscriptionSerializer(sub).data})


class RecruiterResumeSubscriptionView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        company = _get_recruiter_company(request.user)
        sub = resume_subscription(company)
        return Response({"subscription": CompanySubscriptionSerializer(sub).data})


class RecruiterCheckoutPreviewView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        _get_recruiter_company(request.user)
        plan_id = request.query_params.get("plan_id")
        billing_period = request.query_params.get("billing_period", "monthly")
        currency = normalize_currency(request.query_params.get("currency"))
        plan = SubscriptionPlan.objects.filter(id=plan_id, is_active=True).first()
        if not plan:
            raise ApiError(code="plan_not_found", message="Plan not found.", status_code=404)
        pricing = calculate_plan_pricing(plan, billing_period, currency)
        return Response(
            {
                "plan": SubscriptionPlanSerializer(plan, context={"currency": currency}).data,
                "billing_period": billing_period,
                "currency": pricing["currency"],
                "subtotal": str(pricing["subtotal"]),
                "tax_rate": str(pricing["tax_rate"]),
                "tax_label": pricing["tax_label"],
                "tax_amount": str(pricing["tax_amount"]),
                "total_amount": str(pricing["total_amount"]),
            }
        )


class RecruiterPaymentListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        company = _get_recruiter_company(request.user)
        payments = Payment.objects.select_related("subscription__plan", "invoice", "payment_method").filter(
            company=company
        )
        return Response({"payments": PaymentSerializer(payments, many=True).data})


class RecruiterPaymentDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, payment_id: int):
        company = _get_recruiter_company(request.user)
        payment = Payment.objects.select_related("subscription__plan", "invoice", "payment_method").filter(
            id=payment_id, company=company
        ).first()
        if not payment:
            raise ApiError(code="payment_not_found", message="Payment not found.", status_code=404)
        return Response(
            {
                "payment": PaymentSerializer(payment).data,
                "invoice": InvoiceSerializer(payment.invoice).data if payment.invoice else None,
            }
        )


class RecruiterInvoiceListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        company = _get_recruiter_company(request.user)
        invoices = Invoice.objects.select_related("company", "subscription__plan").filter(company=company)
        return Response({"invoices": InvoiceSerializer(invoices, many=True).data})


class RecruiterInvoicePdfView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, invoice_id: int):
        company = _get_recruiter_company(request.user)
        invoice = Invoice.objects.select_related("company", "subscription__plan").filter(
            id=invoice_id, company=company
        ).first()
        if not invoice:
            raise ApiError(code="invoice_not_found", message="Invoice not found.", status_code=404)
        pdf_bytes = generate_invoice_pdf_bytes(invoice)
        resp = HttpResponse(pdf_bytes, content_type="application/pdf")
        resp["Content-Disposition"] = f'attachment; filename="{invoice.invoice_number}.pdf"'
        return resp


class RecruiterBillingSettingsView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        company = _get_recruiter_company(request.user)
        return Response(
            {
                "billing_name": company.billing_name or company.name,
                "billing_email": company.billing_email or company.email or "",
                "billing_address": company.billing_address or company.headquarters_address or "",
                "tax_id": company.tax_id or "",
            }
        )

    def patch(self, request):
        company = _get_recruiter_company(request.user)
        ser = BillingSettingsSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        for field, val in ser.validated_data.items():
            setattr(company, field, val)
        company.save(update_fields=list(ser.validated_data.keys()) + ["updated_at"])
        return Response(
            {
                "billing_name": company.billing_name or company.name,
                "billing_email": company.billing_email or company.email or "",
                "billing_address": company.billing_address or company.headquarters_address or "",
                "tax_id": company.tax_id or "",
            }
        )


class RecruiterPaymentMethodListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        company = _get_recruiter_company(request.user)
        methods = PaymentMethod.objects.filter(company=company).exclude(status=PaymentMethodStatus.REMOVED)
        return Response({"payment_methods": PaymentMethodSerializer(methods, many=True).data})

    def post(self, request):
        company = _get_recruiter_company(request.user)
        ser = CreatePaymentMethodSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        pm = add_payment_method(company, ser.validated_data)
        return Response({"payment_method": PaymentMethodSerializer(pm).data}, status=status.HTTP_201_CREATED)


class RecruiterPaymentMethodDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, pm_id: int):
        company = _get_recruiter_company(request.user)
        pm = set_default_payment_method(company, pm_id)
        return Response({"payment_method": PaymentMethodSerializer(pm).data})

    def delete(self, request, pm_id: int):
        company = _get_recruiter_company(request.user)
        remove_payment_method(company, pm_id)
        return Response(status=status.HTTP_204_NO_CONTENT)


class RecruiterSubscriptionAddOnView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request):
        company = _get_recruiter_company(request.user)
        sub = get_or_assign_company_subscription(company)
        addon_id = request.data.get("addon_id")
        quantity = int(request.data.get("quantity", 1))
        addon = AddOn.objects.filter(id=addon_id, is_active=True).first()
        if not addon:
            raise ApiError(code="addon_not_found", message="Add-on not found.", status_code=404)
        sub_addon = SubscriptionAddOn.objects.create(
            subscription=sub,
            addon=addon,
            quantity=max(1, quantity),
            unit_price=addon.price,
            start_date=timezone.now(),
            status="active",
        )
        return Response({"id": sub_addon.id, "status": sub_addon.status}, status=status.HTTP_201_CREATED)

    def delete(self, request, sub_addon_id: int):
        company = _get_recruiter_company(request.user)
        sub_addon = SubscriptionAddOn.objects.filter(id=sub_addon_id, subscription__company=company).first()
        if not sub_addon:
            raise ApiError(code="addon_not_found", message="Subscription add-on not found.", status_code=404)
        sub_addon.status = "cancelled"
        sub_addon.end_date = timezone.now()
        sub_addon.save(update_fields=["status", "end_date"])
        return Response(status=status.HTTP_204_NO_CONTENT)


# ---------------------------------------------------------------------------
# Webhook Endpoint
# ---------------------------------------------------------------------------


class GatewayWebhookView(APIView):
    permission_classes = [AllowAny]
    authentication_classes = []

    def post(self, request, gateway: str):
        gw = get_gateway(gateway)
        sig_header = request.META.get("HTTP_STRIPE_SIGNATURE", "")
        try:
            event = gw.verify_webhook(request.body, sig_header)
        except Exception as exc:
            raise ApiError(code="invalid_webhook_signature", message=str(exc), status_code=400)

        event_type = event.get("type")
        data_obj = (event.get("data") or {}).get("object") or {}

        if event_type == "checkout.session.completed":
            meta = data_obj.get("metadata") or {}
            payment_id = meta.get("payment_id")
            if payment_id:
                complete_payment_and_activate(
                    payment_id=int(payment_id),
                    gateway_transaction_id=data_obj.get("id"),
                )
        elif event_type in ("payment_intent.payment_failed", "checkout.session.expired"):
            meta = data_obj.get("metadata") or {}
            payment_id = meta.get("payment_id")
            if payment_id:
                fail_payment(payment_id=int(payment_id), reason=event_type)

        return Response({"received": True})


# ---------------------------------------------------------------------------
# Super Admin Endpoints
# ---------------------------------------------------------------------------


class AdminPlanListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        _require_super_admin(request.user)
        currency = normalize_currency(request.query_params.get("currency"))
        plans = SubscriptionPlan.objects.all().order_by("display_order", "id")
        return Response({"plans": SubscriptionPlanSerializer(plans, many=True, context={"currency": currency}).data})

    def post(self, request):
        _require_super_admin(request.user)
        ser = AdminSubscriptionPlanWriteSerializer(data=request.data)
        ser.is_valid(raise_exception=True)
        plan = ser.save()
        return Response({"plan": SubscriptionPlanSerializer(plan).data}, status=status.HTTP_201_CREATED)


class AdminPlanDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, plan_id: int):
        _require_super_admin(request.user)
        plan = SubscriptionPlan.objects.filter(id=plan_id).first()
        if not plan:
            raise ApiError(code="plan_not_found", message="Plan not found.", status_code=404)
        ser = AdminSubscriptionPlanWriteSerializer(plan, data=request.data, partial=True)
        ser.is_valid(raise_exception=True)
        plan = ser.save()
        return Response({"plan": SubscriptionPlanSerializer(plan).data})


class AdminSubscriptionListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        _require_super_admin(request.user)
        qs = CompanySubscription.objects.select_related("company", "plan", "scheduled_plan").order_by("-created_at")

        status_filter = request.query_params.get("status")
        plan_id = request.query_params.get("plan_id")
        search = (request.query_params.get("search") or "").strip()

        if status_filter:
            qs = qs.filter(status=status_filter)
        if plan_id:
            qs = qs.filter(plan_id=plan_id)
        if search:
            qs = qs.filter(Q(company__name__icontains=search) | Q(company__email__icontains=search))

        active_subs = CompanySubscription.objects.select_related("plan").filter(status=SubscriptionStatus.ACTIVE)
        mrr = Decimal("0.00")
        for s in active_subs:
            if s.billing_period == "annual":
                mrr += (s.plan.annual_price or Decimal("0")) / Decimal("12")
            else:
                mrr += s.plan.monthly_price or Decimal("0")

        at_risk = active_subs.filter(Q(cancel_at_period_end=True) | Q(grace_period_end_at__isnull=False)).count()
        enterprise_count = active_subs.filter(plan__name__icontains="Enterprise").count()

        return Response(
            {
                "kpis": {
                    "total_mrr": str(mrr.quantize(Decimal("0.01"))),
                    "active_plans": active_subs.count(),
                    "enterprise_count": enterprise_count,
                    "at_risk_count": at_risk,
                },
                "subscriptions": CompanySubscriptionSerializer(qs[:100], many=True).data,
            }
        )


class AdminCompanySubscriptionDetailView(APIView):
    """View or manage a specific company's subscription (Page 8)."""

    permission_classes = [IsAuthenticated]

    def get(self, request, company_id: int):
        _require_super_admin(request.user)
        company = Company.objects.filter(id=company_id).first()
        if not company:
            raise ApiError(code="company_not_found", message="Company not found.", status_code=404)
        sub = get_or_assign_company_subscription(company)
        limits_usage = get_effective_limits_and_usage(company, sub)
        pm = PaymentMethod.objects.filter(company=company, status=PaymentMethodStatus.ACTIVE, is_default=True).first()
        invoices = Invoice.objects.filter(company=company)[:5]
        return Response(
            {
                "company": {"id": company.id, "name": company.name, "email": company.email},
                "subscription": CompanySubscriptionSerializer(sub).data if sub else None,
                **limits_usage,
                "default_payment_method": PaymentMethodSerializer(pm).data if pm else None,
                "recent_invoices": InvoiceSerializer(invoices, many=True).data,
            }
        )

    def patch(self, request, company_id: int):
        _require_super_admin(request.user)
        company = Company.objects.filter(id=company_id).first()
        if not company:
            raise ApiError(code="company_not_found", message="Company not found.", status_code=404)
        sub = get_or_assign_company_subscription(company)
        action = request.data.get("action")
        if action == "suspend" and sub:
            sub.status = SubscriptionStatus.SUSPENDED
            sub.save(update_fields=["status", "updated_at"])
        elif action == "reactivate" and sub:
            sub.status = SubscriptionStatus.ACTIVE
            sub.save(update_fields=["status", "updated_at"])
        return Response({"subscription": CompanySubscriptionSerializer(sub).data})


class AdminPaymentListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        _require_super_admin(request.user)
        qs = Payment.objects.select_related("company", "subscription__plan", "invoice", "payment_method").all()
        status_filter = request.query_params.get("status")
        tx_type = request.query_params.get("transaction_type")
        search = (request.query_params.get("search") or "").strip()

        if status_filter:
            qs = qs.filter(status=status_filter)
        if tx_type:
            qs = qs.filter(transaction_type=tx_type)
        if search:
            qs = qs.filter(Q(company__name__icontains=search) | Q(gateway_transaction_id__icontains=search))

        qs = qs.order_by("-created_at")
        total_count = qs.count()

        page_param = request.query_params.get("page")
        page_size_param = request.query_params.get("page_size")
        try:
            page_size = max(1, min(int(page_size_param), 100)) if page_size_param else (8 if page_param else 100)
        except (TypeError, ValueError):
            page_size = 8 if page_param else 100

        try:
            page_num = max(1, int(page_param)) if page_param else 1
        except (TypeError, ValueError):
            page_num = 1

        total_pages = max(1, (total_count + page_size - 1) // page_size)
        if page_num > total_pages:
            page_num = total_pages
        offset = (page_num - 1) * page_size
        items = qs[offset : offset + page_size]

        return Response(
            {
                "payments": PaymentSerializer(items, many=True).data,
                "count": total_count,
                "page": page_num,
                "page_size": page_size,
                "total_pages": total_pages,
            }
        )


class AdminPaymentRefundView(APIView):
    permission_classes = [IsAuthenticated]

    def post(self, request, payment_id: int):
        _require_super_admin(request.user)
        payment = Payment.objects.filter(id=payment_id).first()
        if not payment:
            raise ApiError(code="payment_not_found", message="Payment not found.", status_code=404)
        cancel_sub = bool(request.data.get("cancel_subscription", False))
        refund = issue_refund(
            payment,
            reason=request.data.get("reason", "Admin issued refund"),
            cancel_subscription=cancel_sub,
        )
        return Response({"refund": PaymentSerializer(refund).data}, status=status.HTTP_201_CREATED)


class AdminInvoiceListView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        _require_super_admin(request.user)
        invoices = Invoice.objects.select_related("company", "subscription__plan").all()[:100]
        return Response({"invoices": InvoiceSerializer(invoices, many=True).data})


class AdminInvoicePdfView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request, invoice_id: int):
        _require_super_admin(request.user)
        invoice = Invoice.objects.select_related("company", "subscription__plan").filter(id=invoice_id).first()
        if not invoice:
            raise ApiError(code="invoice_not_found", message="Invoice not found.", status_code=404)
        pdf_bytes = generate_invoice_pdf_bytes(invoice)
        resp = HttpResponse(pdf_bytes, content_type="application/pdf")
        resp["Content-Disposition"] = f'attachment; filename="{invoice.invoice_number}.pdf"'
        return resp


class AdminRevenueSummaryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        _require_super_admin(request.user)
        now = timezone.now()
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)

        completed_charges = Payment.objects.filter(
            transaction_type=TransactionType.CHARGE,
            status=PaymentStatus.COMPLETED,
        )
        today_rev = completed_charges.filter(paid_at__gte=today_start).aggregate(s=Sum("amount"))["s"] or Decimal("0.00")
        monthly_rev = completed_charges.filter(paid_at__gte=month_start).aggregate(s=Sum("amount"))["s"] or Decimal("0.00")
        total_rev = completed_charges.aggregate(s=Sum("amount"))["s"] or Decimal("0.00")
        success_count = completed_charges.count()
        failed_count = Payment.objects.filter(status=PaymentStatus.FAILED).count()
        refunds_total = (
            Payment.objects.filter(transaction_type=TransactionType.REFUND, status=PaymentStatus.COMPLETED).aggregate(
                s=Sum("amount")
            )["s"]
            or Decimal("0.00")
        )
        overdue_total = (
            Invoice.objects.filter(status="overdue").aggregate(s=Sum("total_amount"))["s"] or Decimal("0.00")
        )

        # Plan distribution
        plan_dist = list(
            CompanySubscription.objects.filter(status=SubscriptionStatus.ACTIVE)
            .values("plan__name")
            .annotate(count=Count("id"))
            .order_by("-count")
        )

        # Revenue time series (current vs previous window)
        try:
            days = int(request.query_params.get("days", 30))
        except (TypeError, ValueError):
            days = 30
        days = max(7, min(days, 90))
        window_start = now - timedelta(days=days)
        prev_start = window_start - timedelta(days=days)

        curr_series_qs = (
            completed_charges.filter(created_at__gte=window_start)
            .annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(total=Sum("amount"))
            .order_by("day")
        )
        prev_series_qs = (
            completed_charges.filter(created_at__gte=prev_start, created_at__lt=window_start)
            .annotate(day=TruncDate("created_at"))
            .values("day")
            .annotate(total=Sum("amount"))
            .order_by("day")
        )
        curr_map = {r["day"].isoformat(): float(r["total"] or 0) for r in curr_series_qs if r["day"]}
        prev_map = {r["day"].isoformat(): float(r["total"] or 0) for r in prev_series_qs if r["day"]}
        time_series = []
        for i in range(days):
            d_curr = (window_start + timedelta(days=i + 1)).date().isoformat()
            d_prev = (prev_start + timedelta(days=i + 1)).date().isoformat()
            time_series.append(
                {
                    "date": d_curr,
                    "revenue": curr_map.get(d_curr, 0.0),
                    "previous_revenue": prev_map.get(d_prev, 0.0),
                }
            )

        # Live activity feed
        recent_activity = [
            {
                "id": p.id,
                "company_name": p.company.name if p.company else "Company",
                "transaction_type": p.transaction_type,
                "status": p.status,
                "amount": str(p.amount),
                "currency": p.currency,
                "failure_reason": p.failure_reason,
                "created_at": p.created_at.isoformat(),
            }
            for p in Payment.objects.select_related("company").order_by("-created_at")[:8]
        ]

        return Response(
            {
                "currency": get_default_currency(),
                "today_revenue": str(today_rev),
                "monthly_revenue": str(monthly_rev),
                "total_revenue": str(total_rev),
                "success_count": success_count,
                "failed_count": failed_count,
                "refunds_total": str(refunds_total),
                "outstanding_total": str(overdue_total),
                "plan_distribution": plan_dist,
                "time_series": time_series,
                "recent_activity": recent_activity,
            }
        )
