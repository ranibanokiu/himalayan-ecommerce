import secrets
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_guest_cart_token, get_optional_user
from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models import CartItem, Product, ProductVariant, ShippingMethod, User
from app.schemas.cart import CartCouponApply, CartItemAdd, CartItemUpdate, CartShippingSelect
from app.schemas.common import ok
from app.services.cart_service import get_or_create_cart, serialize_cart, validate_coupon_for_subtotal

router = APIRouter(prefix="/cart", tags=["Cart"])


def _ensure_session_token(response: Response, user: Optional[User], token: Optional[str]) -> Optional[str]:
    if user:
        return None
    if not token:
        token = secrets.token_urlsafe(24)
    response.set_cookie(
        key="hm_cart_session",
        value=token,
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=30 * 86400,
        path="/",
    )
    return token


@router.get("")
def get_cart(
    response: Response,
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(get_optional_user),
    guest_token: Optional[str] = Depends(get_guest_cart_token),
):
    token = _ensure_session_token(response, user, guest_token)
    cart = get_or_create_cart(db, user, token)
    data = serialize_cart(db, cart)
    if token:
        data["session_token"] = token
    return ok(data)


@router.post("/items", status_code=201)
def add_cart_item(
    payload: CartItemAdd,
    response: Response,
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(get_optional_user),
    guest_token: Optional[str] = Depends(get_guest_cart_token),
):
    token = _ensure_session_token(response, user, guest_token)
    cart = get_or_create_cart(db, user, token)

    variant = db.scalar(
        select(ProductVariant)
        .options(selectinload(ProductVariant.product), selectinload(ProductVariant.inventory))
        .where(ProductVariant.id == payload.variant_id, ProductVariant.product_id == payload.product_id)
    )
    if not variant or not variant.is_active or not variant.product or variant.product.is_deleted or not variant.product.is_published:
        raise AppError("Selected product variant is unavailable.", status_code=404, error_code="VARIANT_NOT_FOUND")

    available = variant.inventory.available_quantity if variant.inventory else 0
    existing = db.scalar(
        select(CartItem).where(CartItem.cart_id == cart.id, CartItem.variant_id == variant.id)
    )
    target_qty = (existing.quantity if existing else 0) + payload.quantity
    if target_qty > available:
        raise AppError(
            f"Only {available} unit(s) available in stock for {variant.color_name}.",
            status_code=409,
            error_code="INSUFFICIENT_STOCK",
        )

    if existing:
        existing.quantity = target_qty
    else:
        db.add(
            CartItem(
                cart_id=cart.id,
                product_id=variant.product_id,
                variant_id=variant.id,
                quantity=payload.quantity,
            )
        )
    db.commit()
    data = serialize_cart(db, cart)
    if token:
        data["session_token"] = token
    return ok(data, message="Added to shopping bag.")


@router.patch("/items/{item_id}")
def update_cart_item(
    item_id: int,
    payload: CartItemUpdate,
    response: Response,
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(get_optional_user),
    guest_token: Optional[str] = Depends(get_guest_cart_token),
):
    token = _ensure_session_token(response, user, guest_token)
    cart = get_or_create_cart(db, user, token)
    item = db.scalar(
        select(CartItem)
        .options(selectinload(CartItem.variant).selectinload(ProductVariant.inventory))
        .where(CartItem.id == item_id, CartItem.cart_id == cart.id)
    )
    if not item:
        raise AppError("Cart item not found.", status_code=404, error_code="CART_ITEM_NOT_FOUND")

    if payload.quantity == 0:
        db.delete(item)
    else:
        available = item.variant.inventory.available_quantity if item.variant and item.variant.inventory else 0
        if payload.quantity > available:
            raise AppError(f"Only {available} unit(s) available in stock.", status_code=409, error_code="INSUFFICIENT_STOCK")
        item.quantity = payload.quantity

    db.commit()
    return ok(serialize_cart(db, cart), message="Shopping bag updated.")


@router.delete("/items/{item_id}")
def remove_cart_item(
    item_id: int,
    response: Response,
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(get_optional_user),
    guest_token: Optional[str] = Depends(get_guest_cart_token),
):
    token = _ensure_session_token(response, user, guest_token)
    cart = get_or_create_cart(db, user, token)
    item = db.scalar(select(CartItem).where(CartItem.id == item_id, CartItem.cart_id == cart.id))
    if not item:
        raise AppError("Cart item not found.", status_code=404, error_code="CART_ITEM_NOT_FOUND")
    db.delete(item)
    db.commit()
    return ok(serialize_cart(db, cart), message="Item removed from bag.")


@router.post("/coupon")
def apply_cart_coupon(
    payload: CartCouponApply,
    response: Response,
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(get_optional_user),
    guest_token: Optional[str] = Depends(get_guest_cart_token),
):
    token = _ensure_session_token(response, user, guest_token)
    cart = get_or_create_cart(db, user, token)
    snapshot = serialize_cart(db, cart)
    subtotal = Decimal(str(snapshot["subtotal"]))
    if subtotal <= 0:
        raise AppError("Add items to your bag before applying a coupon.", status_code=400, error_code="EMPTY_CART")

    coupon, _ = validate_coupon_for_subtotal(db, payload.code, subtotal)
    cart.coupon_code = coupon.code
    db.commit()
    return ok(serialize_cart(db, cart), message=f"Coupon {coupon.code} applied.")


@router.delete("/coupon")
def remove_cart_coupon(
    response: Response,
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(get_optional_user),
    guest_token: Optional[str] = Depends(get_guest_cart_token),
):
    token = _ensure_session_token(response, user, guest_token)
    cart = get_or_create_cart(db, user, token)
    cart.coupon_code = None
    db.commit()
    return ok(serialize_cart(db, cart), message="Coupon removed.")


@router.post("/shipping")
def select_shipping_method(
    payload: CartShippingSelect,
    response: Response,
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(get_optional_user),
    guest_token: Optional[str] = Depends(get_guest_cart_token),
):
    token = _ensure_session_token(response, user, guest_token)
    cart = get_or_create_cart(db, user, token)
    method = db.scalar(
        select(ShippingMethod).where(ShippingMethod.id == payload.shipping_method_id, ShippingMethod.is_active.is_(True))
    )
    if not method:
        raise AppError("Shipping method not found.", status_code=404, error_code="SHIPPING_NOT_FOUND")
    cart.shipping_method_id = method.id
    db.commit()
    return ok(serialize_cart(db, cart), message="Shipping method updated.")
