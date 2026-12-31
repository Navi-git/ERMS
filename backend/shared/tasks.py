import base64
import logging
from celery import shared_task
from django.core.mail import EmailMultiAlternatives, send_mail

logger = logging.getLogger(__name__)


def encode_email_attachment(filename: str, content: bytes | str, mimetype: str = "application/octet-stream") -> dict:
    """Serialize an email attachment into a JSON-safe dict for Celery."""
    raw_bytes = content.encode("utf-8") if isinstance(content, str) else content
    return {
        "filename": filename,
        "content_b64": base64.b64encode(raw_bytes).decode("ascii"),
        "mimetype": mimetype,
    }


@shared_task(bind=True, max_retries=3, default_retry_delay=30)
def send_email_task(self, subject, message, from_email, recipient_list, html_message=None, attachments=None):
    try:
        if attachments:
            msg = EmailMultiAlternatives(subject, message, from_email, recipient_list)
            if html_message:
                msg.attach_alternative(html_message, "text/html")
            for item in attachments:
                if isinstance(item, dict):
                    content = base64.b64decode(item["content_b64"])
                    msg.attach(item["filename"], content, item.get("mimetype", "application/octet-stream"))
                else:
                    filename, content, mimetype = item
                    msg.attach(filename, content, mimetype)
            msg.send(fail_silently=False)
        else:
            send_mail(
                subject=subject,
                message=message,
                from_email=from_email,
                recipient_list=recipient_list,
                html_message=html_message,
                fail_silently=False,
            )
    except Exception as exc:
        logger.warning("Email send failed (%s), retrying...", exc)
        raise self.retry(exc=exc)
