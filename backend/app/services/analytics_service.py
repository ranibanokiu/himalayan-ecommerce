from collections import defaultdict
from decimal import Decimal
from typing import Any

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.models import (
    Category,
    Inventory,
    Order,
    OrderItem,
    Product,
    ProductVariant,
    User,
)


def get_dashboard_analytics(db: Session) -> dict[str, Any]:
    non_cancelled_statuses = ("pending", "confirmed", "processing", "shipped", "out_for_delivery", "delivered")
    total_revenue = db.scalar(
        select(func.coalesce(func.sum(Order.total_amount), 0)).where(Order.status.in_(non_cancelled_statuses))
    ) or Decimal("0.00")

    total_orders = db.scalar(select(func.count(Order.id))) or 0
    pending_orders = db.scalar(select(func.count(Order.id)).where(Order.status == "pending")) or 0
    delivered_orders = db.scalar(select(func.count(Order.id)).where(Order.status == "delivered")) or 0
    total_customers = db.scalar(select(func.count(User.id)).where(User.is_deleted.is_(False))) or 0
    total_products = db.scalar(select(func.count(Product.id)).where(Product.is_deleted.is_(False))) or 0

    low_stock_rows = db.scalars(
        select(Inventory)
        .options(selectinload(Inventory.variant).selectinload(ProductVariant.product))
        .where((Inventory.quantity_on_hand - Inventory.quantity_reserved) <= Inventory.low_stock_threshold)
        .order_by(Inventory.quantity_on_hand.asc())
        .limit(12)
    ).all()

    low_stock = [
        {
            "inventory_id": inv.id,
            "variant_id": inv.variant_id,
            "sku": inv.variant.sku if inv.variant else "",
            "product_title": inv.variant.product.title if inv.variant and inv.variant.product else "",
            "color_name": inv.variant.color_name if inv.variant else "",
            "available": inv.available_quantity,
            "threshold": inv.low_stock_threshold,
        }
        for inv in low_stock_rows
        if inv.variant and inv.variant.product and not inv.variant.product.is_deleted
    ]

    # Monthly sales aggregation (dialect-portable across PostgreSQL & SQLite)
    orders = db.scalars(
        select(Order).options(selectinload(Order.items)).order_by(Order.created_at.desc())
    ).all()

    monthly_map: dict[str, dict[str, Any]] = defaultdict(lambda: {"revenue": Decimal("0.00"), "orders": 0})
    status_counts: dict[str, int] = defaultdict(int)
    for o in orders:
        status_counts[o.status] += 1
        if o.status in non_cancelled_statuses and o.created_at:
            key = o.created_at.strftime("%Y-%m")
            monthly_map[key]["revenue"] += o.total_amount
            monthly_map[key]["orders"] += 1

    monthly_sales = [
        {"month": k, "revenue": float(v["revenue"]), "orders": v["orders"]}
        for k, v in sorted(monthly_map.items())[-12:]
    ]

    # Best-selling products by real order items
    top_items_rows = db.execute(
        select(
            OrderItem.product_id,
            OrderItem.product_title,
            func.sum(OrderItem.quantity).label("units_sold"),
            func.sum(OrderItem.line_total).label("revenue"),
        )
        .join(Order, Order.id == OrderItem.order_id)
        .where(Order.status.in_(non_cancelled_statuses))
        .group_by(OrderItem.product_id, OrderItem.product_title)
        .order_by(func.sum(OrderItem.quantity).desc())
        .limit(8)
    ).all()

    best_selling = [
        {
            "product_id": row.product_id,
            "product_title": row.product_title,
            "units_sold": int(row.units_sold or 0),
            "revenue": float(row.revenue or 0),
        }
        for row in top_items_rows
    ]

    # Revenue by category
    cat_rows = db.execute(
        select(
            Category.name,
            func.coalesce(func.sum(OrderItem.line_total), 0).label("revenue"),
            func.coalesce(func.sum(OrderItem.quantity), 0).label("units"),
        )
        .join(Product, Product.category_id == Category.id)
        .join(OrderItem, OrderItem.product_id == Product.id)
        .join(Order, Order.id == OrderItem.order_id)
        .where(Order.status.in_(non_cancelled_statuses))
        .group_by(Category.name)
        .order_by(func.sum(OrderItem.line_total).desc())
    ).all()

    revenue_by_category = [
        {"category": r.name, "revenue": float(r.revenue or 0), "units": int(r.units or 0)}
        for r in cat_rows
    ]

    recent_orders = [
        {
            "id": o.id,
            "order_number": o.order_number,
            "customer_name": o.customer_name,
            "customer_email": o.customer_email,
            "status": o.status,
            "total_amount": float(o.total_amount),
            "item_count": sum(i.quantity for i in o.items),
            "created_at": o.created_at.isoformat() if o.created_at else None,
        }
        for o in orders[:10]
    ]

    aov = float((total_revenue / total_orders).quantize(Decimal("0.01"))) if total_orders else 0.0

    return {
        "kpis": {
            "total_revenue": float(total_revenue),
            "total_orders": total_orders,
            "total_customers": total_customers,
            "total_products": total_products,
            "pending_orders": pending_orders,
            "delivered_orders": delivered_orders,
            "low_stock_count": len(low_stock),
            "average_order_value": aov,
            "currency": "PKR",
        },
        "monthly_sales": monthly_sales,
        "orders_by_status": dict(status_counts),
        "best_selling_products": best_selling,
        "revenue_by_category": revenue_by_category,
        "low_stock_items": low_stock,
        "recent_orders": recent_orders,
    }
