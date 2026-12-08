from typing import Optional

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_optional_user
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models import Order, OrderItem, Product, Review, User
from app.schemas.common import ok
from app.schemas.engagement import ReviewCreate

router = APIRouter(prefix="/reviews", tags=["Reviews"])


@router.get("")
def list_approved_reviews(
    product_id: Optional[int] = Query(default=None),
    limit: int = Query(default=12, ge=1, le=50),
    db: Session = Depends(get_db),
):
    stmt = (
        select(Review)
        .options(selectinload(Review.product))
        .where(Review.is_approved.is_(True))
        .order_by(Review.created_at.desc())
        .limit(limit)
    )
    if product_id is not None:
        stmt = stmt.where(Review.product_id == product_id)

    rows = db.scalars(stmt).all()
    return ok(
        [
            {
                "id": r.id,
                "product_id": r.product_id,
                "product_title": r.product.title if r.product else None,
                "product_slug": r.product.slug if r.product else None,
                "author_name": r.author_name,
                "rating": r.rating,
                "title": r.title,
                "comment": r.comment,
                "image_url": r.image_url,
                "is_verified_purchase": r.is_verified_purchase,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    )


@router.post("", status_code=201)
def submit_review(
    payload: ReviewCreate,
    db: Session = Depends(get_db),
    user: Optional[User] = Depends(get_optional_user),
):
    product = db.scalar(
        select(Product).where(Product.id == payload.product_id, Product.is_deleted.is_(False), Product.is_published.is_(True))
    )
    if not product:
        raise AppError("Product not found.", status_code=404, error_code="PRODUCT_NOT_FOUND")

    author_name = (payload.author_name or (user.full_name if user else "")).strip()
    if len(author_name) < 2:
        raise AppError("Please provide your name to submit a review.", status_code=400, error_code="AUTHOR_REQUIRED")

    verified_order_id = None
    if user:
        verified_order_id = db.scalar(
            select(Order.id)
            .join(OrderItem, OrderItem.order_id == Order.id)
            .where(
                Order.user_id == user.id,
                Order.status == "delivered",
                OrderItem.product_id == product.id,
            )
            .limit(1)
        )

    review = Review(
        product_id=product.id,
        user_id=user.id if user else None,
        order_id=verified_order_id,
        author_name=author_name,
        rating=payload.rating,
        title=payload.title.strip() if payload.title else None,
        comment=payload.comment.strip(),
        image_url=payload.image_url.strip() if payload.image_url else None,
        is_verified_purchase=verified_order_id is not None,
        is_approved=False,  # Moderated in Admin Dashboard before public display
    )
    db.add(review)
    db.commit()
    db.refresh(review)
    return ok(
        {
            "id": review.id,
            "is_verified_purchase": review.is_verified_purchase,
            "is_approved": review.is_approved,
        },
        message="Thank you for your review. It has been submitted for moderation.",
    )
