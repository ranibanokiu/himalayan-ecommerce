from decimal import Decimal
from typing import Optional

from pydantic import BaseModel, Field


class CartItemAdd(BaseModel):
    product_id: int
    variant_id: int
    quantity: int = Field(default=1, ge=1, le=20)


class CartItemUpdate(BaseModel):
    quantity: int = Field(ge=0, le=20)


class CartCouponApply(BaseModel):
    code: str = Field(min_length=2, max_length=64)


class CartShippingSelect(BaseModel):
    shipping_method_id: int


class CouponValidateRequest(BaseModel):
    code: str = Field(min_length=2, max_length=64)
    subtotal: Decimal = Field(ge=0)


class WishlistAddRequest(BaseModel):
    product_id: int
    variant_id: Optional[int] = None
