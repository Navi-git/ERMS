from urllib.parse import urlparse
from django.conf import settings
from django.core.files.storage import default_storage, storages


def get_private_storage():
    """Return the configured private file storage backend (local or S3)."""
    return storages["private"]


def save_public_file(rel_path: str, file_obj) -> tuple[str, str]:
    """Save a file to default (public/media) storage and return (saved_path, url)."""
    saved_path = default_storage.save(rel_path, file_obj)
    return saved_path, default_storage.url(saved_path)


def extract_storage_key(url_or_path: str) -> str:
    """
    Extract the storage-relative key from a local MEDIA_URL path, an S3 URL
    (with or without query string), or an already-relative key.
    """
    if not url_or_path:
        return ""

    raw = url_or_path.strip()
    media_prefix = (settings.MEDIA_URL or "/media/").rstrip("/") + "/"

    if raw.startswith("http://") or raw.startswith("https://"):
        parsed = urlparse(raw)
        path = parsed.path.lstrip("/")
        if path.startswith("media/"):
            return path[len("media/"):]
        return path

    if raw.startswith(media_prefix):
        return raw[len(media_prefix):].lstrip("/")

    return raw.lstrip("/")


def delete_public_file_by_url(url_or_path: str) -> None:
    """Best-effort deletion of a file from default storage given its URL or key."""
    key = extract_storage_key(url_or_path)
    if not key:
        return
    try:
        if default_storage.exists(key):
            default_storage.delete(key)
    except Exception:
        pass
