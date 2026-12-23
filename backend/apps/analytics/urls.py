from django.urls import path

from apps.analytics.views import (
    AdminAnalyticsView,
    AdminDashboardView,
    CandidateDashboardView,
    CompanyAnalyticsView,
    CompanyDashboardView,
    CompanyTimelineView,
)

urlpatterns = [
    path("candidate/dashboard/", CandidateDashboardView.as_view(), name="analytics-candidate-dashboard"),
    path("company/dashboard/", CompanyDashboardView.as_view(), name="analytics-company-dashboard"),
    path("company/timeline/", CompanyTimelineView.as_view(), name="analytics-company-timeline"),
    path("company/analytics/", CompanyAnalyticsView.as_view(), name="analytics-company-analytics"),
    path("admin/dashboard/", AdminDashboardView.as_view(), name="analytics-admin-dashboard"),
    path("admin/analytics/", AdminAnalyticsView.as_view(), name="analytics-admin-analytics"),
]
