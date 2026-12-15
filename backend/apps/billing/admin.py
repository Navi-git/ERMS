from django.contrib import admin
from .models import (
    AddOn,
    CompanySubscription,
    Invoice,
    Payment,
    PaymentMethod,
    SubscriptionAddOn,
    SubscriptionPlan,
)

admin.site.register(SubscriptionPlan)
admin.site.register(CompanySubscription)
admin.site.register(AddOn)
admin.site.register(SubscriptionAddOn)
admin.site.register(PaymentMethod)
admin.site.register(Invoice)
admin.site.register(Payment)
