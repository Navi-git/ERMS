from django.core.cache import cache
from django.db import connection
from rest_framework.decorators import api_view, authentication_classes, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response


@api_view(["GET"])
@authentication_classes([])
@permission_classes([AllowAny])
def health_check(request):
    """Lightweight readiness probe verifying database and cache connectivity."""
    checks = {"database": "ok", "cache": "ok"}
    healthy = True

    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
            cursor.fetchone()
    except Exception:
        checks["database"] = "error"
        healthy = False

    try:
        cache.set("health:ping", "1", timeout=5)
        if cache.get("health:ping") != "1":
            raise RuntimeError("cache read mismatch")
    except Exception:
        checks["cache"] = "error"
        healthy = False

    return Response(
        {"status": "ok" if healthy else "degraded", "checks": checks},
        status=200 if healthy else 503,
    )
