from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.exceptions import AppError
from app.models import Collection, Product
from app.schemas.common import ok

router = APIRouter(prefix="/collections", tags=["Collections"])


@router.get("")
def list_collections(db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Collection)
        .where(Collection.is_deleted.is_(False), Collection.is_active.is_(True))
        .order_by(Collection.sort_order.asc(), Collection.name.asc())
    ).all()

    counts = dict(
        db.execute(
            select(Product.collection_id, func.count(Product.id))
            .where(Product.is_deleted.is_(False), Product.is_published.is_(True))
            .group_by(Product.collection_id)
        ).all()
    )

    return ok(
        [
            {
                "id": c.id,
                "name": c.name,
                "slug": c.slug,
                "tagline": c.tagline,
                "description": c.description,
                "hero_image_url": c.hero_image_url or "/assets/images/hero-editorial.svg",
                "is_featured": c.is_featured,
                "product_count": int(counts.get(c.id, 0)),
            }
            for c in rows
        ]
    )


@router.get("/{slug}")
def get_collection(slug: str, db: Session = Depends(get_db)):
    col = db.scalar(
        select(Collection).where(
            Collection.slug == slug.strip().lower(),
            Collection.is_deleted.is_(False),
            Collection.is_active.is_(True),
        )
    )
    if not col:
        raise AppError("Collection not found.", status_code=404, error_code="COLLECTION_NOT_FOUND")
    return ok(
        {
            "id": col.id,
            "name": col.name,
            "slug": col.slug,
            "tagline": col.tagline,
            "description": col.description,
            "hero_image_url": col.hero_image_url or "/assets/images/hero-editorial.svg",
            "is_featured": col.is_featured,
        }
    )
