from typing import List, Optional

from pydantic import BaseModel, EmailStr, Field


class DirectOrderItemIn(BaseModel):
    variant_id: int
    quantity: int = Field(ge=1, le=20)


class CheckoutOrderCreate(BaseModel):
    customer_name: str = Field(min_length=2, max_length=180)
    customer_email: EmailStr
    customer_phone: str = Field(min_length=7, max_length=40)
    shipping_address_line1: str = Field(min_length=4, max_length=255)
    shipping_address_line2: Optional[str] = Field(default=None, max_length=255)
    shipping_city: str = Field(min_length=2, max_length=120)
    shipping_province: Optional[str] = Field(default=None, max_length=120)
    shipping_postal_code: str = Field(min_length=3, max_length=30)
    shipping_country: str = Field(default="Pakistan", max_length=80)
    shipping_method_id: Optional[int] = None
    coupon_code: Optional[str] = None
    payment_method: str = Field(default="cod", pattern="^(cod|bank_transfer|online_gateway)$")
    customer_notes: Optional[str] = Field(default=None, max_length=1000)
    items: Optional[List[DirectOrderItemIn]] = None


class OrderTrackRequest(BaseModel):
    order_number: str = Field(min_length=4, max_length=40)
    email: EmailStr


class BankTransferProofIn(BaseModel):
    order_number: str = Field(min_length=4, max_length=40)
    transaction_reference: str = Field(min_length=4, max_length=180)


class ReturnRequestCreate(BaseModel):
    order_id: int
    reason: str = Field(min_length=4, max_length=200)
    details: Optional[str] = Field(default=None, max_length=1000)
