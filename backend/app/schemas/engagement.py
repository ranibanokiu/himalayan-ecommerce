from datetime import datetime
from decimal import Decimal
from typing import Any, Optional

from pydantic import BaseModel, EmailStr, Field


class ReviewCreate(BaseModel):
    product_id: int
    rating: int = Field(ge=1, le=5)
    title: Optional[str] = Field(default=None, max_length=180)
    comment: str = Field(min_length=8, max_length=2000)
    author_name: Optional[str] = Field(default=None, max_length=140)
    image_url: Optional[str] = Field(default=None, max_length=500)


class NewsletterSubscribeRequest(BaseModel):
    email: EmailStr
    full_name: Optional[str] = Field(default=None, max_length=140)
    source: str = Field(default="website", max_length=60)


class ContactMessageCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=160)
    email: EmailStr
    phone: Optional[str] = Field(default=None, max_length=40)
    subject: str = Field(min_length=3, max_length=200)
    message: str = Field(min_length=10, max_length=3000)


class AdminOrderUpdate(BaseModel):
    status: Optional[str] = None
    courier_name: Optional[str] = Field(default=None, max_length=120)
    tracking_number: Optional[str] = Field(default=None, max_length=120)
    payment_status: Optional[str] = None
    admin_notes: Optional[str] = Field(default=None, max_length=2000)


class AdminInventoryAdjust(BaseModel):
    delta: int
    reason: str = Field(default="manual_adjustment", max_length=80)
    notes: Optional[str] = Field(default=None, max_length=500)
    low_stock_threshold: Optional[int] = Field(default=None, ge=0)


class AdminCouponIn(BaseModel):
    code: str = Field(min_length=2, max_length=64)
    description: Optional[str] = None
    discount_type: str = Field(pattern="^(percentage|fixed)$")
    discount_value: Decimal = Field(gt=0)
    min_order_amount: Decimal = Field(default=Decimal("0.00"), ge=0)
    max_discount_amount: Optional[Decimal] = Field(default=None, ge=0)
    usage_limit: Optional[int] = Field(default=None, ge=1)
    starts_at: Optional[datetime] = None
    expires_at: Optional[datetime] = None
    is_active: bool = True


class AdminReturnUpdate(BaseModel):
    status: str = Field(pattern="^(requested|approved|rejected|received|refunded)$")
    refund_amount: Optional[Decimal] = Field(default=None, ge=0)
    admin_response: Optional[str] = Field(default=None, max_length=1000)


class AdminUserCreate(BaseModel):
    full_name: str = Field(min_length=2, max_length=180)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: Optional[str] = None
    role_name: str = Field(pattern="^(super_admin|store_manager|order_manager)$")


class AdminUserRoleUpdate(BaseModel):
    role_name: str = Field(pattern="^(super_admin|store_manager|order_manager|customer)$")
    is_active: Optional[bool] = None


class StoreSettingUpdate(BaseModel):
    value: dict[str, Any]
    category: Optional[str] = None
    is_public: Optional[bool] = None
