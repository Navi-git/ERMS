from decimal import Decimal, ROUND_HALF_UP
from django.conf import settings

CURRENCY_SYMBOLS = {
    "INR": "₹",
    "USD": "$",
    "EUR": "€",
    "GBP": "£",
}


def get_default_currency() -> str:
    return getattr(settings, "BILLING_DEFAULT_CURRENCY", "INR").upper()


def get_supported_currencies() -> list[str]:
    rates = getattr(settings, "BILLING_EXCHANGE_RATES", {"INR": 1.0})
    return list(rates.keys())


def normalize_currency(currency: str | None) -> str:
    code = (currency or get_default_currency()).strip().upper()
    if code not in get_supported_currencies():
        return get_default_currency()
    return code


def convert_amount(amount: Decimal | float | int, from_currency: str, to_currency: str) -> Decimal:
    """Convert an amount between supported currencies using configured rates (base: INR)."""
    amt = Decimal(str(amount or 0))
    src = (from_currency or "INR").upper()
    dst = normalize_currency(to_currency)
    if src == dst:
        return amt.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

    rates = getattr(settings, "BILLING_EXCHANGE_RATES", {"INR": 1.0})
    src_rate = Decimal(str(rates.get(src, 1.0)))
    dst_rate = Decimal(str(rates.get(dst, 1.0)))

    # Convert src -> INR -> dst
    in_inr = amt / src_rate
    converted = in_inr * dst_rate
    return converted.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def get_tax_config(currency: str) -> tuple[Decimal, str]:
    """Return (tax_rate_percent, tax_label) for a given currency."""
    curr = normalize_currency(currency)
    configured_rate = Decimal(str(getattr(settings, "BILLING_TAX_RATE", 18.0)))
    if curr == "INR":
        return configured_rate, "GST"
    # Non-INR international transactions default to 0% unless overridden
    return Decimal("0.00"), "VAT"


def format_currency(amount: Decimal | float | int, currency: str) -> str:
    curr = normalize_currency(currency)
    symbol = CURRENCY_SYMBOLS.get(curr, f"{curr} ")
    val = Decimal(str(amount or 0)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    return f"{symbol}{val:,.2f}"
