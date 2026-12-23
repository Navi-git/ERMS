from decimal import Decimal
from django.db import migrations


def seed_plans_and_addons(apps, schema_editor):
    SubscriptionPlan = apps.get_model("billing", "SubscriptionPlan")
    AddOn = apps.get_model("billing", "AddOn")

    if not SubscriptionPlan.objects.exists():
        plans = [
            {
                "name": "Free",
                "description": "Basic platform access for evaluation and small teams.",
                "monthly_price": Decimal("0.00"),
                "annual_price": Decimal("0.00"),
                "currency": "INR",
                "discount_percent": Decimal("0.00"),
                "icon": "sparkles",
                "max_job_postings": 2,
                "max_active_jobs": 2,
                "max_resume_scans": 25,
                "max_interviews_per_day": 2,
                "chat_enabled": True,
                "interview_scheduling_enabled": True,
                "company_profile_verification": True,
                "priority_support": False,
                "advanced_ats_enabled": False,
                "analytics_enabled": False,
                "display_order": 0,
                "is_popular": False,
                "is_custom": False,
                "is_default_free": True,
                "is_active": True,
            },
            {
                "name": "Starter",
                "description": "For small teams building their first hiring pipeline.",
                "monthly_price": Decimal("3999.00"),
                "annual_price": Decimal("38390.00"),
                "currency": "INR",
                "discount_percent": Decimal("20.00"),
                "icon": "briefcase",
                "max_job_postings": 10,
                "max_active_jobs": 5,
                "max_resume_scans": 250,
                "max_interviews_per_day": 5,
                "chat_enabled": True,
                "interview_scheduling_enabled": True,
                "company_profile_verification": True,
                "priority_support": False,
                "advanced_ats_enabled": False,
                "analytics_enabled": True,
                "display_order": 1,
                "is_popular": False,
                "is_custom": False,
                "is_default_free": False,
                "is_active": True,
            },
            {
                "name": "Professional",
                "description": "For growing companies actively scaling recruitment.",
                "monthly_price": Decimal("11999.00"),
                "annual_price": Decimal("115190.00"),
                "currency": "INR",
                "discount_percent": Decimal("20.00"),
                "icon": "rocket",
                "max_job_postings": 50,
                "max_active_jobs": None,
                "max_resume_scans": 1000,
                "max_interviews_per_day": 20,
                "chat_enabled": True,
                "interview_scheduling_enabled": True,
                "company_profile_verification": True,
                "priority_support": True,
                "advanced_ats_enabled": True,
                "analytics_enabled": True,
                "display_order": 2,
                "is_popular": True,
                "is_custom": False,
                "is_default_free": False,
                "is_active": True,
            },
            {
                "name": "Enterprise",
                "description": "For large organizations requiring custom compliance and SLAs.",
                "monthly_price": Decimal("29999.00"),
                "annual_price": Decimal("287990.00"),
                "currency": "INR",
                "discount_percent": Decimal("20.00"),
                "icon": "building",
                "max_job_postings": None,
                "max_active_jobs": None,
                "max_resume_scans": None,
                "max_interviews_per_day": None,
                "chat_enabled": True,
                "interview_scheduling_enabled": True,
                "company_profile_verification": True,
                "priority_support": True,
                "advanced_ats_enabled": True,
                "analytics_enabled": True,
                "display_order": 3,
                "is_popular": False,
                "is_custom": True,
                "is_default_free": False,
                "is_active": True,
            },
        ]
        for p in plans:
            SubscriptionPlan.objects.create(**p)

    if not AddOn.objects.exists():
        AddOn.objects.create(
            name="Extra Active Job Slot",
            description="Add 1 extra concurrent active job posting slot to your current plan.",
            price=Decimal("499.00"),
            currency="INR",
            billing_period="monthly",
            is_active=True,
        )
        AddOn.objects.create(
            name="Dedicated Account Manager",
            description="24/7 priority SLA & dedicated hiring success manager.",
            price=Decimal("4999.00"),
            currency="INR",
            billing_period="monthly",
            is_active=True,
        )


def unseed_plans_and_addons(apps, schema_editor):
    pass


class Migration(migrations.Migration):
    dependencies = [
        ("billing", "0001_initial"),
    ]

    operations = [
        migrations.RunPython(seed_plans_and_addons, unseed_plans_and_addons),
    ]
