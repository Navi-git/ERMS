import pytest
from django.core import mail
from django.urls import reverse

from apps.accounts import services
from apps.accounts.models import OtpVerification, User, UserSecurity
from apps.companies.models import Company
from shared.constants.auth import OtpPurpose

pytestmark = pytest.mark.django_db
PASSWORD = "S3cure-Pass!9"


def candidate(**over):
    data = {"email": "jane@example.com", "password": PASSWORD, "role": "candidate",
            "full_name": "Jane Doe", "accept_terms": True}
    data.update(over)
    return data


def recruiter(**over):
    data = {"email": "hr@acme.com", "password": PASSWORD, "role": "recruiter",
            "company_name": "Acme Corp", "accept_terms": True}
    data.update(over)
    return data


def post(api, payload):
    return api.post(reverse("accounts:register"), payload, format="json")


class TestCandidateRegistration:
    def test_success_stages_pending_and_sends_otp_without_creating_user(self, api):
        r = post(api, candidate(email="Jane@Example.com"))
        assert r.status_code == 201
        assert r.data["user"]["email"] == "jane@example.com"

        # User is NOT created in database yet
        assert not User.objects.filter(email="jane@example.com").exists()
        assert not UserSecurity.objects.exists()
        assert not Company.objects.exists()

        otp = OtpVerification.objects.get(destination="jane@example.com")
        assert otp.purpose == OtpPurpose.EMAIL_VERIFICATION
        assert len(otp.otp_code) == 6 and otp.otp_code.isdigit()
        assert otp.verified_at is None and otp.expires_at > otp.created_at
        assert len(mail.outbox) == 1 and otp.otp_code in mail.outbox[0].body

        # Verify OTP now creates user atomically
        user = services.verify_email_otp(email="jane@example.com", code=otp.otp_code)
        assert user.role == "candidate" and user.full_name == "Jane Doe"
        assert user.is_email_verified is True
        assert user.password != PASSWORD and user.check_password(PASSWORD)
        assert user.terms_accepted_at and user.terms_version == "1.0"
        assert user.privacy_accepted_at and user.privacy_version == "1.0"
        assert UserSecurity.objects.filter(user=user).exists()
        assert not Company.objects.exists()

    def test_full_name_required_for_candidate(self, api):
        payload = candidate()
        payload.pop("full_name")
        r = post(api, payload)
        assert r.status_code == 400 and "full_name" in r.data
        assert not User.objects.exists()


class TestRecruiterRegistration:
    def test_success_creates_company_only_after_otp_verification(self, api):
        r = post(api, recruiter())
        assert r.status_code == 201
        # Neither user nor company exists yet
        assert not User.objects.filter(email="hr@acme.com").exists()
        assert not Company.objects.exists()

        otp = OtpVerification.objects.get(destination="hr@acme.com")
        user = services.verify_email_otp(email="hr@acme.com", code=otp.otp_code)
        assert user.role == "recruiter" and user.full_name == "Acme Corp"
        company = Company.objects.get()
        assert company.name == "Acme Corp" and company.admin_user == user
        assert company.verification_status == "DRAFT"

    def test_explicit_full_name_is_kept(self, api):
        post(api, recruiter(full_name="Priya Nair"))
        otp = OtpVerification.objects.get(destination="hr@acme.com")
        user = services.verify_email_otp(email="hr@acme.com", code=otp.otp_code)
        assert user.full_name == "Priya Nair"

    def test_company_name_required(self, api):
        payload = recruiter()
        payload.pop("company_name")
        r = post(api, payload)
        assert r.status_code == 400 and "company_name" in r.data
        assert not User.objects.exists() and not Company.objects.exists()


class TestValidation:
    def test_super_admin_cannot_self_register(self, api):
        r = post(api, candidate(role="super_admin"))
        assert r.status_code == 400 and "role" in r.data
        assert not User.objects.exists()

    def test_terms_must_be_accepted(self, api):
        r = post(api, candidate(accept_terms=False))
        assert r.status_code == 400 and "accept_terms" in r.data

    def test_weak_password_rejected(self, api):
        r = post(api, candidate(password="12345678"))
        assert r.status_code == 400 and "password" in r.data

    def test_invalid_email_rejected(self, api):
        assert post(api, candidate(email="not-an-email")).status_code == 400
        assert post(api, candidate(email=" jane@example.com")).status_code == 400
        assert post(api, candidate(email="jane doe@example.com")).status_code == 400
        assert post(api, candidate(email="jane..doe@example.com")).status_code == 400
        assert post(api, candidate(email="jane!#$@example.com")).status_code == 400
        assert post(api, candidate(email="jane@localhost")).status_code == 400

    def test_space_and_special_char_validation_for_all_fields(self, api):
        assert post(api, candidate(password="S3cure Pass!9")).status_code == 400
        assert post(api, candidate(full_name=" Jane Doe")).status_code == 400
        assert post(api, candidate(full_name="Jane  Doe")).status_code == 400
        assert post(api, candidate(full_name="Jane@123")).status_code == 400
        assert post(api, recruiter(company_name=" Acme Corp")).status_code == 400
        assert post(api, recruiter(company_name="Acme  Corp")).status_code == 400
        assert post(api, recruiter(company_name="<script>Acme</script>")).status_code == 400


class TestDuplicates:
    def test_verified_email_is_rejected(self, api):
        post(api, candidate())
        otp = OtpVerification.objects.get(destination="jane@example.com")
        services.verify_email_otp(email="jane@example.com", code=otp.otp_code)
        r = post(api, candidate(email="JANE@example.com"))
        assert r.status_code == 409 and r.data["code"] == "email_already_registered"
        assert User.objects.count() == 1

    def test_unverified_re_registration_refreshes_pending_without_conflict(self, api):
        from django.core.cache import cache

        post(api, candidate())
        assert not User.objects.exists()
        cache.delete("otp:cooldown:email_verification:jane@example.com")
        r = post(api, candidate())
        assert r.status_code == 201
        assert not User.objects.exists()


class TestAtomicity:
    def test_email_failure_rolls_everything_back(self, monkeypatch):
        def boom(*args, **kwargs):
            raise OSError("smtp down")

        monkeypatch.setattr(services.send_email_task, "delay", boom)
        with pytest.raises(OSError):
            services.register_user(email="x@y.com", password=PASSWORD, role="recruiter", company_name="Acme")
        assert not User.objects.exists()
        assert not Company.objects.exists()
        assert not UserSecurity.objects.exists()
        assert not OtpVerification.objects.exists()
