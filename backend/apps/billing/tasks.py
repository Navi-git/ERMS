from celery import shared_task
from apps.billing.services import process_subscription_lifecycle


@shared_task
def run_subscription_lifecycle_task():
    return process_subscription_lifecycle()