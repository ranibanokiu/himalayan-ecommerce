import math
from decimal import Decimal
from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, selectinload

from app.core.database import get_db
from app.core.exceptions import AppError
from app.models import Category, Collection, Inventory, Product, ProductVariant
from app.schemas.common import ok
from app.services.catalog_serializer import serialize_product

router = APIRouter(prefix="/products", tags=["Products"])


def _base_product_query():
    return (
        select(Product)
        .options(
            selectinload(Product.category),
            selectinload(Product.collection),
            selectinload(Product.variants).selectinload(ProductVariant.inventory),
            selectinload(Product.images),
            selectinload(Product.reviews),
        )
        .where(Product.is_deleted.is_(False), Product.is_published.is_(True))
    )


@router.get("")
def list_products(
    db: Session = Depends(get_db),
    search: Optional[str] = Query(default=None),
    category: Optional[str] = Query(default=None),
    collection: Optional[str] = Query(default=None),
    color: Optional[str] = Query(default=None),
    min_price: Optional[Decimal] = Query(default=None, ge=0),
    max_price: Optional[Decimal] = Query(default=None, ge=0),
    in_stock: Optional[bool] = Query(default=None),
    best_seller: Optional[bool] = Query(default=None),
    new_arrival: Optional[bool] = Query(default=None),
    featured: Optional[bool] = Query(default=None),
    sort: str = Query(default="newest", pattern="^(newest|popularity|price_asc|price_desc)$"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=12, ge=1, le=48),
):
    stmt = _base_product_query()

    if search:
        term = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                Product.title.ilike(term),
                Product.short_description.ilike(term),
                Product.description.ilike(term),
                Product.sku.ilike(term),
                Product.material.ilike(term),
            )
        )

    if category:
        stmt = stmt.join(Category, Category.id == Product.category_id).where(Category.slug == category.strip().lower())

    if collection:
        stmt = stmt.join(Collection, Collection.id == Product.collection_id).where(
            Collection.slug == collection.strip().lower()
        )

    if best_seller is not None:
        stmt = stmt.where(Product.is_best_seller.is_(best_seller))
    if new_arrival is not None:
        stmt = stmt.where(Product.is_new_arrival.is_(new_arrival))
    if featured is not None:
        stmt = stmt.where(Product.is_featured.is_(featured))

    effective_col = func.coalesce(Product.sale_price, Product.base_price)
    if min_price is not None:
        stmt = stmt.where(effective_col >= min_price)
    if max_price is not None:
        stmt = stmt.where(effective_col <= max_price)

    if color or in_stock is True:
        v_sub = select(ProductVariant.product_id).where(ProductVariant.is_active.is_(True))
        if color:
            v_sub = v_sub.where(ProductVariant.color_name.ilike(f"%{color.strip()}%"))
        if in_stock is True:
            v_sub = v_sub.join(Inventory, Inventory.variant_id == ProductVariant.id).where(
                (Inventory.quantity_on_hand - Inventory.quantity_reserved) > 0
            )
        stmt = stmt.where(Product.id.in_(v_sub))

    if sort == "popularity":
        stmt = stmt.order_by(Product.popularity_score.desc(), Product.created_at.desc())
    elif sort == "price_asc":
        stmt = stmt.order_by(effective_col.asc(), Product.id.desc())
    elif sort == "price_desc":
        stmt = stmt.order_by(effective_col.desc(), Product.id.desc())
    else:
        stmt = stmt.order_by(Product.created_at.desc(), Product.id.desc())

    all_matching = db.scalars(stmt).all()
    if in_stock is False:
        all_matching = [
            p
            for p in all_matching
            if sum((v.inventory.available_quantity if v.inventory else 0) for v in p.variants if v.is_active) <= 0
        ]

    total = len(all_matching)
    total_pages = max(1, math.ceil(total / page_size))
    offset = (page - 1) * page_size
    page_items = all_matching[offset : offset + page_size]

    # Available colors for filter UI
    color_rows = db.execute(
        select(ProductVariant.color_name, ProductVariant.color_hex)
        .join(Product, Product.id == ProductVariant.product_id)
        .where(Product.is_published.is_(True), Product.is_deleted.is_(False), ProductVariant.is_active.is_(True))
        .distinct()
    ).all()

    return ok(
        [serialize_product(p) for p in page_items],
        meta={
            "page": page,
            "page_size": page_size,
            "total": total,
            "total_pages": total_pages,
            "available_colors": [{"name": r.color_name, "hex": r.color_hex} for r in color_rows],
        },
    )


@router.get("/{slug_or_id}")
def get_product_detail(slug_or_id: str, db: Session = Depends(get_db)):
    stmt = _base_product_query()
    if slug_or_id.isdigit():
        product = db.scalar(stmt.where(Product.id == int(slug_or_id)))
    else:
        product = db.scalar(stmt.where(Product.slug == slug_or_id.strip().lower()))

    if not product:
        raise AppError("Product not found.", status_code=404, error_code="PRODUCT_NOT_FOUND")

    related = db.scalars(
        _base_product_query()
        .where(Product.category_id == product.category_id, Product.id != product.id)
        .order_by(Product.popularity_score.desc())
        .limit(4)
    ).all()

    data = serialize_product(product, include_reviews=True)
    data["related_products"] = [serialize_product(r) for r in related]
    return ok(data)
