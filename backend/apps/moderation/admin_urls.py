from django.urls import path

from apps.moderation.views import (
    AdminAuditLogDetailView,
    AdminAuditLogExportView,
    AdminAuditLogListView,
    AdminEntityNotesView,
    AdminGeneralSettingsView,
    AdminHelpFaqDetailView,
    AdminHelpFaqListCreateView,
    AdminHelpQuestionConvertView,
    AdminHelpQuestionDismissView,
    AdminHelpQuestionListView,
    AdminReportActivityCreateView,
    AdminReportAssignView,
    AdminReportDetailView,
    AdminReportListView,
    AdminReportResolveView,
)

urlpatterns = [
    # Reports & Moderation
    path("reports/", AdminReportListView.as_view(), name="admin-report-list"),
    path("reports/<int:pk>/", AdminReportDetailView.as_view(), name="admin-report-detail"),
    path("reports/<int:pk>/assign/", AdminReportAssignView.as_view(), name="admin-report-assign"),
    path("reports/<int:pk>/activities/", AdminReportActivityCreateView.as_view(), name="admin-report-activity-create"),
    path("reports/<int:pk>/resolve/", AdminReportResolveView.as_view(), name="admin-report-resolve"),
    # Entity Notes
    path("entity-notes/", AdminEntityNotesView.as_view(), name="admin-entity-notes"),
    # Audit Logs (Read-only / Append-only)
    path("audit-logs/", AdminAuditLogListView.as_view(), name="admin-audit-log-list"),
    path("audit-logs/export/", AdminAuditLogExportView.as_view(), name="admin-audit-log-export"),
    path("audit-logs/<int:pk>/", AdminAuditLogDetailView.as_view(), name="admin-audit-log-detail"),
    # System Settings
    path("settings/general/", AdminGeneralSettingsView.as_view(), name="admin-settings-general"),
    # Help Center CMS
    path("help/faqs/", AdminHelpFaqListCreateView.as_view(), name="admin-help-faq-list"),
    path("help/faqs/<int:pk>/", AdminHelpFaqDetailView.as_view(), name="admin-help-faq-detail"),
    path("help/questions/", AdminHelpQuestionListView.as_view(), name="admin-help-question-list"),
    path("help/questions/<int:pk>/convert/", AdminHelpQuestionConvertView.as_view(), name="admin-help-question-convert"),
    path("help/questions/<int:pk>/dismiss/", AdminHelpQuestionDismissView.as_view(), name="admin-help-question-dismiss"),
]
