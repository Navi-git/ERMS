import pytest
from rest_framework.test import APIClient


@pytest.fixture(autouse=True)
def _isolated_cache(settings, tmp_path):
    """Tests never touch Redis or S3: use local-memory cache and temp filesystem storage."""
    settings.CACHES = {
        "default": {"BACKEND": "django.core.cache.backends.locmem.LocMemCache", "LOCATION": "erms-tests"}
    }
    settings.CHANNEL_LAYERS = {
        "default": {"BACKEND": "channels.layers.InMemoryChannelLayer"}
    }
    media_dir = tmp_path / "media"
    private_dir = tmp_path / "private"
    media_dir.mkdir(parents=True, exist_ok=True)
    private_dir.mkdir(parents=True, exist_ok=True)
    settings.USE_S3 = False
    settings.MEDIA_ROOT = media_dir
    settings.PRIVATE_STORAGE_ROOT = private_dir
    settings.STORAGES = {
        "default": {
            "BACKEND": "django.core.files.storage.FileSystemStorage",
            "OPTIONS": {"location": str(media_dir), "base_url": settings.MEDIA_URL},
        },
        "private": {
            "BACKEND": "django.core.files.storage.FileSystemStorage",
            "OPTIONS": {"location": str(private_dir)},
        },
        "staticfiles": {
            "BACKEND": "django.contrib.staticfiles.storage.StaticFilesStorage",
        },
    }
    from django.core.cache import cache

    cache.clear()
    yield
    cache.clear()


@pytest.fixture
def api():
    return APIClient()
