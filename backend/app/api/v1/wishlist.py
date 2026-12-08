from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models import Product, ProductVariant, User, Wishlist, WishlistItem
from app.schemas.cart import WishlistAddRequest
from app.schemas.common import ok
from app.services.catalog_serializer import serialize_product

router = APIRouter(prefix="/wishlist", tags=["Wishlist"])


def _get_or_create_wishlist(db: Session, user: User) -> Wishlist:
    wl = db.scalar(select(Wishlist).where(Wishlist.user_id == user.id))
    if not wl:
        wl = Wishlist(user_id=user.id)
        db.add(wl)
        db.commit()
        db.refresh(wl)
    return wl


@router.get("")
def get_wishlist(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    wl = _get_or_create_wishlist(db, user)
    items = db.scalars(
        select(WishlistItem)
        .options(
            selectinload(WishlistItem.product).selectinload(Product.images),
            selectinload(WishlistItem.product).selectinload(Product.category),
            selectinload(WishlistItem.product).selectinload(Product.collection),
            selectinload(WishlistItem.product).selectinload(Product.reviews),
            selectinload(WishlistItem.product)
            .selectinload(Product.variants)
            .selectinload(ProductVariant.inventory),
        )
        .where(WishlistItem.wishlist_id == wl.id)
        .order_by(WishlistItem.created_at.desc())
    ).all()

    return ok(
        [
            {
                "id": item.id,
                "product_id": item.product_id,
                "variant_id": item.variant_id,
                "product": serialize_product(item.product),
                "added_at": item.created_at.isoformat() if item.created_at else None,
            }
            for item in items
            if item.product and not item.product.is_deleted and item.product.is_published
        ]
    )


@router.post("", status_code=201)
def add_to_wishlist(
    payload: WishlistAddRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    product = db.scalar(
        select(Product).where(Product.id == payload.product_id, Product.is_deleted.is_(False), Product.is_published.is_(True))
    )
    if not product:
        raise AppError("Product not found.", status_code=404, error_code="PRODUCT_NOT_FOUND")

    wl = _get_or_create_wishlist(db, user)
    existing = db.scalar(
        select(WishlistItem).where(WishlistItem.wishlist_id == wl.id, WishlistItem.product_id == product.id)
    )
    if not existing:
        db.add(WishlistItem(wishlist_id=wl.id, product_id=product.id, variant_id=payload.variant_id))
        db.commit()
    return ok({"product_id": product.id, "saved": True}, message="Saved to your wishlist.")


@router.delete("/{product_id}")
def remove_from_wishlist(
    product_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    wl = _get_or_create_wishlist(db, user)
    existing = db.scalar(
        select(WishlistItem).where(WishlistItem.wishlist_id == wl.id, WishlistItem.product_id == product_id)
    )
    if existing:
        db.delete(existing)
        db.commit()
    return ok({"product_id": product_id, "saved": False}, message="Removed from your wishlist.")
