from decimal import Decimal
from typing import Any

from app.models import Product, ProductVariant


def effective_variant_prices(product: Product, variant: ProductVariant) -> tuple[Decimal, Decimal | None, Decimal]:
    regular = variant.price_override if variant.price_override is not None else product.base_price
    sale = variant.sale_price_override if variant.sale_price_override is not None else product.sale_price
    if sale is not None and sale >= regular:
        sale = None
    active = sale if sale is not None else regular
    return regular, sale, active


def serialize_variant(product: Product, variant: ProductVariant) -> dict[str, Any]:
    regular, sale, active = effective_variant_prices(product, variant)
    inv = variant.inventory
    available = inv.available_quantity if inv else 0
    threshold = inv.low_stock_threshold if inv else 5
    if available <= 0:
        stock_status = "out_of_stock"
    elif available <= threshold:
        stock_status = "low_stock"
    else:
        stock_status = "in_stock"

    return {
        "id": variant.id,
        "sku": variant.sku,
        "color_name": variant.color_name,
        "color_hex": variant.color_hex,
        "size": variant.size,
        "regular_price": float(regular),
        "sale_price": float(sale) if sale is not None else None,
        "effective_price": float(active),
        "stock_quantity": available,
        "low_stock_threshold": threshold,
        "stock_status": stock_status,
        "is_active": variant.is_active,
    }


def serialize_product(product: Product, include_reviews: bool = False) -> dict[str, Any]:
    variants = [serialize_variant(product, v) for v in product.variants if v.is_active]
    total_stock = sum(v["stock_quantity"] for v in variants)
    images = [
        {
            "id": img.id,
            "url": img.url,
            "alt_text": img.alt_text,
            "variant_id": img.variant_id,
            "is_primary": img.is_primary,
            "sort_order": img.sort_order,
        }
        for img in sorted(product.images, key=lambda x: (not x.is_primary, x.sort_order, x.id))
    ]
    approved_reviews = [r for r in product.reviews if r.is_approved]
    avg_rating = (
        round(sum(r.rating for r in approved_reviews) / len(approved_reviews), 2)
        if approved_reviews
        else None
    )

    data: dict[str, Any] = {
        "id": product.id,
        "title": product.title,
        "slug": product.slug,
        "sku": product.sku,
        "short_description": product.short_description,
        "description": product.description,
        "base_price": float(product.base_price),
        "sale_price": float(product.sale_price) if product.sale_price is not None else None,
        "effective_price": float(product.sale_price if product.sale_price is not None else product.base_price),
        "currency": product.currency,
        "material": product.material,
        "dimensions": product.dimensions,
        "weight_grams": product.weight_grams,
        "care_instructions": product.care_instructions,
        "video_url": product.video_url,
        "model_3d_url": product.model_3d_url,
        "is_published": product.is_published,
        "is_featured": product.is_featured,
        "is_best_seller": product.is_best_seller,
        "is_new_arrival": product.is_new_arrival,
        "popularity_score": product.popularity_score,
        "meta_title": product.meta_title,
        "meta_description": product.meta_description,
        "category": {
            "id": product.category.id,
            "name": product.category.name,
            "slug": product.category.slug,
        }
        if product.category
        else None,
        "collection": {
            "id": product.collection.id,
            "name": product.collection.name,
            "slug": product.collection.slug,
        }
        if product.collection
        else None,
        "variants": variants,
        "images": images,
        "primary_image": images[0]["url"] if images else "/assets/images/cat-tote.svg",
        "secondary_image": images[1]["url"] if len(images) > 1 else (images[0]["url"] if images else "/assets/images/cat-tote.svg"),
        "total_stock": total_stock,
        "in_stock": total_stock > 0,
        "review_count": len(approved_reviews),
        "average_rating": avg_rating,
        "created_at": product.created_at.isoformat() if product.created_at else None,
    }
    if include_reviews:
        data["reviews"] = [
            {
                "id": r.id,
                "author_name": r.author_name,
                "rating": r.rating,
                "title": r.title,
                "comment": r.comment,
                "image_url": r.image_url,
                "is_verified_purchase": r.is_verified_purchase,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in sorted(approved_reviews, key=lambda x: x.created_at, reverse=True)
        ]
    return data
