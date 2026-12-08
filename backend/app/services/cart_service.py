from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.exceptions import AppError
from app.models import Cart, CartItem, Coupon, Product, ProductVariant, ShippingMethod, User
from app.services.catalog_serializer import effective_variant_prices


def validate_coupon_for_subtotal(db: Session, code: str, subtotal: Decimal) -> tuple[Coupon, Decimal]:
    normalized = code.strip().upper()
    coupon = db.scalar(select(Coupon).where(Coupon.code == normalized))
    if not coupon or not coupon.is_active:
        raise AppError("This coupon code is invalid or inactive.", status_code=400, error_code="INVALID_COUPON")

    now = datetime.now(timezone.utc)
    if coupon.starts_at:
        starts = coupon.starts_at if coupon.starts_at.tzinfo else coupon.starts_at.replace(tzinfo=timezone.utc)
        if now < starts:
            raise AppError("This coupon is not active yet.", status_code=400, error_code="COUPON_NOT_STARTED")
    if coupon.expires_at:
        expires = coupon.expires_at if coupon.expires_at.tzinfo else coupon.expires_at.replace(tzinfo=timezone.utc)
        if now > expires:
            raise AppError("This coupon has expired.", status_code=400, error_code="COUPON_EXPIRED")
    if coupon.usage_limit is not None and coupon.usage_count >= coupon.usage_limit:
        raise AppError("This coupon has reached its redemption limit.", status_code=400, error_code="COUPON_LIMIT_REACHED")
    if subtotal < coupon.min_order_amount:
        raise AppError(
            f"Minimum order of PKR {int(coupon.min_order_amount):,} is required for coupon {coupon.code}.",
            status_code=400,
            error_code="COUPON_MIN_NOT_MET",
        )

    if coupon.discount_type == "percentage":
        discount = (subtotal * coupon.discount_value / Decimal("100")).quantize(Decimal("0.01"))
        if coupon.max_discount_amount is not None:
            discount = min(discount, coupon.max_discount_amount)
    else:
        discount = min(coupon.discount_value, subtotal).quantize(Decimal("0.01"))

    return coupon, discount


def calculate_shipping_cost(method: Optional[ShippingMethod], subtotal_after_discount: Decimal) -> Decimal:
    if not method:
        return Decimal("0.00")
    if method.free_shipping_threshold is not None and subtotal_after_discount >= method.free_shipping_threshold:
        return Decimal("0.00")
    return method.base_rate


def get_or_create_cart(db: Session, user: Optional[User], session_token: Optional[str]) -> Cart:
    query = (
        select(Cart)
        .options(
            selectinload(Cart.items).selectinload(CartItem.product).selectinload(Product.images),
            selectinload(Cart.items).selectinload(CartItem.variant).selectinload(ProductVariant.inventory),
        )
        .where(Cart.is_active.is_(True))
    )
    cart: Optional[Cart] = None
    if user:
        cart = db.scalar(query.where(Cart.user_id == user.id))
    elif session_token:
        cart = db.scalar(query.where(Cart.session_token == session_token, Cart.user_id.is_(None)))

    if not cart:
        default_shipping = db.scalar(select(ShippingMethod).where(ShippingMethod.is_active.is_(True)).order_by(ShippingMethod.id))
        cart = Cart(
            user_id=user.id if user else None,
            session_token=None if user else session_token,
            shipping_method_id=default_shipping.id if default_shipping else None,
            is_active=True,
        )
        db.add(cart)
        db.commit()
        db.refresh(cart)
    return cart


def merge_guest_cart_into_user(db: Session, user: User, guest_token: Optional[str]) -> None:
    if not guest_token:
        return
    guest_cart = db.scalar(
        select(Cart)
        .options(selectinload(Cart.items))
        .where(Cart.session_token == guest_token, Cart.user_id.is_(None), Cart.is_active.is_(True))
    )
    if not guest_cart or not guest_cart.items:
        return

    user_cart = get_or_create_cart(db, user, None)
    existing_by_variant = {item.variant_id: item for item in user_cart.items}
    for g_item in guest_cart.items:
        if g_item.variant_id in existing_by_variant:
            existing_by_variant[g_item.variant_id].quantity += g_item.quantity
        else:
            db.add(
                CartItem(
                    cart_id=user_cart.id,
                    product_id=g_item.product_id,
                    variant_id=g_item.variant_id,
                    quantity=g_item.quantity,
                )
            )
    if guest_cart.coupon_code and not user_cart.coupon_code:
        user_cart.coupon_code = guest_cart.coupon_code
    guest_cart.is_active = False
    db.commit()


def serialize_cart(db: Session, cart: Cart) -> dict[str, Any]:
    # Reload fresh items
    cart_items = db.scalars(
        select(CartItem)
        .options(
            selectinload(CartItem.product).selectinload(Product.images),
            selectinload(CartItem.variant).selectinload(ProductVariant.inventory),
        )
        .where(CartItem.cart_id == cart.id)
        .order_by(CartItem.id)
    ).all()

    items_out = []
    subtotal = Decimal("0.00")
    total_qty = 0

    for item in cart_items:
        product = item.product
        variant = item.variant
        if not product or not variant or product.is_deleted:
            continue
        regular, sale, unit_price = effective_variant_prices(product, variant)
        line_total = (unit_price * item.quantity).quantize(Decimal("0.01"))
        subtotal += line_total
        total_qty += item.quantity

        img_url = None
        for img in product.images:
            if img.variant_id == variant.id:
                img_url = img.url
                break
        if not img_url and product.images:
            img_url = product.images[0].url

        available = variant.inventory.available_quantity if variant.inventory else 0
        items_out.append(
            {
                "id": item.id,
                "product_id": product.id,
                "product_slug": product.slug,
                "product_title": product.title,
                "variant_id": variant.id,
                "sku": variant.sku,
                "color_name": variant.color_name,
                "color_hex": variant.color_hex,
                "size": variant.size,
                "image_url": img_url or "/assets/images/cat-tote.svg",
                "regular_price": float(regular),
                "unit_price": float(unit_price),
                "quantity": item.quantity,
                "line_total": float(line_total),
                "available_stock": available,
            }
        )

    discount_amount = Decimal("0.00")
    applied_coupon = None
    coupon_warning = None
    if cart.coupon_code and subtotal > 0:
        try:
            coupon_obj, discount_amount = validate_coupon_for_subtotal(db, cart.coupon_code, subtotal)
            applied_coupon = {
                "code": coupon_obj.code,
                "discount_type": coupon_obj.discount_type,
                "discount_value": float(coupon_obj.discount_value),
                "discount_amount": float(discount_amount),
            }
        except AppError as exc:
            coupon_warning = exc.message

    shipping_method = None
    if cart.shipping_method_id:
        shipping_method = db.get(ShippingMethod, cart.shipping_method_id)
    if not shipping_method:
        shipping_method = db.scalar(select(ShippingMethod).where(ShippingMethod.is_active.is_(True)).order_by(ShippingMethod.id))

    shipping_cost = calculate_shipping_cost(shipping_method, max(Decimal("0.00"), subtotal - discount_amount)) if items_out else Decimal("0.00")
    grand_total = max(Decimal("0.00"), subtotal - discount_amount + shipping_cost).quantize(Decimal("0.01"))

    return {
        "id": cart.id,
        "item_count": total_qty,
        "currency": "PKR",
        "items": items_out,
        "subtotal": float(subtotal),
        "discount_amount": float(discount_amount),
        "shipping_cost": float(shipping_cost),
        "total": float(grand_total),
        "coupon": applied_coupon,
        "coupon_warning": coupon_warning,
        "shipping_method": {
            "id": shipping_method.id,
            "code": shipping_method.code,
            "name": shipping_method.name,
            "base_rate": float(shipping_method.base_rate),
            "free_shipping_threshold": float(shipping_method.free_shipping_threshold) if shipping_method.free_shipping_threshold else None,
        }
        if shipping_method
        else None,
    }
