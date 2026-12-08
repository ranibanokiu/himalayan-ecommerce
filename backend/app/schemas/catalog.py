from decimal import Decimal
from typing import List, Optional

from pydantic import BaseModel, Field


class CategoryIn(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    slug: str = Field(min_length=2, max_length=140)
    description: Optional[str] = None
    image_url: Optional[str] = None
    sort_order: int = 0
    is_active: bool = True


class CollectionIn(BaseModel):
    name: str = Field(min_length=2, max_length=140)
    slug: str = Field(min_length=2, max_length=160)
    tagline: Optional[str] = None
    description: Optional[str] = None
    hero_image_url: Optional[str] = None
    is_featured: bool = False
    is_active: bool = True
    sort_order: int = 0


class VariantIn(BaseModel):
    id: Optional[int] = None
    sku: str = Field(min_length=2, max_length=100)
    color_name: str = Field(min_length=1, max_length=80)
    color_hex: str = Field(min_length=4, max_length=16)
    size: str = Field(default="Standard", max_length=40)
    price_override: Optional[Decimal] = Field(default=None, ge=0)
    sale_price_override: Optional[Decimal] = Field(default=None, ge=0)
    stock_quantity: int = Field(default=0, ge=0)
    low_stock_threshold: int = Field(default=5, ge=0)
    is_active: bool = True


class ProductImageIn(BaseModel):
    url: str = Field(min_length=1, max_length=500)
    alt_text: str = Field(min_length=1, max_length=255)
    variant_sku: Optional[str] = None
    is_primary: bool = False
    sort_order: int = 0


class ProductCreate(BaseModel):
    category_id: int
    collection_id: Optional[int] = None
    title: str = Field(min_length=2, max_length=200)
    slug: str = Field(min_length=2, max_length=220)
    sku: str = Field(min_length=2, max_length=80)
    short_description: Optional[str] = Field(default=None, max_length=400)
    description: str = Field(min_length=5)
    base_price: Decimal = Field(gt=0)
    sale_price: Optional[Decimal] = Field(default=None, gt=0)
    currency: str = Field(default="PKR", max_length=10)
    material: Optional[str] = None
    dimensions: Optional[str] = None
    weight_grams: Optional[int] = Field(default=None, ge=0)
    care_instructions: Optional[str] = None
    video_url: Optional[str] = None
    model_3d_url: Optional[str] = None
    is_published: bool = True
    is_featured: bool = False
    is_best_seller: bool = False
    is_new_arrival: bool = False
    meta_title: Optional[str] = None
    meta_description: Optional[str] = None
    variants: List[VariantIn] = Field(default_factory=list)
    images: List[ProductImageIn] = Field(default_factory=list)


class ProductUpdate(BaseModel):
    category_id: Optional[int] = None
    collection_id: Optional[int] = None
    title: Optional[str] = Field(default=None, min_length=2, max_length=200)
    slug: Optional[str] = Field(default=None, min_length=2, max_length=220)
    sku: Optional[str] = Field(default=None, min_length=2, max_length=80)
    short_description: Optional[str] = None
    description: Optional[str] = None
    base_price: Optional[Decimal] = Field(default=None, gt=0)
    sale_price: Optional[Decimal] = Field(default=None, ge=0)
    material: Optional[str] = None
    dimensions: Optional[str] = None
    weight_grams: Optional[int] = Field(default=None, ge=0)
    care_instructions: Optional[str] = None
    video_url: Optional[str] = None
    model_3d_url: Optional[str] = None
    is_published: Optional[bool] = None
    is_featured: Optional[bool] = None
    is_best_seller: Optional[bool] = None
    is_new_arrival: Optional[bool] = None
    meta_title: Optional[str] = None
    meta_description: Optional[str] = None
    variants: Optional[List[VariantIn]] = None
    images: Optional[List[ProductImageIn]] = None
