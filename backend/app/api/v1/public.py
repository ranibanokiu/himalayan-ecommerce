import json

from fastapi import APIRouter, Depends, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import get_db
from app.models import Category, Collection, ContactMessage, NewsletterSubscriber, Product, ShippingMethod, StoreSetting
from app.schemas.common import ok
from app.schemas.engagement import ContactMessageCreate, NewsletterSubscribeRequest

router = APIRouter(prefix="/public", tags=["Public"])


@router.get("/shipping-methods")
def list_shipping_methods(db: Session = Depends(get_db)):
    rows = db.scalars(
        select(ShippingMethod).where(ShippingMethod.is_active.is_(True)).order_by(ShippingMethod.id.asc())
    ).all()
    return ok(
        [
            {
                "id": m.id,
                "code": m.code,
                "name": m.name,
                "description": m.description,
                "region": m.region,
                "base_rate": float(m.base_rate),
                "free_shipping_threshold": float(m.free_shipping_threshold) if m.free_shipping_threshold is not None else None,
                "estimated_days_min": m.estimated_days_min,
                "estimated_days_max": m.estimated_days_max,
            }
            for m in rows
        ]
    )


@router.get("/settings")
def get_public_settings(db: Session = Depends(get_db)):
    rows = db.scalars(select(StoreSetting).where(StoreSetting.is_public.is_(True))).all()
    result = {}
    for row in rows:
        try:
            result[row.key] = json.loads(row.value_json)
        except Exception:
            result[row.key] = row.value_json
    return ok(result)


@router.post("/newsletter", status_code=201)
def subscribe_newsletter(payload: NewsletterSubscribeRequest, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    existing = db.scalar(select(NewsletterSubscriber).where(NewsletterSubscriber.email == email))
    if existing:
        existing.is_active = True
        if payload.full_name:
            existing.full_name = payload.full_name.strip()
        db.commit()
        return ok({"email": email, "subscribed": True}, message="You are subscribed to the HIMALAYAN Private List.")

    sub = NewsletterSubscriber(
        email=email,
        full_name=payload.full_name.strip() if payload.full_name else None,
        source=payload.source,
        is_active=True,
    )
    db.add(sub)
    db.commit()
    return ok({"email": email, "subscribed": True}, message="Welcome to the HIMALAYAN Private List.")


@router.post("/contact", status_code=201)
def submit_contact_message(payload: ContactMessageCreate, db: Session = Depends(get_db)):
    msg = ContactMessage(
        full_name=payload.full_name.strip(),
        email=payload.email.strip().lower(),
        phone=payload.phone.strip() if payload.phone else None,
        subject=payload.subject.strip(),
        message=payload.message.strip(),
        status="open",
    )
    db.add(msg)
    db.commit()
    db.refresh(msg)
    return ok({"id": msg.id}, message="Your inquiry has been received by HIMALAYAN Client Concierge.")


@router.get("/sitemap.xml")
def get_sitemap(db: Session = Depends(get_db)):
    base = settings.FRONTEND_URL.rstrip("/")
    static_paths = [
        "/",
        "/shop.html",
        "/collections.html",
        "/our-story.html",
        "/journal.html",
        "/contact.html",
        "/faq.html",
        "/shipping-returns.html",
        "/privacy-policy.html",
        "/terms.html",
        "/order-tracking.html",
    ]
    urls = [f"{base}{p}" for p in static_paths]

    for c in db.scalars(select(Category).where(Category.is_active.is_(True), Category.is_deleted.is_(False))).all():
        urls.append(f"{base}/shop.html?category={c.slug}")
    for col in db.scalars(select(Collection).where(Collection.is_active.is_(True), Collection.is_deleted.is_(False))).all():
        urls.append(f"{base}/shop.html?collection={col.slug}")
    for p in db.scalars(select(Product).where(Product.is_published.is_(True), Product.is_deleted.is_(False))).all():
        urls.append(f"{base}/product.html?slug={p.slug}")

    items_xml = "\n".join(f"  <url><loc>{u}</loc></url>" for u in urls)
    xml = f'<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n{items_xml}\n</urlset>'
    return Response(content=xml, media_type="application/xml")
