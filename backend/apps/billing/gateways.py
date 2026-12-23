import uuid
from decimal import Decimal
import stripe
from django.conf import settings

from shared.exceptions.api import ApiError


class GatewayResult:
    def __init__(
        self,
        gateway: str,
        gateway_transaction_id: str,
        checkout_url: str | None = None,
        client_secret: str | None = None,
        requires_redirect: bool = False,
        raw: dict | None = None,
    ):
        self.gateway = gateway
        self.gateway_transaction_id = gateway_transaction_id
        self.checkout_url = checkout_url
        self.client_secret = client_secret
        self.requires_redirect = requires_redirect
        self.raw = raw or {}


class BasePaymentGateway:
    name = "base"

    def create_checkout(
        self,
        *,
        payment_id: int,
        amount: Decimal,
        currency: str,
        description: str,
        customer_email: str,
        success_url: str,
        cancel_url: str,
        metadata: dict,
    ) -> GatewayResult:
        raise NotImplementedError

    def refund_payment(self, *, gateway_transaction_id: str, amount: Decimal, currency: str) -> str:
        raise NotImplementedError

    def verify_webhook(self, payload: bytes, sig_header: str) -> dict:
        raise NotImplementedError


class MockPaymentGateway(BasePaymentGateway):
    """Zero-dependency simulated gateway for local development, demos, and automated tests."""

    name = "mock"

    def create_checkout(
        self,
        *,
        payment_id: int,
        amount: Decimal,
        currency: str,
        description: str,
        customer_email: str,
        success_url: str,
        cancel_url: str,
        metadata: dict,
    ) -> GatewayResult:
        tx_id = f"mock_tx_{uuid.uuid4().hex[:16]}"
        return GatewayResult(
            gateway=self.name,
            gateway_transaction_id=tx_id,
            checkout_url=None,
            requires_redirect=False,
            raw={"payment_id": payment_id, "mode": "simulated"},
        )

    def refund_payment(self, *, gateway_transaction_id: str, amount: Decimal, currency: str) -> str:
        return f"mock_re_{uuid.uuid4().hex[:16]}"

    def verify_webhook(self, payload: bytes, sig_header: str) -> dict:
        import json

        return json.loads(payload.decode("utf-8"))


class StripePaymentGateway(BasePaymentGateway):
    """Stripe Test/Live Mode gateway using Stripe Checkout Sessions."""

    name = "stripe"

    def __init__(self):
        stripe.api_key = getattr(settings, "STRIPE_SECRET_KEY", "")

    def create_checkout(
        self,
        *,
        payment_id: int,
        amount: Decimal,
        currency: str,
        description: str,
        customer_email: str,
        success_url: str,
        cancel_url: str,
        metadata: dict,
    ) -> GatewayResult:
        unit_amount = int((amount * Decimal("100")).quantize(Decimal("1")))
        try:
            session = stripe.checkout.Session.create(
                allowed_payment_method_types=["card"],
                mode="payment",
                customer_email=customer_email or None,
                line_items=[
                    {
                        "price_data": {
                            "currency": currency.lower(),
                            "product_data": {"name": description},
                            "unit_amount": unit_amount,
                        },
                        "quantity": 1,
                    }
                ],
                success_url=success_url,
                cancel_url=cancel_url,
                metadata={**{str(k): str(v) for k, v in metadata.items()}, "payment_id": str(payment_id)},
            )
        except stripe.StripeError as exc:
            raise ApiError(
                code="stripe_error",
                message=getattr(exc, "user_message", None) or str(exc),
                status_code=400,
            )
        return GatewayResult(
            gateway=self.name,
            gateway_transaction_id=session.id,
            checkout_url=session.url,
            requires_redirect=True,
            raw={"session_id": session.id},
        )

    def refund_payment(self, *, gateway_transaction_id: str, amount: Decimal, currency: str) -> str:
        unit_amount = int((amount * Decimal("100")).quantize(Decimal("1")))
        try:
            # If gateway_transaction_id is a Checkout Session (cs_...), resolve its payment_intent
            pi_id = gateway_transaction_id
            if gateway_transaction_id.startswith("cs_"):
                session = stripe.checkout.Session.retrieve(gateway_transaction_id)
                pi_id = session.payment_intent
            refund = stripe.Refund.create(payment_intent=pi_id, amount=unit_amount)
            return refund.id
        except stripe.StripeError as exc:
            raise ApiError(
                code="stripe_refund_error",
                message=getattr(exc, "user_message", None) or str(exc),
                status_code=400,
            )

    def verify_webhook(self, payload: bytes, sig_header: str) -> dict:
        webhook_secret = getattr(settings, "STRIPE_WEBHOOK_SECRET", "")
        if not webhook_secret:
            raise ValueError("STRIPE_WEBHOOK_SECRET is not configured.")
        event = stripe.Webhook.construct_event(payload, sig_header, webhook_secret)
        return event


def get_gateway(gateway_name: str | None = None) -> BasePaymentGateway:
    requested = (gateway_name or getattr(settings, "BILLING_GATEWAY", "mock")).lower()
    if requested == "stripe" and getattr(settings, "STRIPE_SECRET_KEY", ""):
        return StripePaymentGateway()
    return MockPaymentGateway()
