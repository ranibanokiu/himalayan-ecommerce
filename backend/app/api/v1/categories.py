from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import AppError
from app.models import Category, Product
from app.schemas.common import ok

router = APIRouter(prefix="/categories", tags=["Categories"])


@router.get("")
def list_categories(db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Category)
        .where(Category.is_deleted.is_(False), Category.is_active.is_(True))
        .order_by(Category.sort_order.asc(), Category.name.asc())
    ).all()

    counts = dict(
        db.execute(
            select(Product.category_id, func.count(Product.id))
            .where(Product.is_deleted.is_(False), Product.is_published.is_(True))
            .group_by(Product.category_id)
        ).all()
    )

    return ok(
        [
            {
                "id": c.id,
                "name": c.name,
                "slug": c.slug,
                "description": c.description,
                "image_url": c.image_url or "/assets/images/cat-tote.svg",
                "sort_order": c.sort_order,
                "product_count": int(counts.get(c.id, 0)),
            }
            for c in rows
        ]
    )


@router.get("/{slug}")
def get_category(slug: str, db: Session = Depends(get_db)):
    cat = db.scalar(
        select(Category).where(
            Category.slug == slug.strip().lower(),
            Category.is_deleted.is_(False),
            Category.is_active.is_(True),
        )
    )
    if not cat:
        raise AppError("Category not found.", status_code=404, error_code="CATEGORY_NOT_FOUND")
    return ok(
        {
            "id": cat.id,
            "name": cat.name,
            "slug": cat.slug,
            "description": cat.description,
            "image_url": cat.image_url or "/assets/images/cat-tote.svg",
        }
    )
