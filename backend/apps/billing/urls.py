from django.urls import path
from .views import GatewayWebhookView, PublicAddOnListView, PublicPlanListView

urlpatterns = [
    path("plans/", PublicPlanListView.as_view(), name="billing-public-plans"),
    path("addons/", PublicAddOnListView.as_view(), name="billing-public-addons"),
    path("webhooks/<str:gateway>/", GatewayWebhookView.as_view(), name="billing-gateway-webhook"),
]
