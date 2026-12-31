import re

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.utils.encoding import force_str
from django.utils.http import urlsafe_base64_decode
from rest_framework import serializers

from apps.companies.models import Company
from shared.constants.roles import Role
from shared.storage import resolve_public_file_url

from .models import User

REGISTRABLE_ROLES = [Role.CANDIDATE.value, Role.RECRUITER.value]  # super_admin is never self-registered

STRICT_EMAIL_RE = re.compile(
    r"^[A-Za-z0-9](?:[A-Za-z0-9_+-]*[A-Za-z0-9])?@"
    r"[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?"
    r"(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$"
)


def _validate_strict_email(value: str) -> str:
    if any(ch.isspace() for ch in value):
        raise serializers.ValidationError("Email address must not contain spaces.")
    cleaned = value.lower()
    local_part = cleaned.split("@", 1)[0] if "@" in cleaned else cleaned
    if "." in local_part:
        raise serializers.ValidationError("Email username (before @) must not contain periods.")
    if "'" in cleaned:
        raise serializers.ValidationError("Email address must not contain apostrophes.")
    if not STRICT_EMAIL_RE.match(cleaned):
        raise serializers.ValidationError(
            "Enter a valid email address (letters, numbers, '_', '+', '-' only before @; no spaces, periods, or apostrophes)."
        )
    return cleaned
FULL_NAME_RE = re.compile(r"^[A-Za-z][A-Za-z\s-]*$")
COMPANY_NAME_RE = re.compile(r"^[A-Za-z0-9][A-Za-z0-9\s&.,'()/-]*$")


def _validate_no_edge_or_double_spaces(value: str, label: str) -> str:
    if not value or not value.strip():
        raise serializers.ValidationError(f"{label} is required and cannot be blank.")
    if value != value.strip():
        raise serializers.ValidationError(f"{label} must not start or end with spaces.")
    if "  " in value or any(ch in ("\t", "\n", "\r") for ch in value):
        raise serializers.ValidationError(f"{label} must not contain consecutive spaces or tabs.")
    return value


class RegisterSerializer(serializers.Serializer):
    email = serializers.CharField(max_length=255, trim_whitespace=False)
    password = serializers.CharField(
        write_only=True, max_length=128, trim_whitespace=False, style={"input_type": "password"}
    )
    role = serializers.ChoiceField(choices=REGISTRABLE_ROLES)
    full_name = serializers.CharField(max_length=255, required=False, trim_whitespace=False)
    company_name = serializers.CharField(max_length=255, required=False, trim_whitespace=False)
    accept_terms = serializers.BooleanField()

    def validate_email(self, value):
        return _validate_strict_email(value)

    def validate_password(self, value):
        if any(ch.isspace() for ch in value):
            raise serializers.ValidationError("Password must not contain spaces.")
        return value

    def validate_full_name(self, value):
        _validate_no_edge_or_double_spaces(value, "Full name")
        if len(value) < 2:
            raise serializers.ValidationError("Full name must be at least 2 characters.")
        if not FULL_NAME_RE.match(value):
            raise serializers.ValidationError(
                "Full name can only contain letters, spaces, and hyphens."
            )
        return value

    def validate_company_name(self, value):
        _validate_no_edge_or_double_spaces(value, "Company name")
        if len(value) < 2:
            raise serializers.ValidationError("Company name must be at least 2 characters.")
        if not COMPANY_NAME_RE.match(value):
            raise serializers.ValidationError(
                "Company name contains unsupported special characters."
            )
        return value

    def validate_accept_terms(self, value):
        if value is not True:
            raise serializers.ValidationError("You must accept the terms and privacy policy.")
        return value

    def validate(self, attrs):
        role = attrs["role"]
        if role == Role.CANDIDATE and not attrs.get("full_name"):
            raise serializers.ValidationError({"full_name": "This field is required."})
        if role == Role.RECRUITER and not attrs.get("company_name"):
            raise serializers.ValidationError({"company_name": "This field is required."})
        try:
            validate_password(attrs["password"], user=User(email=attrs["email"], full_name=attrs.get("full_name", "")))
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})
        return attrs


class VerifyOtpSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=255)
    code = serializers.RegexField(r"^\d{6}$", error_messages={"invalid": "Enter the 6-digit code."})


class ResendOtpSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=255)


class UserSummarySerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ["id", "email", "full_name", "role", "is_email_verified"]


class LoginSerializer(serializers.Serializer):
    email = serializers.CharField(max_length=255, trim_whitespace=False)
    password = serializers.CharField(max_length=128, trim_whitespace=False, write_only=True)

    def validate_email(self, value):
        return _validate_strict_email(value)


class LogoutSerializer(serializers.Serializer):
    refresh = serializers.CharField()


class MeSerializer(serializers.ModelSerializer):
    """Everything the frontend needs after login. Recruiters also get their company's
    verification status, which decides which tabs are locked."""

    company = serializers.SerializerMethodField()
    profile_picture_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            "id", "email", "full_name", "role", "phone", "profile_picture_url",
            "is_email_verified", "last_login_at", "company",
        ]

    def get_profile_picture_url(self, user):
        return resolve_public_file_url(user.profile_picture_url)

    def get_company(self, user):
        if user.role != Role.RECRUITER:
            return None
        company = Company.objects.filter(admin_user=user).first()
        if company is None:
            return None
        is_completed = bool(
            company.name
            and company.description
            and company.industry_id
            and company.company_size
            and (company.city or company.headquarters_address)
        )
        return {
            "id": company.id,
            "name": company.name,
            "verification_status": company.verification_status,
            "is_profile_completed": is_completed,
        }


class PasswordResetRequestSerializer(serializers.Serializer):
    email = serializers.EmailField(max_length=255)


class PasswordResetConfirmSerializer(serializers.Serializer):
    uid = serializers.CharField(max_length=128)
    token = serializers.CharField(max_length=255)
    new_password = serializers.CharField(max_length=128, trim_whitespace=False, write_only=True)

    def validate(self, attrs):
        user = None
        try:
            user_id = force_str(urlsafe_base64_decode(attrs["uid"]))
            user = User.objects.filter(pk=user_id).first()
        except Exception:
            pass

        try:
            validate_password(attrs["new_password"], user=user)
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})
        return attrs


class GoogleLoginSerializer(serializers.Serializer):
    id_token = serializers.CharField(max_length=4096, write_only=True)
    accept_terms = serializers.BooleanField(required=False, default=False)
