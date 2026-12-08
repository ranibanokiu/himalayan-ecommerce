import json
from datetime import datetime, timezone

from fastapi import APIRouter, Depends, Header, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.security import verify_webhook_hmac
from app.models import Order, Payment, StoreSetting
from app.schemas.common import ok
from app.schemas.order import BankTransferProofIn
from app.services.audit_service import record_audit_log

router = APIRouter(prefix="/payments", tags=["Payments"])


@router.get("/methods")
def list_payment_methods(db: Session = Depends(get_db)):
    profile_setting = db.scalar(select(StoreSetting).where(StoreSetting.key == "store_profile"))
    profile = json.loads(profile_setting.value_json) if profile_setting else {}

    online_ready = settings.ONLINE_PAYMENT_ENABLED and bool(
        (settings.STRIPE_SECRET_KEY and settings.STRIPE_WEBHOOK_SECRET)
        or (settings.PAYFAST_MERCHANT_ID and settings.PAYFAST_SECURED_KEY and settings.PAYFAST_WEBHOOK_SECRET)
    )

    methods = [
        {
            "code": "cod",
            "name": "Cash on Delivery (COD)",
            "description": "Pay in cash upon delivery anywhere in Pakistan. Recommended and prioritized.",
            "enabled": bool(profile.get("cod_enabled", True)),
            "recommended": True,
        },
        {
            "code": "bank_transfer",
            "name": "Direct Bank Transfer",
            "description": profile.get(
                "bank_transfer_instructions",
                "Transfer the order total to the verified HIMALAYAN corporate account and submit your transfer reference.",
            ),
            "enabled": bool(profile.get("bank_transfer_enabled", True)),
            "recommended": False,
        },
        {
            "code": "online_gateway",
            "name": "Online Card / Gateway Payment",
            "description": (
                "Pay securely via verified online payment gateway."
                if online_ready
                else "Temporarily unavailable until verified payment gateway credentials and webhook signatures are configured."
            ),
            "enabled": online_ready,
            "recommended": False,
        },
    ]
    return ok(methods)


@router.post("/bank-transfer/reference")
def submit_bank_transfer_reference(payload: BankTransferProofIn, db: Session = Depends(get_db)):
    order = db.scalar(select(Order).where(Order.order_number == payload.order_number.strip().upper()))
    if not order:
        raise AppError("Order not found.", status_code=404, error_code="ORDER_NOT_FOUND")

    payment = db.scalar(
        select(Payment).where(Payment.order_id == order.id, Payment.method == "bank_transfer")
    )
    if not payment:
        raise AppError("This order does not use bank transfer.", status_code=400, error_code="NOT_BANK_TRANSFER")

    payment.transaction_reference = payload.transaction_reference.strip()
    payment.status = "awaiting_verification"
    db.commit()
    return ok(
        {"order_number": order.order_number, "transaction_reference": payment.transaction_reference, "status": payment.status},
        message="Bank transfer reference recorded for verification by our accounts team.",
    )


@router.post("/webhook/{provider}")
async def payment_webhook(
    provider: str,
    request: Request,
    db: Session = Depends(get_db),
    x_signature: str | None = Header(default=None, alias="X-Signature"),
):
    """Verified webhook handler for configured online gateways (Stripe/PayFast). Rejects unsigned/unconfigured webhooks."""
    provider_clean = provider.strip().lower()
    secret = ""
    if provider_clean == "stripe":
        secret = settings.STRIPE_WEBHOOK_SECRET
    elif provider_clean == "payfast":
        secret = settings.PAYFAST_WEBHOOK_SECRET
    else:
        raise AppError("Unsupported payment provider.", status_code=400, error_code="UNSUPPORTED_PROVIDER")

    if not settings.ONLINE_PAYMENT_ENABLED or not secret:
        raise AppError(
            "Online payment webhook verification is not configured.",
            status_code=503,
            error_code="WEBHOOK_NOT_CONFIGURED",
        )

    raw_body = await request.body()
    if not verify_webhook_hmac(raw_body, x_signature or "", secret):
        raise AppError("Invalid webhook signature.", status_code=401, error_code="INVALID_WEBHOOK_SIGNATURE")

    try:
        event = json.loads(raw_body.decode("utf-8"))
    except Exception:
        raise AppError("Malformed webhook JSON payload.", status_code=400, error_code="INVALID_PAYLOAD")

    order_number = str(event.get("order_number", "")).strip().upper()
    tx_ref = str(event.get("transaction_reference", "")).strip()
    event_status = str(event.get("status", "")).strip().lower()

    order = db.scalar(select(Order).where(Order.order_number == order_number))
    if not order:
        raise AppError("Order not found for webhook event.", status_code=404, error_code="ORDER_NOT_FOUND")

    payment = db.scalar(select(Payment).where(Payment.order_id == order.id))
    if payment and event_status == "paid":
        payment.status = "paid"
        payment.transaction_reference = tx_ref or payment.transaction_reference
        payment.paid_at = datetime.now(timezone.utc)
        payment.raw_payload = raw_body.decode("utf-8")[:4000]
        if order.status == "pending":
            order.status = "confirmed"
        record_audit_log(db, "payment.webhook_verified", "order", order.order_number, details={"provider": provider_clean})
        db.commit()

    return ok({"received": True, "order_number": order_number})
