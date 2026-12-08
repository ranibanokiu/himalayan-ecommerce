from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class RegisterRequest(BaseModel):
    full_name: str = Field(min_length=2, max_length=180)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    phone: Optional[str] = Field(default=None, max_length=40)
    guest_cart_token: Optional[str] = None


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)
    guest_cart_token: Optional[str] = None


class PasswordChangeRequest(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=8, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str = Field(min_length=10)
    new_password: str = Field(min_length=8, max_length=128)


class ProfileUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=180)
    phone: Optional[str] = Field(default=None, max_length=40)


class AddressCreate(BaseModel):
    label: str = Field(default="Home", max_length=64)
    recipient_name: str = Field(min_length=2, max_length=180)
    phone: str = Field(min_length=7, max_length=40)
    line1: str = Field(min_length=4, max_length=255)
    line2: Optional[str] = Field(default=None, max_length=255)
    city: str = Field(min_length=2, max_length=120)
    state_province: Optional[str] = Field(default=None, max_length=120)
    postal_code: str = Field(min_length=3, max_length=30)
    country: str = Field(default="Pakistan", max_length=80)
    is_default: bool = False
    notes: Optional[str] = Field(default=None, max_length=500)


class AddressUpdate(BaseModel):
    label: Optional[str] = Field(default=None, max_length=64)
    recipient_name: Optional[str] = Field(default=None, min_length=2, max_length=180)
    phone: Optional[str] = Field(default=None, min_length=7, max_length=40)
    line1: Optional[str] = Field(default=None, min_length=4, max_length=255)
    line2: Optional[str] = Field(default=None, max_length=255)
    city: Optional[str] = Field(default=None, min_length=2, max_length=120)
    state_province: Optional[str] = Field(default=None, max_length=120)
    postal_code: Optional[str] = Field(default=None, min_length=3, max_length=30)
    country: Optional[str] = Field(default=None, max_length=80)
    is_default: Optional[bool] = None
    notes: Optional[str] = Field(default=None, max_length=500)


class AddressOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    label: str
    recipient_name: str
    phone: str
    line1: str
    line2: Optional[str]
    city: str
    state_province: Optional[str]
    postal_code: str
    country: str
    is_default: bool
    notes: Optional[str]


class UserOut(BaseModel):
    id: int
    email: str
    full_name: str
    phone: Optional[str]
    is_active: bool
    is_verified: bool
    roles: List[str]
    permissions: List[str]
    created_at: datetime
