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


def is_our_s3_url(url_or_path: str) -> bool:
    """Return True if url_or_path points to this project's configured S3 bucket."""
    if not url_or_path:
        return False
    raw = url_or_path.strip()
    if not (raw.startswith("http://") or raw.startswith("https://")):
        return False
    bucket = getattr(settings, "AWS_STORAGE_BUCKET_NAME", "")
    custom_domain = getattr(settings, "AWS_S3_CUSTOM_DOMAIN", "")
    parsed = urlparse(raw)
    host = (parsed.netloc or "").lower()
    if custom_domain and host == custom_domain.lower():
        return True
    if bucket and (
        host.startswith(f"{bucket.lower()}.s3")
        or (host.startswith("s3") and parsed.path.lstrip("/").startswith(f"{bucket.lower()}/"))
    ):
        return True
    return False


def resolve_public_file_url(url_or_path: str | None) -> str | None:
    """Return a fresh, usable URL for a stored public media path or S3 URL.

    When USE_S3=True and querystring auth is enabled, stored presigned URLs expire
    after AWS_QUERYSTRING_EXPIRE seconds. Re-signing the extracted storage key on
    read keeps avatars/media working indefinitely while leaving external URLs
    (e.g. Google OAuth avatars) untouched.
    """
    if not url_or_path:
        return url_or_path

    if not getattr(settings, "USE_S3", False):
        return url_or_path

    raw = url_or_path.strip()
    if raw.startswith("/media/") or is_our_s3_url(raw):
        key = extract_storage_key(raw)
        if key:
            return default_storage.url(key)

    return url_or_path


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
