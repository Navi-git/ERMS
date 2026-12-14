import os
from django.conf import settings
from django.core.files import File
from django.core.files.storage import default_storage
from django.core.management.base import BaseCommand

from apps.accounts.models import User
from apps.candidates.models import Resume
from apps.companies.models import Company, CompanyVerificationDocument
from apps.offers.models import Offer, OfferAttachment
from shared.storage import extract_storage_key, get_private_storage


class Command(BaseCommand):
    help = "Migrate existing local media/ and storage/private/ files to S3 and update DB references."

    def handle(self, *args, **options):
        if not getattr(settings, "USE_S3", False):
            self.stderr.write(self.style.ERROR("USE_S3 is False. Set USE_S3=True in .env before migrating."))
            return

        private_storage = get_private_storage()

        # 1. Upload public media files
        media_root = str(settings.MEDIA_ROOT)
        pub_uploaded = 0
        pub_skipped = 0
        if os.path.isdir(media_root):
            for root, _, files in os.walk(media_root):
                for fname in files:
                    if fname == ".gitkeep":
                        continue
                    full_path = os.path.join(root, fname)
                    rel_key = os.path.relpath(full_path, media_root).replace("\\", "/")
                    if default_storage.exists(rel_key):
                        pub_skipped += 1
                        continue
                    with open(full_path, "rb") as f:
                        default_storage.save(rel_key, File(f))
                    pub_uploaded += 1
        self.stdout.write(self.style.SUCCESS(f"Public media: uploaded={pub_uploaded}, already_in_s3={pub_skipped}"))

        # 2. Upload private storage files
        private_root = str(settings.PRIVATE_STORAGE_ROOT)
        priv_uploaded = 0
        priv_skipped = 0
        if os.path.isdir(private_root):
            for root, _, files in os.walk(private_root):
                for fname in files:
                    if fname == ".gitkeep":
                        continue
                    full_path = os.path.join(root, fname)
                    rel_key = os.path.relpath(full_path, private_root).replace("\\", "/")
                    if private_storage.exists(rel_key):
                        priv_skipped += 1
                        continue
                    with open(full_path, "rb") as f:
                        private_storage.save(rel_key, File(f))
                    priv_uploaded += 1
        self.stdout.write(self.style.SUCCESS(f"Private files: uploaded={priv_uploaded}, already_in_s3={priv_skipped}"))

        # 3. Update DB URLs for public media fields
        updated_urls = 0
        for user in User.objects.exclude(profile_picture_url__isnull=True).exclude(profile_picture_url=""):
            if user.profile_picture_url.startswith("/media/"):
                key = extract_storage_key(user.profile_picture_url)
                user.profile_picture_url = default_storage.url(key)
                user.save(update_fields=["profile_picture_url"])
                updated_urls += 1

        for comp in Company.objects.all():
            changed = []
            if comp.logo_url and comp.logo_url.startswith("/media/"):
                comp.logo_url = default_storage.url(extract_storage_key(comp.logo_url))
                changed.append("logo_url")
            if comp.cover_image_url and comp.cover_image_url.startswith("/media/"):
                comp.cover_image_url = default_storage.url(extract_storage_key(comp.cover_image_url))
                changed.append("cover_image_url")
            if changed:
                comp.save(update_fields=changed)
                updated_urls += len(changed)

        for offer in Offer.objects.exclude(offer_document_url__isnull=True).exclude(offer_document_url=""):
            if offer.offer_document_url.startswith("/media/"):
                offer.offer_document_url = default_storage.url(extract_storage_key(offer.offer_document_url))
                offer.save(update_fields=["offer_document_url"])
                updated_urls += 1

        for att in OfferAttachment.objects.exclude(file_url__isnull=True).exclude(file_url=""):
            if att.file_url.startswith("/media/"):
                att.file_url = default_storage.url(extract_storage_key(att.file_url))
                att.save(update_fields=["file_url"])
                updated_urls += 1

        # 4. Normalize Resume.file_path (strip legacy storage/private/ prefix)
        updated_resumes = 0
        for resume in Resume.objects.all():
            norm = (resume.file_path or "").replace("\\", "/")
            if norm.startswith("storage/private/"):
                resume.file_path = norm[len("storage/private/"):]
                resume.save(update_fields=["file_path"])
                updated_resumes += 1

        # 5. Normalize CompanyVerificationDocument.file_url
        updated_docs = 0
        for doc in CompanyVerificationDocument.objects.select_related("verification").all():
            if doc.file_url and "/" not in doc.file_url:
                doc.file_url = f"compliance_documents/company_{doc.verification.company_id}/{doc.file_url}"
                doc.save(update_fields=["file_url"])
                updated_docs += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"DB updated: public_urls={updated_urls}, resumes={updated_resumes}, compliance_docs={updated_docs}"
            )
        )
