from fastapi import APIRouter, Depends
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.schemas.cart import CouponValidateRequest
from app.schemas.common import ok
from app.services.cart_service import validate_coupon_for_subtotal

router = APIRouter(prefix="/coupons", tags=["Coupons"])


@router.post("/validate")
def validate_coupon(payload: CouponValidateRequest, db: Session = Depends(get_db)):
    coupon, discount = validate_coupon_for_subtotal(db, payload.code, payload.subtotal)
    return ok(
        {
            "code": coupon.code,
            "description": coupon.description,
            "discount_type": coupon.discount_type,
            "discount_value": float(coupon.discount_value),
            "discount_amount": float(discount),
            "min_order_amount": float(coupon.min_order_amount),
        },
        message=f"Coupon {coupon.code} is valid.",
    )
