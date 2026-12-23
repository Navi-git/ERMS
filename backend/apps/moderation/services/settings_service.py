import os
from django.db import transaction
from django.utils import timezone

from apps.accounts.audit import record_audit_log
from apps.moderation.models import SystemSetting
from shared.exceptions.api import ApiError
from shared.storage import resolve_public_file_url, save_public_file

DEFAULT_GENERAL_SETTINGS = {
    "platform_name": "TalentBridge",
    "contact_email": "admin@talentbridge.com",
    "brand_logo_url": "",
    "default_timezone": "UTC",
    "system_language": "en-US",
}

ALLOWED_LOGO_EXTENSIONS = {".png", ".jpg", ".jpeg", ".webp"}
ALLOWED_LOGO_MIME_TYPES = {"image/png", "image/jpeg", "image/webp"}
MAX_LOGO_SIZE_BYTES = 2 * 1024 * 1024  # 2 MB


def get_general_settings() -> dict:
    stored = {
        row.key: row.value
        for row in SystemSetting.objects.filter(category="general")
    }
    result = {
        key: stored.get(key, default_val)
        for key, default_val in DEFAULT_GENERAL_SETTINGS.items()
    }
    if result.get("brand_logo_url"):
        result["brand_logo_url"] = resolve_public_file_url(result["brand_logo_url"]) or ""
    return result


def get_public_settings() -> dict:
    general = get_general_settings()
    return {
        "platform_name": general["platform_name"],
        "contact_email": general["contact_email"],
        "brand_logo_url": general["brand_logo_url"],
        "default_timezone": general["default_timezone"],
        "system_language": general["system_language"],
    }


def _validate_logo_file(logo_file):
    if not logo_file:
        return
    if logo_file.size > MAX_LOGO_SIZE_BYTES:
        raise ApiError("file_too_large", "Brand logo must be 2MB or smaller.", 400)
    ext = os.path.splitext(logo_file.name or "")[1].lower()
    content_type = getattr(logo_file, "content_type", "") or ""
    if ext == ".svg" or "svg" in content_type.lower():
        raise ApiError("svg_not_allowed", "SVG logos are not permitted for security reasons. Use PNG, JPG, or WebP.", 400)
    if ext not in ALLOWED_LOGO_EXTENSIONS and content_type not in ALLOWED_LOGO_MIME_TYPES:
        raise ApiError("invalid_file_type", "Only PNG, JPG, and WebP logos are allowed.", 400)


def update_general_settings(*, admin_user, data: dict, logo_file=None, request=None) -> dict:
    _validate_logo_file(logo_file)

    old_values = get_general_settings()
    updates = {}

    for field in ("platform_name", "contact_email", "default_timezone", "system_language"):
        if field in data and data[field] is not None:
            val = str(data[field]).strip()
            if val:
                updates[field] = val

    if logo_file:
        safe_name = os.path.basename(logo_file.name or "logo.png")
        rel_path = f"moderation/branding/{timezone.now().strftime('%Y%m%d%H%M%S')}_{safe_name}"
        _, logo_url = save_public_file(rel_path, logo_file)
        updates["brand_logo_url"] = logo_url
    elif data.get("remove_logo") in (True, "true", "True", "1"):
        updates["brand_logo_url"] = ""

    with transaction.atomic():
        for key, value in updates.items():
            SystemSetting.objects.update_or_create(
                key=key,
                defaults={
                    "value": value,
                    "category": "general",
                    "is_public": True,
                    "updated_by": admin_user,
                },
            )

        new_values = get_general_settings()
        if updates:
            record_audit_log(
                actor=admin_user,
                action="system_settings_updated",
                entity_type="system_setting",
                old_values=old_values,
                new_values=new_values,
                request=request,
            )

    return new_values
