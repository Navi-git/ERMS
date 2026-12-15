from django.urls import path
from .views import (
    AdminCompanySubscriptionDetailView,
    AdminInvoiceListView,
    AdminInvoicePdfView,
    AdminPaymentListView,
    AdminPaymentRefundView,
    AdminPlanDetailView,
    AdminPlanListCreateView,
    AdminRevenueSummaryView,
    AdminSubscriptionListView,
)

urlpatterns = [
    path("plans/", AdminPlanListCreateView.as_view(), name="admin-billing-plans"),
    path("plans/<int:plan_id>/", AdminPlanDetailView.as_view(), name="admin-billing-plan-detail"),
    path("subscriptions/", AdminSubscriptionListView.as_view(), name="admin-billing-subscriptions"),
    path(
        "subscriptions/companies/<int:company_id>/",
        AdminCompanySubscriptionDetailView.as_view(),
        name="admin-company-subscription-detail",
    ),
    path("payments/", AdminPaymentListView.as_view(), name="admin-billing-payments"),
    path("payments/<int:payment_id>/refund/", AdminPaymentRefundView.as_view(), name="admin-billing-payment-refund"),
    path("invoices/", AdminInvoiceListView.as_view(), name="admin-billing-invoices"),
    path("invoices/<int:invoice_id>/pdf/", AdminInvoicePdfView.as_view(), name="admin-billing-invoice-pdf"),
    path("revenue/summary/", AdminRevenueSummaryView.as_view(), name="admin-billing-revenue-summary"),
]
