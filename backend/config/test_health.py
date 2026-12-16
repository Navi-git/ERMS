import pytest


@pytest.mark.django_db
def test_health_check_ok(api):
    res = api.get("/api/v1/health/")
    assert res.status_code == 200
    assert res.data["status"] == "ok"
    assert res.data["checks"] == {"database": "ok", "cache": "ok"}
