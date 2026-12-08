import csv
import io
import json
import math
import secrets
from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, Query, Request, Response, UploadFile
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_client_ip, require_permission
from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.security import hash_password
from app.models import (
    AuditLog,
    Category,
    Collection,
    ContactMessage,
    Coupon,
    Inventory,
    InventoryMovement,
    NewsletterSubscriber,
    Notification,
    Order,
    Payment,
    Product,
    ProductImage,
    ProductVariant,
    ReturnRequest,
    Review,
    Role,
    StoreSetting,
    User,
    UserRole,
)
from app.models.order import ORDER_STATUSES, PAYMENT_STATUSES
from app.schemas.catalog import CategoryIn, CollectionIn, ProductCreate, ProductUpdate
from app.schemas.common import ok
from app.schemas.engagement import (
    AdminCouponIn,
    AdminInventoryAdjust,
    AdminOrderUpdate,
    AdminReturnUpdate,
    AdminUserCreate,
    AdminUserRoleUpdate,
    StoreSettingUpdate,
)
from app.services.audit_service import record_audit_log
from app.services.catalog_serializer import serialize_product
from app.services.order_service import restore_order_stock, serialize_order

router = APIRouter(prefix="/admin", tags=["Admin"])

ALLOWED_UPLOAD_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp", ".avif", ".svg", ".glb", ".gltf", ".mp4", ".webm"}


# ---------------------------------------------------------------------------
# Media Upload (Product Images, Videos, GLB/GLTF 3D Models)
# ---------------------------------------------------------------------------
@router.post("/uploads")
async def upload_media(
    request: Request,
    file: UploadFile = File(...),
    admin: User = Depends(require_permission("products.manage")),
    db: Session = Depends(get_db),
):
    ext = Path(file.filename or "").suffix.lower()
    if ext not in ALLOWED_UPLOAD_EXTENSIONS:
        raise AppError(
            f"Unsupported file format '{ext}'. Allowed: {', '.join(sorted(ALLOWED_UPLOAD_EXTENSIONS))}",
            status_code=400,
            error_code="INVALID_FILE_TYPE",
        )

    raw = await file.read()
    max_bytes = settings.MAX_UPLOAD_MB * 1024 * 1024
    if len(raw) > max_bytes:
        raise AppError(f"File exceeds maximum size of {settings.MAX_UPLOAD_MB} MB.", status_code=413, error_code="FILE_TOO_LARGE")

    upload_dir = Path(settings.UPLOAD_DIR)
    upload_dir.mkdir(parents=True, exist_ok=True)
    safe_name = f"{datetime.now(timezone.utc).strftime('%Y%m%d%H%M%S')}_{secrets.token_hex(6)}{ext}"
    target = upload_dir / safe_name
    target.write_bytes(raw)

    url = f"/uploads/{safe_name}"
    record_audit_log(db, "media.uploaded", "media", safe_name, admin.id, get_client_ip(request), {"url": url})
    db.commit()
    return ok({"url": url, "filename": safe_name, "size_bytes": len(raw)}, message="File uploaded.")


# ---------------------------------------------------------------------------
# Products Management
# ---------------------------------------------------------------------------
@router.get("/products")
def admin_list_products(
    search: Optional[str] = Query(default=None),
    category_id: Optional[int] = Query(default=None),
    published: Optional[bool] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _admin: User = Depends(require_permission("products.manage")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Product)
        .options(
            selectinload(Product.category),
            selectinload(Product.collection),
            selectinload(Product.variants).selectinload(ProductVariant.inventory),
            selectinload(Product.images),
            selectinload(Product.reviews),
        )
        .where(Product.is_deleted.is_(False))
        .order_by(Product.created_at.desc())
    )
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(or_(Product.title.ilike(term), Product.sku.ilike(term)))
    if category_id is not None:
        stmt = stmt.where(Product.category_id == category_id)
    if published is not None:
        stmt = stmt.where(Product.is_published.is_(published))

    rows = db.scalars(stmt).all()
    total = len(rows)
    offset = (page - 1) * page_size
    items = [serialize_product(p) for p in rows[offset : offset + page_size]]
    return ok(items, meta={"page": page, "page_size": page_size, "total": total, "total_pages": max(1, math.ceil(total / page_size))})


@router.get("/products/{product_id}")
def admin_get_product(
    product_id: int,
    _admin: User = Depends(require_permission("products.manage")),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product)
        .options(
            selectinload(Product.category),
            selectinload(Product.collection),
            selectinload(Product.variants).selectinload(ProductVariant.inventory),
            selectinload(Product.images),
            selectinload(Product.reviews),
        )
        .where(Product.id == product_id, Product.is_deleted.is_(False))
    )
    if not product:
        raise AppError("Product not found.", status_code=404, error_code="PRODUCT_NOT_FOUND")
    return ok(serialize_product(product))


@router.post("/products", status_code=201)
def admin_create_product(
    payload: ProductCreate,
    request: Request,
    admin: User = Depends(require_permission("products.manage")),
    db: Session = Depends(get_db),
):
    slug = payload.slug.strip().lower()
    if db.scalar(select(Product).where(Product.slug == slug)):
        raise AppError("A product with this slug already exists.", status_code=409, error_code="SLUG_EXISTS")
    if db.scalar(select(Product).where(Product.sku == payload.sku.strip())):
        raise AppError("A product with this SKU already exists.", status_code=409, error_code="SKU_EXISTS")

    product = Product(
        category_id=payload.category_id,
        collection_id=payload.collection_id,
        title=payload.title.strip(),
        slug=slug,
        sku=payload.sku.strip(),
        short_description=payload.short_description,
        description=payload.description,
        base_price=payload.base_price,
        sale_price=payload.sale_price,
        currency=payload.currency,
        material=payload.material,
        dimensions=payload.dimensions,
        weight_grams=payload.weight_grams,
        care_instructions=payload.care_instructions,
        video_url=payload.video_url,
        model_3d_url=payload.model_3d_url,
        is_published=payload.is_published,
        is_featured=payload.is_featured,
        is_best_seller=payload.is_best_seller,
        is_new_arrival=payload.is_new_arrival,
        meta_title=payload.meta_title or f"{payload.title.strip()} | HIMALAYAN",
        meta_description=payload.meta_description or payload.short_description,
    )
    db.add(product)
    db.flush()

    variant_by_sku: dict[str, ProductVariant] = {}
    variants_in = payload.variants or []
    if not variants_in:
        default_v = ProductVariant(
            product_id=product.id,
            sku=f"{product.sku}-STD",
            color_name="Leather Brown",
            color_hex="#75523B",
            size="Standard",
            is_active=True,
        )
        db.add(default_v)
        db.flush()
        db.add(Inventory(variant_id=default_v.id, quantity_on_hand=0, quantity_reserved=0, low_stock_threshold=5))
        variant_by_sku[default_v.sku] = default_v
    else:
        for v in variants_in:
            pv = ProductVariant(
                product_id=product.id,
                sku=v.sku.strip(),
                color_name=v.color_name.strip(),
                color_hex=v.color_hex.strip(),
                size=v.size.strip(),
                price_override=v.price_override,
                sale_price_override=v.sale_price_override,
                is_active=v.is_active,
            )
            db.add(pv)
            db.flush()
            inv = Inventory(
                variant_id=pv.id,
                quantity_on_hand=v.stock_quantity,
                quantity_reserved=0,
                low_stock_threshold=v.low_stock_threshold,
            )
            db.add(inv)
            db.flush()
            if v.stock_quantity > 0:
                db.add(
                    InventoryMovement(
                        inventory_id=inv.id,
                        delta=v.stock_quantity,
                        reason="initial_stock",
                        reference_type="product",
                        reference_id=str(product.id),
                        created_by_user_id=admin.id,
                    )
                )
            variant_by_sku[pv.sku] = pv

    for idx, img in enumerate(payload.images):
        linked_variant = variant_by_sku.get(img.variant_sku) if img.variant_sku else None
        db.add(
            ProductImage(
                product_id=product.id,
                variant_id=linked_variant.id if linked_variant else None,
                url=img.url.strip(),
                alt_text=img.alt_text.strip(),
                is_primary=img.is_primary or idx == 0,
                sort_order=img.sort_order if img.sort_order is not None else idx,
            )
        )

    record_audit_log(db, "product.created", "product", str(product.id), admin.id, get_client_ip(request), {"title": product.title})
    db.commit()
    return admin_get_product(product.id, admin, db)


@router.put("/products/{product_id}")
@router.patch("/products/{product_id}")
def admin_update_product(
    product_id: int,
    payload: ProductUpdate,
    request: Request,
    admin: User = Depends(require_permission("products.manage")),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product)
        .options(selectinload(Product.variants).selectinload(ProductVariant.inventory), selectinload(Product.images))
        .where(Product.id == product_id, Product.is_deleted.is_(False))
    )
    if not product:
        raise AppError("Product not found.", status_code=404, error_code="PRODUCT_NOT_FOUND")

    updates = payload.model_dump(exclude_unset=True, exclude={"variants", "images"})
    if "sale_price" in updates and updates["sale_price"] == 0:
        updates["sale_price"] = None
    for k, v in updates.items():
        setattr(product, k, v)

    variant_by_sku = {v.sku: v for v in product.variants}
    if payload.variants is not None:
        existing_by_id = {v.id: v for v in product.variants}
        for v_in in payload.variants:
            if v_in.id and v_in.id in existing_by_id:
                pv = existing_by_id[v_in.id]
                pv.sku = v_in.sku.strip()
                pv.color_name = v_in.color_name.strip()
                pv.color_hex = v_in.color_hex.strip()
                pv.size = v_in.size.strip()
                pv.price_override = v_in.price_override
                pv.sale_price_override = v_in.sale_price_override
                pv.is_active = v_in.is_active
                if pv.inventory:
                    delta = v_in.stock_quantity - pv.inventory.quantity_on_hand
                    pv.inventory.quantity_on_hand = v_in.stock_quantity
                    pv.inventory.low_stock_threshold = v_in.low_stock_threshold
                    if delta != 0:
                        db.add(
                            InventoryMovement(
                                inventory_id=pv.inventory.id,
                                delta=delta,
                                reason="product_edit_adjustment",
                                reference_type="product",
                                reference_id=str(product.id),
                                created_by_user_id=admin.id,
                            )
                        )
            else:
                pv = ProductVariant(
                    product_id=product.id,
                    sku=v_in.sku.strip(),
                    color_name=v_in.color_name.strip(),
                    color_hex=v_in.color_hex.strip(),
                    size=v_in.size.strip(),
                    price_override=v_in.price_override,
                    sale_price_override=v_in.sale_price_override,
                    is_active=v_in.is_active,
                )
                db.add(pv)
                db.flush()
                db.add(
                    Inventory(
                        variant_id=pv.id,
                        quantity_on_hand=v_in.stock_quantity,
                        quantity_reserved=0,
                        low_stock_threshold=v_in.low_stock_threshold,
                    )
                )
            variant_by_sku[pv.sku] = pv

    if payload.images is not None:
        for old_img in list(product.images):
            db.delete(old_img)
        db.flush()
        for idx, img in enumerate(payload.images):
            linked = variant_by_sku.get(img.variant_sku) if img.variant_sku else None
            db.add(
                ProductImage(
                    product_id=product.id,
                    variant_id=linked.id if linked else None,
                    url=img.url.strip(),
                    alt_text=img.alt_text.strip(),
                    is_primary=img.is_primary or idx == 0,
                    sort_order=img.sort_order if img.sort_order is not None else idx,
                )
            )

    record_audit_log(db, "product.updated", "product", str(product.id), admin.id, get_client_ip(request))
    db.commit()
    return admin_get_product(product.id, admin, db)


@router.delete("/products/{product_id}")
def admin_delete_product(
    product_id: int,
    request: Request,
    admin: User = Depends(require_permission("products.manage")),
    db: Session = Depends(get_db),
):
    product = db.scalar(select(Product).where(Product.id == product_id, Product.is_deleted.is_(False)))
    if not product:
        raise AppError("Product not found.", status_code=404, error_code="PRODUCT_NOT_FOUND")
    product.is_deleted = True
    product.is_published = False
    product.deleted_at = datetime.now(timezone.utc)
    record_audit_log(db, "product.soft_deleted", "product", str(product.id), admin.id, get_client_ip(request))
    db.commit()
    return ok(message="Product archived.")


# ---------------------------------------------------------------------------
# Categories & Collections
# ---------------------------------------------------------------------------
@router.get("/categories")
def admin_list_categories(_admin: User = Depends(require_permission("categories.manage")), db: Session = Depends(get_db)):
    rows = db.scalars(select(Category).where(Category.is_deleted.is_(False)).order_by(Category.sort_order, Category.name)).all()
    return ok([{"id": c.id, "name": c.name, "slug": c.slug, "description": c.description, "image_url": c.image_url, "sort_order": c.sort_order, "is_active": c.is_active} for c in rows])


@router.post("/categories", status_code=201)
def admin_create_category(payload: CategoryIn, admin: User = Depends(require_permission("categories.manage")), db: Session = Depends(get_db)):
    slug = payload.slug.strip().lower()
    if db.scalar(select(Category).where(Category.slug == slug)):
        raise AppError("Category slug already exists.", status_code=409, error_code="SLUG_EXISTS")
    cat = Category(**{**payload.model_dump(), "slug": slug})
    db.add(cat)
    db.commit()
    db.refresh(cat)
    return ok({"id": cat.id, "name": cat.name, "slug": cat.slug}, message="Category created.")


@router.put("/categories/{category_id}")
def admin_update_category(category_id: int, payload: CategoryIn, admin: User = Depends(require_permission("categories.manage")), db: Session = Depends(get_db)):
    cat = db.get(Category, category_id)
    if not cat or cat.is_deleted:
        raise AppError("Category not found.", status_code=404)
    for k, v in payload.model_dump().items():
        setattr(cat, k, v.strip().lower() if k == "slug" else v)
    db.commit()
    return ok({"id": cat.id, "name": cat.name, "slug": cat.slug}, message="Category updated.")


@router.delete("/categories/{category_id}")
def admin_delete_category(category_id: int, admin: User = Depends(require_permission("categories.manage")), db: Session = Depends(get_db)):
    cat = db.get(Category, category_id)
    if not cat or cat.is_deleted:
        raise AppError("Category not found.", status_code=404)
    cat.is_deleted = True
    cat.is_active = False
    cat.deleted_at = datetime.now(timezone.utc)
    db.commit()
    return ok(message="Category archived.")


@router.get("/collections")
def admin_list_collections(_admin: User = Depends(require_permission("collections.manage")), db: Session = Depends(get_db)):
    rows = db.scalars(select(Collection).where(Collection.is_deleted.is_(False)).order_by(Collection.sort_order, Collection.name)).all()
    return ok([{"id": c.id, "name": c.name, "slug": c.slug, "tagline": c.tagline, "description": c.description, "hero_image_url": c.hero_image_url, "is_featured": c.is_featured, "is_active": c.is_active, "sort_order": c.sort_order} for c in rows])


@router.post("/collections", status_code=201)
def admin_create_collection(payload: CollectionIn, admin: User = Depends(require_permission("collections.manage")), db: Session = Depends(get_db)):
    slug = payload.slug.strip().lower()
    if db.scalar(select(Collection).where(Collection.slug == slug)):
        raise AppError("Collection slug already exists.", status_code=409)
    col = Collection(**{**payload.model_dump(), "slug": slug})
    db.add(col)
    db.commit()
    db.refresh(col)
    return ok({"id": col.id, "name": col.name, "slug": col.slug}, message="Collection created.")


@router.put("/collections/{collection_id}")
def admin_update_collection(collection_id: int, payload: CollectionIn, admin: User = Depends(require_permission("collections.manage")), db: Session = Depends(get_db)):
    col = db.get(Collection, collection_id)
    if not col or col.is_deleted:
        raise AppError("Collection not found.", status_code=404)
    for k, v in payload.model_dump().items():
        setattr(col, k, v.strip().lower() if k == "slug" else v)
    db.commit()
    return ok({"id": col.id, "name": col.name, "slug": col.slug}, message="Collection updated.")


@router.delete("/collections/{collection_id}")
def admin_delete_collection(collection_id: int, admin: User = Depends(require_permission("collections.manage")), db: Session = Depends(get_db)):
    col = db.get(Collection, collection_id)
    if not col or col.is_deleted:
        raise AppError("Collection not found.", status_code=404)
    col.is_deleted = True
    col.is_active = False
    col.deleted_at = datetime.now(timezone.utc)
    db.commit()
    return ok(message="Collection archived.")


# ---------------------------------------------------------------------------
# Inventory Management
# ---------------------------------------------------------------------------
@router.get("/inventory")
def admin_list_inventory(
    low_only: bool = Query(default=False),
    _admin: User = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
):
    rows = db.scalars(
        select(Inventory)
        .options(selectinload(Inventory.variant).selectinload(ProductVariant.product), selectinload(Inventory.movements))
        .order_by(Inventory.quantity_on_hand.asc())
    ).all()
    items = []
    for inv in rows:
        if not inv.variant or not inv.variant.product or inv.variant.product.is_deleted:
            continue
        if low_only and inv.available_quantity > inv.low_stock_threshold:
            continue
        items.append(
            {
                "id": inv.id,
                "variant_id": inv.variant_id,
                "sku": inv.variant.sku,
                "product_title": inv.variant.product.title,
                "color_name": inv.variant.color_name,
                "color_hex": inv.variant.color_hex,
                "size": inv.variant.size,
                "quantity_on_hand": inv.quantity_on_hand,
                "quantity_reserved": inv.quantity_reserved,
                "available_quantity": inv.available_quantity,
                "low_stock_threshold": inv.low_stock_threshold,
                "recent_movements": [
                    {
                        "id": m.id,
                        "delta": m.delta,
                        "reason": m.reason,
                        "reference_id": m.reference_id,
                        "notes": m.notes,
                        "created_at": m.created_at.isoformat() if m.created_at else None,
                    }
                    for m in inv.movements[:5]
                ],
            }
        )
    return ok(items)


@router.post("/inventory/{inventory_id}/adjust")
def admin_adjust_inventory(
    inventory_id: int,
    payload: AdminInventoryAdjust,
    request: Request,
    admin: User = Depends(require_permission("inventory.manage")),
    db: Session = Depends(get_db),
):
    inv = db.get(Inventory, inventory_id)
    if not inv:
        raise AppError("Inventory record not found.", status_code=404)
    new_qty = inv.quantity_on_hand + payload.delta
    if new_qty < 0:
        raise AppError("Stock cannot drop below zero.", status_code=400, error_code="NEGATIVE_STOCK")

    inv.quantity_on_hand = new_qty
    if payload.low_stock_threshold is not None:
        inv.low_stock_threshold = payload.low_stock_threshold
    db.add(
        InventoryMovement(
            inventory_id=inv.id,
            delta=payload.delta,
            reason=payload.reason,
            reference_type="admin_adjustment",
            notes=payload.notes,
            created_by_user_id=admin.id,
        )
    )
    record_audit_log(db, "inventory.adjusted", "inventory", str(inv.id), admin.id, get_client_ip(request), {"delta": payload.delta, "new_qty": new_qty})
    db.commit()
    return ok({"id": inv.id, "quantity_on_hand": inv.quantity_on_hand, "available_quantity": inv.available_quantity}, message="Inventory updated.")


# ---------------------------------------------------------------------------
# Orders & Returns Management
# ---------------------------------------------------------------------------
@router.get("/orders")
def admin_list_orders(
    status: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    _admin: User = Depends(require_permission("orders.manage")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Order)
        .options(selectinload(Order.items), selectinload(Order.payments))
        .order_by(Order.created_at.desc())
    )
    if status:
        stmt = stmt.where(Order.status == status.strip().lower())
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Order.order_number.ilike(term),
                Order.customer_name.ilike(term),
                Order.customer_email.ilike(term),
                Order.tracking_number.ilike(term),
            )
        )
    rows = db.scalars(stmt).all()
    total = len(rows)
    offset = (page - 1) * page_size
    return ok(
        [serialize_order(o) for o in rows[offset : offset + page_size]],
        meta={"page": page, "page_size": page_size, "total": total, "total_pages": max(1, math.ceil(total / page_size))},
    )


@router.patch("/orders/{order_id}")
def admin_update_order(
    order_id: int,
    payload: AdminOrderUpdate,
    request: Request,
    admin: User = Depends(require_permission("orders.manage")),
    db: Session = Depends(get_db),
):
    order = db.scalar(
        select(Order).options(selectinload(Order.items), selectinload(Order.payments)).where(Order.id == order_id)
    )
    if not order:
        raise AppError("Order not found.", status_code=404)

    prev_status = order.status
    if payload.status:
        new_status = payload.status.strip().lower()
        if new_status not in ORDER_STATUSES:
            raise AppError(f"Invalid status. Allowed: {', '.join(ORDER_STATUSES)}", status_code=400)
        order.status = new_status
        if new_status == "delivered" and not order.delivered_at:
            order.delivered_at = datetime.now(timezone.utc)
        if new_status == "cancelled" and prev_status != "cancelled":
            restore_order_stock(db, order, reason="order_cancelled_admin", actor_user_id=admin.id)

    if payload.courier_name is not None:
        order.courier_name = payload.courier_name.strip() or None
    if payload.tracking_number is not None:
        order.tracking_number = payload.tracking_number.strip() or None
    if payload.admin_notes is not None:
        order.admin_notes = payload.admin_notes.strip() or None

    if payload.payment_status:
        ps = payload.payment_status.strip().lower()
        if ps not in PAYMENT_STATUSES:
            raise AppError("Invalid payment status.", status_code=400)
        if order.payments:
            order.payments[0].status = ps
            if ps == "paid" and not order.payments[0].paid_at:
                order.payments[0].paid_at = datetime.now(timezone.utc)

    if order.user_id and payload.status and payload.status != prev_status:
        db.add(
            Notification(
                user_id=order.user_id,
                title=f"Order {order.order_number} — {order.status.replace('_', ' ').title()}",
                message=f"Your order status is now '{order.status.replace('_', ' ')}'."
                + (f" Tracking: {order.tracking_number} ({order.courier_name or 'Courier'})." if order.tracking_number else ""),
            )
        )

    record_audit_log(
        db,
        "order.updated",
        "order",
        order.order_number,
        admin.id,
        get_client_ip(request),
        {"prev_status": prev_status, "new_status": order.status, "tracking": order.tracking_number},
    )
    db.commit()
    db.refresh(order)
    return ok(serialize_order(order), message="Order updated.")


@router.get("/returns")
def admin_list_returns(_admin: User = Depends(require_permission("orders.manage")), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(ReturnRequest).options(selectinload(ReturnRequest.order)).order_by(ReturnRequest.created_at.desc())
    ).all()
    return ok(
        [
            {
                "id": r.id,
                "order_id": r.order_id,
                "order_number": r.order.order_number if r.order else None,
                "customer_email": r.order.customer_email if r.order else None,
                "reason": r.reason,
                "details": r.details,
                "status": r.status,
                "refund_amount": float(r.refund_amount) if r.refund_amount is not None else None,
                "admin_response": r.admin_response,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    )


@router.patch("/returns/{return_id}")
def admin_update_return(
    return_id: int,
    payload: AdminReturnUpdate,
    request: Request,
    admin: User = Depends(require_permission("orders.manage")),
    db: Session = Depends(get_db),
):
    ret = db.scalar(
        select(ReturnRequest).options(selectinload(ReturnRequest.order).selectinload(Order.items)).where(ReturnRequest.id == return_id)
    )
    if not ret:
        raise AppError("Return request not found.", status_code=404)
    prev = ret.status
    ret.status = payload.status
    if payload.refund_amount is not None:
        ret.refund_amount = payload.refund_amount
    if payload.admin_response is not None:
        ret.admin_response = payload.admin_response.strip()

    if ret.order:
        if payload.status == "received" and prev != "received":
            restore_order_stock(db, ret.order, reason="return_restock", actor_user_id=admin.id)
            ret.order.status = "returned"
        elif payload.status == "refunded":
            ret.order.status = "refunded"

    record_audit_log(db, "return.updated", "return", str(ret.id), admin.id, get_client_ip(request), {"status": payload.status})
    db.commit()
    return ok({"id": ret.id, "status": ret.status}, message="Return request updated.")


# ---------------------------------------------------------------------------
# Customers
# ---------------------------------------------------------------------------
@router.get("/customers")
def admin_list_customers(
    search: Optional[str] = Query(default=None),
    _admin: User = Depends(require_permission("customers.view")),
    db: Session = Depends(get_db),
):
    stmt = (
        select(User)
        .options(selectinload(User.user_roles).selectinload(UserRole.role), selectinload(User.orders))
        .where(User.is_deleted.is_(False))
        .order_by(User.created_at.desc())
    )
    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(or_(User.full_name.ilike(term), User.email.ilike(term), User.phone.ilike(term)))
    users = db.scalars(stmt).all()
    return ok(
        [
            {
                "id": u.id,
                "full_name": u.full_name,
                "email": u.email,
                "phone": u.phone,
                "is_active": u.is_active,
                "roles": u.role_names,
                "order_count": len(u.orders),
                "total_spent": float(sum((o.total_amount for o in u.orders if o.status != "cancelled"), 0)),
                "created_at": u.created_at.isoformat() if u.created_at else None,
            }
            for u in users
        ]
    )


# ---------------------------------------------------------------------------
# Reviews Moderation
# ---------------------------------------------------------------------------
@router.get("/reviews")
def admin_list_reviews(_admin: User = Depends(require_permission("reviews.moderate")), db: Session = Depends(get_db)):
    rows = db.scalars(select(Review).options(selectinload(Review.product)).order_by(Review.created_at.desc())).all()
    return ok(
        [
            {
                "id": r.id,
                "product_id": r.product_id,
                "product_title": r.product.title if r.product else None,
                "author_name": r.author_name,
                "rating": r.rating,
                "title": r.title,
                "comment": r.comment,
                "is_verified_purchase": r.is_verified_purchase,
                "is_approved": r.is_approved,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    )


@router.patch("/reviews/{review_id}")
def admin_moderate_review(
    review_id: int,
    is_approved: bool = Query(...),
    admin: User = Depends(require_permission("reviews.moderate")),
    db: Session = Depends(get_db),
):
    rev = db.get(Review, review_id)
    if not rev:
        raise AppError("Review not found.", status_code=404)
    rev.is_approved = is_approved
    record_audit_log(db, "review.moderated", "review", str(rev.id), admin.id, details={"is_approved": is_approved})
    db.commit()
    return ok({"id": rev.id, "is_approved": rev.is_approved}, message="Review moderation status saved.")


@router.delete("/reviews/{review_id}")
def admin_delete_review(review_id: int, admin: User = Depends(require_permission("reviews.moderate")), db: Session = Depends(get_db)):
    rev = db.get(Review, review_id)
    if not rev:
        raise AppError("Review not found.", status_code=404)
    db.delete(rev)
    db.commit()
    return ok(message="Review deleted.")


# ---------------------------------------------------------------------------
# Coupons
# ---------------------------------------------------------------------------
@router.get("/coupons")
def admin_list_coupons(_admin: User = Depends(require_permission("coupons.manage")), db: Session = Depends(get_db)):
    rows = db.scalars(select(Coupon).order_by(Coupon.created_at.desc())).all()
    return ok(
        [
            {
                "id": c.id,
                "code": c.code,
                "description": c.description,
                "discount_type": c.discount_type,
                "discount_value": float(c.discount_value),
                "min_order_amount": float(c.min_order_amount),
                "max_discount_amount": float(c.max_discount_amount) if c.max_discount_amount is not None else None,
                "usage_limit": c.usage_limit,
                "usage_count": c.usage_count,
                "starts_at": c.starts_at.isoformat() if c.starts_at else None,
                "expires_at": c.expires_at.isoformat() if c.expires_at else None,
                "is_active": c.is_active,
            }
            for c in rows
        ]
    )


@router.post("/coupons", status_code=201)
def admin_create_coupon(payload: AdminCouponIn, admin: User = Depends(require_permission("coupons.manage")), db: Session = Depends(get_db)):
    code = payload.code.strip().upper()
    if db.scalar(select(Coupon).where(Coupon.code == code)):
        raise AppError("Coupon code already exists.", status_code=409)
    coupon = Coupon(**{**payload.model_dump(), "code": code})
    db.add(coupon)
    record_audit_log(db, "coupon.created", "coupon", code, admin.id)
    db.commit()
    db.refresh(coupon)
    return ok({"id": coupon.id, "code": coupon.code}, message="Coupon created.")


@router.put("/coupons/{coupon_id}")
def admin_update_coupon(coupon_id: int, payload: AdminCouponIn, admin: User = Depends(require_permission("coupons.manage")), db: Session = Depends(get_db)):
    coupon = db.get(Coupon, coupon_id)
    if not coupon:
        raise AppError("Coupon not found.", status_code=404)
    for k, v in payload.model_dump().items():
        setattr(coupon, k, v.strip().upper() if k == "code" else v)
    db.commit()
    return ok({"id": coupon.id, "code": coupon.code}, message="Coupon updated.")


@router.delete("/coupons/{coupon_id}")
def admin_delete_coupon(coupon_id: int, admin: User = Depends(require_permission("coupons.manage")), db: Session = Depends(get_db)):
    coupon = db.get(Coupon, coupon_id)
    if not coupon:
        raise AppError("Coupon not found.", status_code=404)
    db.delete(coupon)
    db.commit()
    return ok(message="Coupon deleted.")


# ---------------------------------------------------------------------------
# Newsletter & Contact Inquiries
# ---------------------------------------------------------------------------
@router.get("/newsletter")
def admin_list_newsletter(_admin: User = Depends(require_permission("newsletter.manage")), db: Session = Depends(get_db)):
    rows = db.scalars(select(NewsletterSubscriber).order_by(NewsletterSubscriber.created_at.desc())).all()
    return ok(
        [
            {
                "id": s.id,
                "email": s.email,
                "full_name": s.full_name,
                "source": s.source,
                "is_active": s.is_active,
                "created_at": s.created_at.isoformat() if s.created_at else None,
            }
            for s in rows
        ]
    )


@router.get("/newsletter/export")
def admin_export_newsletter(_admin: User = Depends(require_permission("newsletter.manage")), db: Session = Depends(get_db)):
    rows = db.scalars(select(NewsletterSubscriber).where(NewsletterSubscriber.is_active.is_(True)).order_by(NewsletterSubscriber.created_at.desc())).all()
    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow(["email", "full_name", "source", "subscribed_at"])
    for s in rows:
        writer.writerow([s.email, s.full_name or "", s.source, s.created_at.isoformat() if s.created_at else ""])
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=himalayan-newsletter-subscribers.csv"},
    )


@router.delete("/newsletter/{subscriber_id}")
def admin_remove_subscriber(subscriber_id: int, _admin: User = Depends(require_permission("newsletter.manage")), db: Session = Depends(get_db)):
    sub = db.get(NewsletterSubscriber, subscriber_id)
    if not sub:
        raise AppError("Subscriber not found.", status_code=404)
    db.delete(sub)
    db.commit()
    return ok(message="Subscriber removed.")


@router.get("/inquiries")
def admin_list_inquiries(_admin: User = Depends(require_permission("customers.view")), db: Session = Depends(get_db)):
    rows = db.scalars(select(ContactMessage).order_by(ContactMessage.created_at.desc())).all()
    return ok(
        [
            {
                "id": m.id,
                "full_name": m.full_name,
                "email": m.email,
                "phone": m.phone,
                "subject": m.subject,
                "message": m.message,
                "status": m.status,
                "created_at": m.created_at.isoformat() if m.created_at else None,
            }
            for m in rows
        ]
    )


# ---------------------------------------------------------------------------
# CMS & Store Settings
# ---------------------------------------------------------------------------
@router.get("/settings")
def admin_get_settings(_admin: User = Depends(require_permission("cms.manage")), db: Session = Depends(get_db)):
    rows = db.scalars(select(StoreSetting).order_by(StoreSetting.key)).all()
    out = {}
    for r in rows:
        try:
            out[r.key] = {"value": json.loads(r.value_json), "category": r.category, "is_public": r.is_public}
        except Exception:
            out[r.key] = {"value": r.value_json, "category": r.category, "is_public": r.is_public}
    return ok(out)


@router.put("/settings/{key}")
def admin_update_setting(
    key: str,
    payload: StoreSettingUpdate,
    request: Request,
    admin: User = Depends(require_permission("cms.manage")),
    db: Session = Depends(get_db),
):
    if key != "homepage_cms" and "settings.manage" not in admin.permission_codes and "super_admin" not in admin.role_names:
        raise AppError("Super Admin permission is required to modify store settings.", status_code=403, error_code="FORBIDDEN")

    setting = db.scalar(select(StoreSetting).where(StoreSetting.key == key))
    if not setting:
        setting = StoreSetting(
            key=key,
            value_json=json.dumps(payload.value),
            category=payload.category or "general",
            is_public=payload.is_public if payload.is_public is not None else True,
        )
        db.add(setting)
    else:
        setting.value_json = json.dumps(payload.value)
        if payload.category is not None:
            setting.category = payload.category
        if payload.is_public is not None:
            setting.is_public = payload.is_public

    record_audit_log(db, "setting.updated", "store_setting", key, admin.id, get_client_ip(request))
    db.commit()
    return ok({"key": key, "value": payload.value}, message="Configuration saved.")


# ---------------------------------------------------------------------------
# Admin Users, Roles & Audit Logs (Super Admin Only)
# ---------------------------------------------------------------------------
@router.get("/users")
def admin_list_staff(_admin: User = Depends(require_permission("users.manage")), db: Session = Depends(get_db)):
    users = db.scalars(
        select(User)
        .options(selectinload(User.user_roles).selectinload(UserRole.role))
        .where(User.is_deleted.is_(False))
        .order_by(User.id.asc())
    ).all()
    roles = db.scalars(select(Role).order_by(Role.id.asc())).all()
    return ok(
        {
            "users": [
                {
                    "id": u.id,
                    "full_name": u.full_name,
                    "email": u.email,
                    "phone": u.phone,
                    "is_active": u.is_active,
                    "roles": u.role_names,
                    "last_login_at": u.last_login_at.isoformat() if u.last_login_at else None,
                }
                for u in users
            ],
            "roles": [{"id": r.id, "name": r.name, "description": r.description} for r in roles],
        }
    )


@router.post("/users", status_code=201)
def admin_create_staff(
    payload: AdminUserCreate,
    request: Request,
    admin: User = Depends(require_permission("users.manage")),
    db: Session = Depends(get_db),
):
    email = payload.email.strip().lower()
    if db.scalar(select(User).where(User.email == email)):
        raise AppError("Email already registered.", status_code=409)
    role = db.scalar(select(Role).where(Role.name == payload.role_name))
    if not role:
        raise AppError("Role not found.", status_code=404)

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        phone=payload.phone,
        is_active=True,
        is_verified=True,
    )
    db.add(user)
    db.flush()
    db.add(UserRole(user_id=user.id, role_id=role.id))
    record_audit_log(db, "admin_user.created", "user", str(user.id), admin.id, get_client_ip(request), {"role": role.name})
    db.commit()
    return ok({"id": user.id, "email": user.email, "roles": [role.name]}, message="Admin user created.")


@router.patch("/users/{user_id}/role")
def admin_update_user_role(
    user_id: int,
    payload: AdminUserRoleUpdate,
    request: Request,
    admin: User = Depends(require_permission("users.manage")),
    db: Session = Depends(get_db),
):
    target = db.scalar(select(User).options(selectinload(User.user_roles)).where(User.id == user_id))
    if not target:
        raise AppError("User not found.", status_code=404)
    role = db.scalar(select(Role).where(Role.name == payload.role_name))
    if not role:
        raise AppError("Role not found.", status_code=404)

    for ur in list(target.user_roles):
        db.delete(ur)
    db.flush()
    db.add(UserRole(user_id=target.id, role_id=role.id))
    if payload.is_active is not None:
        target.is_active = payload.is_active

    record_audit_log(db, "admin_user.role_updated", "user", str(target.id), admin.id, get_client_ip(request), {"role": role.name})
    db.commit()
    return ok({"id": target.id, "role": role.name, "is_active": target.is_active}, message="User role updated.")


@router.get("/audit-logs")
def admin_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    _admin: User = Depends(require_permission("users.manage")),
    db: Session = Depends(get_db),
):
    rows = db.scalars(select(AuditLog).order_by(AuditLog.created_at.desc()).limit(limit)).all()
    return ok(
        [
            {
                "id": a.id,
                "actor_user_id": a.actor_user_id,
                "action": a.action,
                "entity_type": a.entity_type,
                "entity_id": a.entity_id,
                "ip_address": a.ip_address,
                "details": a.details_json,
                "created_at": a.created_at.isoformat() if a.created_at else None,
            }
            for a in rows
        ]
    )
