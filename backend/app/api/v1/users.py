from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models import Address, Notification, User
from app.schemas.auth import AddressCreate, AddressOut, AddressUpdate, ProfileUpdateRequest
from app.schemas.common import ok

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/profile")
def get_profile(user: User = Depends(get_current_user)):
    return ok(
        {
            "id": user.id,
            "email": user.email,
            "full_name": user.full_name,
            "phone": user.phone,
            "roles": user.role_names,
            "created_at": user.created_at.isoformat() if user.created_at else None,
        }
    )


@router.patch("/profile")
def update_profile(
    payload: ProfileUpdateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        user.phone = payload.phone.strip() or None
    db.commit()
    db.refresh(user)
    return ok(
        {"id": user.id, "email": user.email, "full_name": user.full_name, "phone": user.phone},
        message="Profile updated.",
    )


@router.get("/addresses")
def list_addresses(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Address).where(Address.user_id == user.id).order_by(Address.is_default.desc(), Address.id.desc())
    ).all()
    return ok([AddressOut.model_validate(a).model_dump() for a in rows])


@router.post("/addresses", status_code=201)
def create_address(
    payload: AddressCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.is_default:
        existing = db.scalars(select(Address).where(Address.user_id == user.id, Address.is_default.is_(True))).all()
        for addr in existing:
            addr.is_default = False

    address = Address(user_id=user.id, **payload.model_dump())
    db.add(address)
    db.commit()
    db.refresh(address)
    return ok(AddressOut.model_validate(address).model_dump(), message="Address saved.")


@router.patch("/addresses/{address_id}")
def update_address(
    address_id: int,
    payload: AddressUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    address = db.scalar(select(Address).where(Address.id == address_id, Address.user_id == user.id))
    if not address:
        raise AppError("Address not found.", status_code=404, error_code="ADDRESS_NOT_FOUND")

    updates = payload.model_dump(exclude_unset=True)
    if updates.get("is_default"):
        others = db.scalars(select(Address).where(Address.user_id == user.id, Address.id != address.id)).all()
        for other in others:
            other.is_default = False

    for field, val in updates.items():
        setattr(address, field, val)
    db.commit()
    db.refresh(address)
    return ok(AddressOut.model_validate(address).model_dump(), message="Address updated.")


@router.delete("/addresses/{address_id}")
def delete_address(
    address_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    address = db.scalar(select(Address).where(Address.id == address_id, Address.user_id == user.id))
    if not address:
        raise AppError("Address not found.", status_code=404, error_code="ADDRESS_NOT_FOUND")
    db.delete(address)
    db.commit()
    return ok(message="Address removed.")


@router.get("/notifications")
def list_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(Notification).where(Notification.user_id == user.id).order_by(Notification.created_at.desc()).limit(30)
    ).all()
    return ok(
        [
            {
                "id": n.id,
                "title": n.title,
                "message": n.message,
                "is_read": n.is_read,
                "created_at": n.created_at.isoformat() if n.created_at else None,
            }
            for n in rows
        ]
    )


@router.post("/notifications/{notification_id}/read")
def mark_notification_read(
    notification_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    notif = db.scalar(select(Notification).where(Notification.id == notification_id, Notification.user_id == user.id))
    if not notif:
        raise AppError("Notification not found.", status_code=404, error_code="NOT_FOUND")
    notif.is_read = True
    db.commit()
    return ok(message="Notification marked as read.")
