from rest_framework import status
from rest_framework.permissions import BasePermission, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.analytics import services
from shared.constants.roles import Role


class IsCandidateRole(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == Role.CANDIDATE)


class IsRecruiterRole(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == Role.RECRUITER)


class IsSuperAdminRole(BasePermission):
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == Role.SUPER_ADMIN)


class CandidateDashboardView(APIView):
    """GET /api/v1/analytics/candidate/dashboard/"""

    permission_classes = [IsAuthenticated, IsCandidateRole]

    def get(self, request):
        data = services.get_candidate_dashboard(request.user)
        return Response(data, status=status.HTTP_200_OK)


class CompanyDashboardView(APIView):
    """GET /api/v1/analytics/company/dashboard/"""

    permission_classes = [IsAuthenticated, IsRecruiterRole]

    def get(self, request):
        data = services.get_company_dashboard(request.user)
        return Response(data, status=status.HTTP_200_OK)


class CompanyTimelineView(APIView):
    """GET /api/v1/analytics/company/timeline/?date=YYYY-MM-DD&feed_page=1&feed_page_size=6"""

    permission_classes = [IsAuthenticated, IsRecruiterRole]

    def get(self, request):
        date_str = request.query_params.get("date")
        try:
            feed_page = int(request.query_params.get("feed_page", 1))
        except (TypeError, ValueError):
            feed_page = 1
        try:
            feed_page_size = int(request.query_params.get("feed_page_size", 6))
        except (TypeError, ValueError):
            feed_page_size = 6
        data = services.get_company_timeline(
            request.user,
            date_str=date_str,
            feed_page=feed_page,
            feed_page_size=feed_page_size,
        )
        return Response(data, status=status.HTTP_200_OK)


class CompanyAnalyticsView(APIView):
    """GET /api/v1/analytics/company/analytics/?range=30d&department_id=..."""

    permission_classes = [IsAuthenticated, IsRecruiterRole]

    def get(self, request):
        range_key = request.query_params.get("range", "30d")
        start_str = request.query_params.get("start")
        end_str = request.query_params.get("end")
        dept_raw = request.query_params.get("department_id")
        dept_id = int(dept_raw) if dept_raw and dept_raw.isdigit() else None
        data = services.get_company_analytics(
            request.user,
            range_key=range_key,
            start_str=start_str,
            end_str=end_str,
            department_id=dept_id,
        )
        return Response(data, status=status.HTTP_200_OK)


class AdminDashboardView(APIView):
    """GET /api/v1/analytics/admin/dashboard/"""

    permission_classes = [IsAuthenticated, IsSuperAdminRole]

    def get(self, request):
        data = services.get_admin_dashboard(request.user)
        return Response(data, status=status.HTTP_200_OK)


class AdminAnalyticsView(APIView):
    """GET /api/v1/analytics/admin/analytics/?range=30d"""

    permission_classes = [IsAuthenticated, IsSuperAdminRole]

    def get(self, request):
        range_key = request.query_params.get("range", "30d")
        start_str = request.query_params.get("start")
        end_str = request.query_params.get("end")
        data = services.get_admin_analytics(
            request.user,
            range_key=range_key,
            start_str=start_str,
            end_str=end_str,
        )
        return Response(data, status=status.HTTP_200_OK)
