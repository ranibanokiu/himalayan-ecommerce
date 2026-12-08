from typing import Optional

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_client_ip, get_current_user, get_guest_cart_token, get_optional_user
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models import Order, User
from app.schemas.common import ok
from app.schemas.order import CheckoutOrderCreate, OrderTrackRequest
from app.services.audit_service import record_audit_log
from app.services.cart_service import get_or_create_cart
from app.services.order_service import create_order_transaction, restore_order_stock, serialize_order

router = APIRouter(prefix="/orders", tags=["Orders"])


@router.post("", status_code=201)
def create_order(
    payload: CheckoutOrderCreate,
    request: Request,
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(get_optional_user),
    guest_token: Optional[str] = Depends(get_guest_cart_token),
):
    cart = None
    if not payload.items and (user or guest_token):
        cart = get_or_create_cart(db, user, guest_token)
    order = create_order_transaction(db, payload, user, cart, ip_address=get_client_ip(request))
    return ok(serialize_order(order), message=f"Order {order.order_number} confirmed.")


@router.get("")
def list_my_orders(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    orders = db.scalars(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.payments))
        .where(Order.user_id == user.id)
        .order_by(Order.created_at.desc())
    ).all()
    return ok([serialize_order(o) for o in orders])


@router.post("/track")
def track_order(payload: OrderTrackRequest, db: Session = Depends(get_db)):
    order = db.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.payments))
        .where(
            Order.order_number == payload.order_number.strip().upper(),
            Order.customer_email == payload.email.strip().lower(),
        )
    )
    if not order:
        raise AppError(
            "No order matched that order number and email address.",
            status_code=404,
            error_code="ORDER_NOT_FOUND",
        )
    return ok(serialize_order(order))


@router.get("/{order_number}")
def get_my_order(order_number: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    order = db.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.payments))
        .where(Order.order_number == order_number.strip().upper(), Order.user_id == user.id)
    )
    if not order:
        raise AppError("Order not found.", status_code=404, error_code="ORDER_NOT_FOUND")
    return ok(serialize_order(order))


@router.post("/{order_number}/cancel")
def cancel_my_order(
    order_number: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.payments))
        .where(Order.order_number == order_number.strip().upper(), Order.user_id == user.id)
    )
    if not order:
        raise AppError("Order not found.", status_code=404, error_code="ORDER_NOT_FOUND")
    if order.status not in {"pending", "confirmed"}:
        raise AppError(
            "Only pending or confirmed orders can be cancelled directly. Please submit a return request once delivered.",
            status_code=400,
            error_code="ORDER_NOT_CANCELLABLE",
        )

    order.status = "cancelled"
    restore_order_stock(db, order, reason="order_cancelled", actor_user_id=user.id)
    record_audit_log(db, "order.cancelled_by_customer", "order", order.order_number, user.id, get_client_ip(request))
    db.commit()
    db.refresh(order)
    return ok(serialize_order(order), message="Order cancelled and stock restored.")
