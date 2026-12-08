"""Development seed script for HIMALAYAN e-commerce platform.

Seeds RBAC roles/permissions, shipping methods, default CMS/store settings,
and clearly identified [SAMPLE] handbag catalog entries for local development.
Does NOT fabricate customer accounts, customer reviews, or sales orders.
"""
import json
import os
import sys
from decimal import Decimal
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.core.security import hash_password
from app.models import (
    Category,
    Collection,
    Coupon,
    Inventory,
    InventoryMovement,
    Permission,
    Product,
    ProductImage,
    ProductVariant,
    Role,
    RolePermission,
    ShippingMethod,
    StoreSetting,
    User,
    UserRole,
)

ROLE_PERMISSIONS = {
    "super_admin": [
        "admin.access",
        "products.manage",
        "categories.manage",
        "collections.manage",
        "inventory.manage",
        "orders.manage",
        "customers.view",
        "reviews.moderate",
        "coupons.manage",
        "cms.manage",
        "newsletter.manage",
        "analytics.view",
        "users.manage",
        "settings.manage",
    ],
    "store_manager": [
        "admin.access",
        "products.manage",
        "categories.manage",
        "collections.manage",
        "inventory.manage",
        "orders.manage",
        "customers.view",
        "reviews.moderate",
        "coupons.manage",
        "cms.manage",
        "newsletter.manage",
        "analytics.view",
    ],
    "order_manager": [
        "admin.access",
        "orders.manage",
        "inventory.manage",
        "customers.view",
        "analytics.view",
    ],
    "customer": [],
}


def seed_roles_and_permissions(db: Session) -> dict[str, Role]:
    all_codes = sorted({code for codes in ROLE_PERMISSIONS.values() for code in codes})
    perm_map: dict[str, Permission] = {}
    for code in all_codes:
        perm = db.scalar(select(Permission).where(Permission.code == code))
        if not perm:
            perm = Permission(code=code, description=f"Permission: {code}")
            db.add(perm)
            db.flush()
        perm_map[code] = perm

    role_map: dict[str, Role] = {}
    for role_name, codes in ROLE_PERMISSIONS.items():
        role = db.scalar(select(Role).where(Role.name == role_name))
        if not role:
            role = Role(name=role_name, description=f"Role: {role_name.replace('_', ' ').title()}")
            db.add(role)
            db.flush()
        role_map[role_name] = role

        for code in codes:
            perm = perm_map[code]
            exists = db.scalar(
                select(RolePermission).where(
                    RolePermission.role_id == role.id,
                    RolePermission.permission_id == perm.id,
                )
            )
            if not exists:
                db.add(RolePermission(role_id=role.id, permission_id=perm.id))

    db.flush()
    return role_map


def seed_admin_users(db: Session, roles: dict[str, Role]) -> None:
    specs = [
        ("SEED_SUPER_ADMIN_EMAIL", "SEED_SUPER_ADMIN_PASSWORD", "super_admin", "HIMALAYAN Super Admin"),
        ("SEED_STORE_MANAGER_EMAIL", "SEED_STORE_MANAGER_PASSWORD", "store_manager", "HIMALAYAN Store Manager"),
        ("SEED_ORDER_MANAGER_EMAIL", "SEED_ORDER_MANAGER_PASSWORD", "order_manager", "HIMALAYAN Order Manager"),
        ("SEED_CUSTOMER_EMAIL", "SEED_CUSTOMER_PASSWORD", "customer", "HIMALAYAN Sample Client"),
    ]
    for email_env, pwd_env, role_name, display_name in specs:
        email = os.getenv(email_env, "").strip().lower()
        password = os.getenv(pwd_env, "").strip()
        if not email or not password or password.startswith("CHANGE_ME"):
            continue
        user = db.scalar(select(User).where(User.email == email))
        if not user:
            user = User(
                email=email,
                password_hash=hash_password(password),
                full_name=display_name,
                is_active=True,
                is_verified=True,
            )
            db.add(user)
            db.flush()
        else:
            user.password_hash = hash_password(password)
            user.is_active = True
        role = roles[role_name]
        link = db.scalar(select(UserRole).where(UserRole.user_id == user.id, UserRole.role_id == role.id))
        if not link:
            db.add(UserRole(user_id=user.id, role_id=role.id))


def seed_shipping_methods(db: Session) -> None:
    methods = [
        {
            "code": "pk_standard",
            "name": "Standard Nationwide Delivery (Pakistan)",
            "description": "Insured courier delivery across all major cities in Pakistan. Complimentary on orders above PKR 25,000.",
            "region": "Pakistan",
            "base_rate": Decimal("350.00"),
            "free_shipping_threshold": Decimal("25000.00"),
            "estimated_days_min": 2,
            "estimated_days_max": 5,
        },
        {
            "code": "pk_express",
            "name": "Priority Courier (Lahore, Karachi, Islamabad)",
            "description": "Signature dust-bag packaging with next-day to 48-hour dispatch in metro cities.",
            "region": "Pakistan",
            "base_rate": Decimal("650.00"),
            "free_shipping_threshold": Decimal("45000.00"),
            "estimated_days_min": 1,
            "estimated_days_max": 2,
        },
        {
            "code": "intl_dhl",
            "name": "International Express Courier",
            "description": "Tracked air courier for international orders. Local customs duties may apply.",
            "region": "International",
            "base_rate": Decimal("6500.00"),
            "free_shipping_threshold": Decimal("120000.00"),
            "estimated_days_min": 5,
            "estimated_days_max": 10,
        },
    ]
    for data in methods:
        existing = db.scalar(select(ShippingMethod).where(ShippingMethod.code == data["code"]))
        if not existing:
            db.add(ShippingMethod(**data))


def seed_store_settings(db: Session) -> None:
    defaults = [
        (
            "store_profile",
            "general",
            True,
            {
                "brand_name": "HIMALAYAN",
                "tagline": "Carry Your Identity.",
                "currency": "PKR",
                "currency_symbol": "PKR",
                "country": "Pakistan",
                "support_email": "concierge@himalayan.pk",
                "support_phone": "+92 300 0000000",
                "atelier_address": "Gulberg III, Lahore, Pakistan",
                "tax_rate_percent": 0,
                "cod_enabled": True,
                "bank_transfer_enabled": True,
                "bank_transfer_instructions": "Configure verified HIMALAYAN corporate IBAN details in Admin -> Settings before accepting live bank transfers.",
            },
        ),
        (
            "homepage_cms",
            "cms",
            True,
            {
                "announcement_bar": "Complimentary Nationwide Delivery Across Pakistan on Orders Above PKR 25,000",
                "hero_eyebrow": "HIMALAYAN ATELIER — CONTEMPORARY LEATHER GOODS",
                "hero_headline": "Elegance in Every Detail.",
                "hero_subtext": "Architectural silhouettes crafted with restraint, enduring proportion, and timeless poise. Designed for modern life in Pakistan and beyond.",
                "hero_primary_cta_label": "Explore Collection",
                "hero_primary_cta_url": "/shop.html",
                "hero_secondary_cta_label": "Discover Our Story",
                "hero_secondary_cta_url": "/our-story.html",
                "hero_image_url": "/assets/images/hero-editorial.svg",
                "story_eyebrow": "THE ATELIER",
                "story_headline": "Quiet Luxury, Built to Stay.",
                "story_body": "Every HIMALAYAN handbag begins with considered geometry—balanced weight, clean hand-painted edges, and hardware chosen for understated longevity rather than seasonal noise.",
                "story_image_url": "/assets/images/atelier-story.svg",
                "campaign_eyebrow": "EDITORIAL CAMPAIGN",
                "campaign_headline": "Carry Your Identity.",
                "campaign_subtext": "Form, stillness, and modern heritage captured in warm travertine light.",
                "campaign_image_url": "/assets/images/campaign-editorial.svg",
            },
        ),
    ]
    for key, category, is_public, payload in defaults:
        existing = db.scalar(select(StoreSetting).where(StoreSetting.key == key))
        if not existing:
            db.add(
                StoreSetting(
                    key=key,
                    category=category,
                    is_public=is_public,
                    value_json=json.dumps(payload),
                )
            )


def seed_sample_catalog(db: Session) -> None:
    categories_data = [
        ("Tote Bags", "tote-bags", "Structured architectural totes proportioned for workday and travel.", "/assets/images/cat-tote.svg", 1),
        ("Shoulder Bags", "shoulder-bags", "Sculpted silhouettes engineered to drape effortlessly from day to evening.", "/assets/images/cat-shoulder.svg", 2),
        ("Crossbody Bags", "crossbody-bags", "Balanced hands-free companions with refined hardware and crisp structure.", "/assets/images/cat-crossbody.svg", 3),
        ("Mini Bags", "mini-bags", "Compact statement pieces distilling HIMALAYAN geometry into miniature form.", "/assets/images/cat-mini.svg", 4),
        ("Evening Bags", "evening-bags", "Understated clutches and evening silhouettes finished for formal occasions.", "/assets/images/cat-evening.svg", 5),
    ]
    cat_map: dict[str, Category] = {}
    for name, slug, desc, img, order in categories_data:
        cat = db.scalar(select(Category).where(Category.slug == slug))
        if not cat:
            cat = Category(name=name, slug=slug, description=desc, image_url=img, sort_order=order, is_active=True)
            db.add(cat)
            db.flush()
        cat_map[slug] = cat

    collections_data = [
        ("Signature Icons", "signature-icons", "Timeless foundations of the HIMALAYAN wardrobe.", "/assets/images/hero-editorial.svg", True, 1),
        ("Atelier Core", "atelier-core", "Minimalist silhouettes for daily architecture.", "/assets/images/cat-tote.svg", True, 2),
        ("Evening Edit", "evening-edit", "Refined proportions crafted for nightfall.", "/assets/images/cat-evening.svg", True, 3),
    ]
    col_map: dict[str, Collection] = {}
    for name, slug, tagline, img, featured, order in collections_data:
        col = db.scalar(select(Collection).where(Collection.slug == slug))
        if not col:
            col = Collection(
                name=name,
                slug=slug,
                tagline=tagline,
                description=f"{tagline} (Sample development collection.)",
                hero_image_url=img,
                is_featured=featured,
                is_active=True,
                sort_order=order,
            )
            db.add(col)
            db.flush()
        col_map[slug] = col

    sample_products = [
        {
            "title": "[SAMPLE] Karakoram Structured Tote",
            "slug": "sample-karakoram-structured-tote",
            "sku": "HML-SAMPLE-TOT-01",
            "category": "tote-bags",
            "collection": "signature-icons",
            "short_description": "Development sample product — architectural everyday leather tote with structured gussets.",
            "description": "Sample development catalog entry. Replace with verified HIMALAYAN production specifications and studio photography via the Admin Dashboard before launch.",
            "base_price": Decimal("32500.00"),
            "sale_price": None,
            "material": "Full-grain leather placeholder specification",
            "dimensions": "38 cm W × 28 cm H × 14 cm D",
            "weight_grams": 820,
            "is_best_seller": True,
            "is_new_arrival": False,
            "is_featured": True,
            "popularity_score": 95,
            "variants": [
                ("HML-SAMPLE-TOT-01-BRN", "Leather Brown", "#75523B", "Standard", 14, "/assets/images/cat-tote.svg"),
                ("HML-SAMPLE-TOT-01-CHR", "Charcoal", "#29251F", "Standard", 9, "/assets/images/cat-crossbody.svg"),
                ("HML-SAMPLE-TOT-01-SND", "Warm Sand", "#D8C7B1", "Standard", 7, "/assets/images/cat-mini.svg"),
            ],
        },
        {
            "title": "[SAMPLE] Margalla Curved Shoulder Bag",
            "slug": "sample-margalla-curved-shoulder-bag",
            "sku": "HML-SAMPLE-SHD-01",
            "category": "shoulder-bags",
            "collection": "signature-icons",
            "short_description": "Development sample product — sculptural crescent shoulder silhouette with brushed clasp.",
            "description": "Sample development catalog entry. Replace with verified HIMALAYAN production specifications and studio photography via the Admin Dashboard before launch.",
            "base_price": Decimal("28900.00"),
            "sale_price": Decimal("25900.00"),
            "material": "Smooth calfskin placeholder specification",
            "dimensions": "27 cm W × 17 cm H × 8 cm D",
            "weight_grams": 490,
            "is_best_seller": True,
            "is_new_arrival": True,
            "is_featured": True,
            "popularity_score": 92,
            "variants": [
                ("HML-SAMPLE-SHD-01-TPE", "Warm Taupe", "#9B8065", "Standard", 12, "/assets/images/cat-shoulder.svg"),
                ("HML-SAMPLE-SHD-01-BRN", "Leather Brown", "#75523B", "Standard", 8, "/assets/images/cat-tote.svg"),
            ],
        },
        {
            "title": "[SAMPLE] Hunza Saddle Crossbody",
            "slug": "sample-hunza-saddle-crossbody",
            "sku": "HML-SAMPLE-CRB-01",
            "category": "crossbody-bags",
            "collection": "atelier-core",
            "short_description": "Development sample product — streamlined crossbody with adjustable bridle strap.",
            "description": "Sample development catalog entry. Replace with verified HIMALAYAN production specifications and studio photography via the Admin Dashboard before launch.",
            "base_price": Decimal("24500.00"),
            "sale_price": None,
            "material": "Pebbled leather placeholder specification",
            "dimensions": "22 cm W × 16 cm H × 7.5 cm D",
            "weight_grams": 430,
            "is_best_seller": True,
            "is_new_arrival": True,
            "is_featured": False,
            "popularity_score": 86,
            "variants": [
                ("HML-SAMPLE-CRB-01-CHR", "Charcoal", "#29251F", "Standard", 16, "/assets/images/cat-crossbody.svg"),
                ("HML-SAMPLE-CRB-01-TPE", "Warm Taupe", "#9B8065", "Standard", 10, "/assets/images/cat-shoulder.svg"),
            ],
        },
        {
            "title": "[SAMPLE] Deosai Architectural Mini",
            "slug": "sample-deosai-architectural-mini",
            "sku": "HML-SAMPLE-MNI-01",
            "category": "mini-bags",
            "collection": "atelier-core",
            "short_description": "Development sample product — compact top-handle mini bag with detachable strap.",
            "description": "Sample development catalog entry. Replace with verified HIMALAYAN production specifications and studio photography via the Admin Dashboard before launch.",
            "base_price": Decimal("21500.00"),
            "sale_price": Decimal("19500.00"),
            "material": "Box leather placeholder specification",
            "dimensions": "18 cm W × 14 cm H × 8 cm D",
            "weight_grams": 340,
            "is_best_seller": False,
            "is_new_arrival": True,
            "is_featured": True,
            "popularity_score": 80,
            "variants": [
                ("HML-SAMPLE-MNI-01-SND", "Warm Sand", "#D8C7B1", "Mini", 11, "/assets/images/cat-mini.svg"),
                ("HML-SAMPLE-MNI-01-CHR", "Charcoal", "#29251F", "Mini", 6, "/assets/images/cat-evening.svg"),
            ],
        },
        {
            "title": "[SAMPLE] Shalimar Sculptural Evening Clutch",
            "slug": "sample-shalimar-evening-clutch",
            "sku": "HML-SAMPLE-EVN-01",
            "category": "evening-bags",
            "collection": "evening-edit",
            "short_description": "Development sample product — elongated evening clutch with brushed brass bar closure.",
            "description": "Sample development catalog entry. Replace with verified HIMALAYAN production specifications and studio photography via the Admin Dashboard before launch.",
            "base_price": Decimal("26800.00"),
            "sale_price": None,
            "material": "Satin-finish calfskin placeholder specification",
            "dimensions": "25 cm W × 12 cm H × 5 cm D",
            "weight_grams": 310,
            "is_best_seller": True,
            "is_new_arrival": True,
            "is_featured": True,
            "popularity_score": 88,
            "variants": [
                ("HML-SAMPLE-EVN-01-CHR", "Charcoal", "#29251F", "Standard", 8, "/assets/images/cat-evening.svg"),
                ("HML-SAMPLE-EVN-01-SND", "Warm Sand", "#D8C7B1", "Standard", 4, "/assets/images/cat-mini.svg"),
            ],
        },
        {
            "title": "[SAMPLE] Chitral Soft Atelier Tote",
            "slug": "sample-chitral-soft-atelier-tote",
            "sku": "HML-SAMPLE-TOT-02",
            "category": "tote-bags",
            "collection": "atelier-core",
            "short_description": "Development sample product — supple relaxed tote fitting a 15-inch laptop.",
            "description": "Sample development catalog entry. Replace with verified HIMALAYAN production specifications and studio photography via the Admin Dashboard before launch.",
            "base_price": Decimal("35900.00"),
            "sale_price": None,
            "material": "Supple tumbled leather placeholder specification",
            "dimensions": "40 cm W × 30 cm H × 15 cm D",
            "weight_grams": 860,
            "is_best_seller": False,
            "is_new_arrival": True,
            "is_featured": False,
            "popularity_score": 76,
            "variants": [
                ("HML-SAMPLE-TOT-02-TPE", "Warm Taupe", "#9B8065", "Large", 9, "/assets/images/cat-shoulder.svg"),
                ("HML-SAMPLE-TOT-02-BRN", "Leather Brown", "#75523B", "Large", 3, "/assets/images/cat-tote.svg"),
            ],
        },
    ]

    for pdata in sample_products:
        existing = db.scalar(select(Product).where(Product.slug == pdata["slug"]))
        if existing:
            continue
        product = Product(
            category_id=cat_map[pdata["category"]].id,
            collection_id=col_map[pdata["collection"]].id,
            title=pdata["title"],
            slug=pdata["slug"],
            sku=pdata["sku"],
            short_description=pdata["short_description"],
            description=pdata["description"],
            base_price=pdata["base_price"],
            sale_price=pdata["sale_price"],
            currency="PKR",
            material=pdata["material"],
            dimensions=pdata["dimensions"],
            weight_grams=pdata["weight_grams"],
            care_instructions="Store in the provided cotton dust bag away from direct humidity and sunlight.",
            is_published=True,
            is_featured=pdata["is_featured"],
            is_best_seller=pdata["is_best_seller"],
            is_new_arrival=pdata["is_new_arrival"],
            popularity_score=pdata["popularity_score"],
            meta_title=f"{pdata['title']} | HIMALAYAN",
            meta_description=pdata["short_description"],
        )
        db.add(product)
        db.flush()

        for idx, (v_sku, color_name, color_hex, size, stock, img_url) in enumerate(pdata["variants"]):
            variant = ProductVariant(
                product_id=product.id,
                sku=v_sku,
                color_name=color_name,
                color_hex=color_hex,
                size=size,
                is_active=True,
            )
            db.add(variant)
            db.flush()

            inv = Inventory(variant_id=variant.id, quantity_on_hand=stock, quantity_reserved=0, low_stock_threshold=5)
            db.add(inv)
            db.flush()

            db.add(
                InventoryMovement(
                    inventory_id=inv.id,
                    delta=stock,
                    reason="seed_initial_stock",
                    reference_type="seed",
                    notes="Development sample seed stock",
                )
            )
            db.add(
                ProductImage(
                    product_id=product.id,
                    variant_id=variant.id,
                    url=img_url,
                    alt_text=f"{product.title} in {color_name} (placeholder)",
                    is_primary=(idx == 0),
                    sort_order=idx,
                )
            )

    # Sample development coupon
    if not db.scalar(select(Coupon).where(Coupon.code == "SAMPLE10")):
        db.add(
            Coupon(
                code="SAMPLE10",
                description="Development sample coupon — 10% off orders above PKR 15,000",
                discount_type="percentage",
                discount_value=Decimal("10.00"),
                min_order_amount=Decimal("15000.00"),
                max_discount_amount=Decimal("5000.00"),
                usage_limit=500,
                is_active=True,
            )
        )


def run_seed() -> None:
    db = SessionLocal()
    try:
        roles = seed_roles_and_permissions(db)
        seed_admin_users(db, roles)
        seed_shipping_methods(db)
        seed_store_settings(db)
        seed_sample_catalog(db)
        db.commit()
        print("[HIMALAYAN] Database seed completed successfully.")
    except Exception:
        db.rollback()
        raise
    finally:
        db.close()


if __name__ == "__main__":
    run_seed()
