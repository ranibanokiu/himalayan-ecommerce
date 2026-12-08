from datetime import datetime, timezone
from decimal import Decimal
from typing import Any, Optional

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.exceptions import AppError
from app.core.security import generate_reference_code
from app.models import (
    Cart,
    CartItem,
    CouponRedemption,
    Inventory,
    InventoryMovement,
    Notification,
    Order,
    OrderItem,
    Payment,
    Product,
    ProductVariant,
    ShippingMethod,
    User,
)
from app.schemas.order import CheckoutOrderCreate
from app.services.audit_service import record_audit_log
from app.services.cart_service import calculate_shipping_cost, validate_coupon_for_subtotal
from app.services.catalog_serializer import effective_variant_prices


def serialize_order(order: Order) -> dict[str, Any]:
    return {
        "id": order.id,
        "order_number": order.order_number,
        "status": order.status,
        "currency": order.currency,
        "customer_name": order.customer_name,
        "customer_email": order.customer_email,
        "customer_phone": order.customer_phone,
        "shipping_address": {
            "line1": order.shipping_address_line1,
            "line2": order.shipping_address_line2,
            "city": order.shipping_city,
            "province": order.shipping_province,
            "postal_code": order.shipping_postal_code,
            "country": order.shipping_country,
        },
        "subtotal": float(order.subtotal),
        "discount_amount": float(order.discount_amount),
        "shipping_cost": float(order.shipping_cost),
        "tax_amount": float(order.tax_amount),
        "total_amount": float(order.total_amount),
        "coupon_code": order.coupon_code,
        "shipping_method_name": order.shipping_method_name,
        "courier_name": order.courier_name,
        "tracking_number": order.tracking_number,
        "customer_notes": order.customer_notes,
        "admin_notes": order.admin_notes,
        "created_at": order.created_at.isoformat() if order.created_at else None,
        "updated_at": order.updated_at.isoformat() if order.updated_at else None,
        "delivered_at": order.delivered_at.isoformat() if order.delivered_at else None,
        "items": [
            {
                "id": i.id,
                "product_id": i.product_id,
                "variant_id": i.variant_id,
                "product_title": i.product_title,
                "variant_sku": i.variant_sku,
                "color_name": i.color_name,
                "size": i.size,
                "image_url": i.image_url,
                "unit_price": float(i.unit_price),
                "quantity": i.quantity,
                "line_total": float(i.line_total),
            }
            for i in order.items
        ],
        "payments": [
            {
                "id": p.id,
                "method": p.method,
                "provider": p.provider,
                "status": p.status,
                "amount": float(p.amount),
                "currency": p.currency,
                "transaction_reference": p.transaction_reference,
                "paid_at": p.paid_at.isoformat() if p.paid_at else None,
            }
            for p in order.payments
        ],
    }


def create_order_transaction(
    db: Session,
    payload: CheckoutOrderCreate,
    user: Optional[User],
    cart: Optional[Cart],
    ip_address: Optional[str] = None,
) -> Order:
    """Create an order inside an atomic DB transaction with backend price & stock verification."""
    if payload.payment_method == "online_gateway":
        online_ready = settings.ONLINE_PAYMENT_ENABLED and bool(
            (settings.STRIPE_SECRET_KEY and settings.STRIPE_WEBHOOK_SECRET)
            or (settings.PAYFAST_MERCHANT_ID and settings.PAYFAST_SECURED_KEY and settings.PAYFAST_WEBHOOK_SECRET)
        )
        if not online_ready:
            raise AppError(
                "Online card payment gateway is not enabled until live provider credentials and webhook verification are configured. Please select Cash on Delivery or Bank Transfer.",
                status_code=400,
                error_code="ONLINE_PAYMENT_UNAVAILABLE",
            )

    requested_lines: list[tuple[int, int]] = []
    if payload.items:
        for line in payload.items:
            requested_lines.append((line.variant_id, line.quantity))
    elif cart:
        cart_items = db.scalars(select(CartItem).where(CartItem.cart_id == cart.id)).all()
        for ci in cart_items:
            requested_lines.append((ci.variant_id, ci.quantity))

    if not requested_lines:
        raise AppError("Your shopping bag is empty.", status_code=400, error_code="EMPTY_CART")

    # Merge duplicate variant IDs safely
    qty_by_variant: dict[int, int] = {}
    for vid, qty in requested_lines:
        qty_by_variant[vid] = qty_by_variant.get(vid, 0) + qty

    try:
        line_snapshots: list[dict[str, Any]] = []
        subtotal = Decimal("0.00")

        # Lock inventory rows in deterministic order to avoid deadlocks on PostgreSQL
        is_postgres = db.bind is not None and db.bind.dialect.name == "postgresql"
        for variant_id in sorted(qty_by_variant.keys()):
            qty = qty_by_variant[variant_id]
            variant = db.scalar(
                select(ProductVariant)
                .options(selectinload(ProductVariant.product).selectinload(Product.images))
                .where(ProductVariant.id == variant_id)
            )
            if not variant or not variant.is_active or not variant.product or variant.product.is_deleted or not variant.product.is_published:
                raise AppError("One of the selected items is no longer available.", status_code=400, error_code="VARIANT_UNAVAILABLE")

            inv_stmt = select(Inventory).where(Inventory.variant_id == variant.id)
            if is_postgres:
                inv_stmt = inv_stmt.with_for_update()
            inv = db.scalar(inv_stmt)
            if not inv or inv.available_quantity < qty:
                avail = inv.available_quantity if inv else 0
                raise AppError(
                    f"Insufficient stock for {variant.product.title} ({variant.color_name}). Available: {avail}.",
                    status_code=409,
                    error_code="INSUFFICIENT_STOCK",
                )

            _, _, unit_price = effective_variant_prices(variant.product, variant)
            line_total = (unit_price * qty).quantize(Decimal("0.01"))
            subtotal += line_total

            img_url = None
            for img in variant.product.images:
                if img.variant_id == variant.id:
                    img_url = img.url
                    break
            if not img_url and variant.product.images:
                img_url = variant.product.images[0].url

            line_snapshots.append(
                {
                    "variant": variant,
                    "product": variant.product,
                    "inventory": inv,
                    "unit_price": unit_price,
                    "quantity": qty,
                    "line_total": line_total,
                    "image_url": img_url or "/assets/images/cat-tote.svg",
                }
            )

        # Coupon validation
        coupon_code = (payload.coupon_code or (cart.coupon_code if cart else None) or "").strip().upper() or None
        coupon_obj = None
        discount_amount = Decimal("0.00")
        if coupon_code:
            coupon_obj, discount_amount = validate_coupon_for_subtotal(db, coupon_code, subtotal)

        # Shipping calculation
        shipping_method_id = payload.shipping_method_id or (cart.shipping_method_id if cart else None)
        shipping_method = db.get(ShippingMethod, shipping_method_id) if shipping_method_id else None
        if not shipping_method:
            region = "Pakistan" if payload.shipping_country.strip().lower() == "pakistan" else "International"
            shipping_method = db.scalar(
                select(ShippingMethod).where(ShippingMethod.region == region, ShippingMethod.is_active.is_(True)).order_by(ShippingMethod.id)
            ) or db.scalar(select(ShippingMethod).where(ShippingMethod.is_active.is_(True)).order_by(ShippingMethod.id))

        shipping_cost = calculate_shipping_cost(shipping_method, max(Decimal("0.00"), subtotal - discount_amount))
        tax_amount = Decimal("0.00")
        total_amount = max(Decimal("0.00"), subtotal - discount_amount + shipping_cost + tax_amount).quantize(Decimal("0.01"))

        order = Order(
            order_number=generate_reference_code("HML"),
            user_id=user.id if user else None,
            customer_name=payload.customer_name.strip(),
            customer_email=payload.customer_email.strip().lower(),
            customer_phone=payload.customer_phone.strip(),
            shipping_address_line1=payload.shipping_address_line1.strip(),
            shipping_address_line2=payload.shipping_address_line2.strip() if payload.shipping_address_line2 else None,
            shipping_city=payload.shipping_city.strip(),
            shipping_province=payload.shipping_province.strip() if payload.shipping_province else None,
            shipping_postal_code=payload.shipping_postal_code.strip(),
            shipping_country=payload.shipping_country.strip(),
            status="pending",
            currency="PKR",
            subtotal=subtotal,
            discount_amount=discount_amount,
            shipping_cost=shipping_cost,
            tax_amount=tax_amount,
            total_amount=total_amount,
            coupon_code=coupon_obj.code if coupon_obj else None,
            shipping_method_name=shipping_method.name if shipping_method else "Standard Delivery",
            customer_notes=payload.customer_notes.strip() if payload.customer_notes else None,
        )
        db.add(order)
        db.flush()

        for snap in line_snapshots:
            variant = snap["variant"]
            product = snap["product"]
            inv = snap["inventory"]
            qty = snap["quantity"]

            inv.quantity_on_hand -= qty
            product.popularity_score += qty

            db.add(
                InventoryMovement(
                    inventory_id=inv.id,
                    delta=-qty,
                    reason="order_placed",
                    reference_type="order",
                    reference_id=order.order_number,
                    notes=f"Reserved and deducted for order {order.order_number}",
                    created_by_user_id=user.id if user else None,
                )
            )
            db.add(
                OrderItem(
                    order_id=order.id,
                    product_id=product.id,
                    variant_id=variant.id,
                    product_title=product.title,
                    variant_sku=variant.sku,
                    color_name=variant.color_name,
                    size=variant.size,
                    image_url=snap["image_url"],
                    unit_price=snap["unit_price"],
                    quantity=qty,
                    line_total=snap["line_total"],
                )
            )

        if coupon_obj:
            coupon_obj.usage_count += 1
            db.add(
                CouponRedemption(
                    coupon_id=coupon_obj.id,
                    order_id=order.id,
                    user_id=user.id if user else None,
                    guest_email=order.customer_email,
                    discount_applied=discount_amount,
                )
            )

        payment_status = "pending" if payload.payment_method == "cod" else "awaiting_verification"
        db.add(
            Payment(
                order_id=order.id,
                method=payload.payment_method,
                provider="cod" if payload.payment_method == "cod" else payload.payment_method,
                status=payment_status,
                amount=total_amount,
                currency="PKR",
            )
        )

        if user:
            db.add(
                Notification(
                    user_id=user.id,
                    title=f"Order {order.order_number} Received",
                    message=f"Thank you for your order of PKR {int(total_amount):,}. Our atelier team will confirm dispatch shortly.",
                )
            )

        # Clear cart if checkout came from cart
        if cart and not payload.items:
            for ci in list(cart.items):
                db.delete(ci)
            cart.coupon_code = None

        record_audit_log(
            db,
            action="order.created",
            entity_type="order",
            entity_id=order.order_number,
            actor_user_id=user.id if user else None,
            ip_address=ip_address,
            details={"total": float(total_amount), "payment_method": payload.payment_method},
        )

        db.commit()
    except Exception:
        db.rollback()
        raise

    return db.scalar(
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.payments))
        .where(Order.id == order.id)
    )


def restore_order_stock(db: Session, order: Order, reason: str, actor_user_id: Optional[int] = None) -> None:
    for item in order.items:
        if not item.variant_id:
            continue
        inv = db.scalar(select(Inventory).where(Inventory.variant_id == item.variant_id))
        if inv:
            inv.quantity_on_hand += item.quantity
            db.add(
                InventoryMovement(
                    inventory_id=inv.id,
                    delta=item.quantity,
                    reason=reason,
                    reference_type="order",
                    reference_id=order.order_number,
                    notes=f"Stock restored due to {reason}",
                    created_by_user_id=actor_user_id,
                )
            )
