from django.urls import path

from apps.moderation.views import (
    AuthenticatedHelpQuestionCreateView,
    AuthenticatedMyHelpQuestionsView,
    PublicHelpFaqListView,
    PublicHelpFaqVoteView,
    PublicReportCreateView,
    PublicSettingsView,
)

urlpatterns = [
    path("reports/", PublicReportCreateView.as_view(), name="public-report-create"),
    path("settings/public/", PublicSettingsView.as_view(), name="public-settings"),
    path("help/faqs/", PublicHelpFaqListView.as_view(), name="help-faq-list"),
    path("help/faqs/<int:pk>/vote/", PublicHelpFaqVoteView.as_view(), name="help-faq-vote"),
    path("help/questions/", AuthenticatedHelpQuestionCreateView.as_view(), name="help-question-create"),
    path("help/questions/mine/", AuthenticatedMyHelpQuestionsView.as_view(), name="help-question-mine"),
]
