from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.exceptions import AppError
from app.models import Notification, Order, ReturnRequest, User
from app.schemas.common import ok
from app.schemas.order import ReturnRequestCreate

router = APIRouter(prefix="/returns", tags=["Returns"])


@router.get("")
def list_my_returns(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    rows = db.scalars(
        select(ReturnRequest)
        .options(selectinload(ReturnRequest.order))
        .where(ReturnRequest.user_id == user.id)
        .order_by(ReturnRequest.created_at.desc())
    ).all()
    return ok(
        [
            {
                "id": r.id,
                "order_id": r.order_id,
                "order_number": r.order.order_number if r.order else None,
                "reason": r.reason,
                "details": r.details,
                "status": r.status,
                "refund_amount": float(r.refund_amount) if r.refund_amount is not None else None,
                "admin_response": r.admin_response,
                "created_at": r.created_at.isoformat() if r.created_at else None,
            }
            for r in rows
        ]
    )


@router.post("", status_code=201)
def create_return_request(
    payload: ReturnRequestCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    order = db.scalar(select(Order).where(Order.id == payload.order_id, Order.user_id == user.id))
    if not order:
        raise AppError("Order not found.", status_code=404, error_code="ORDER_NOT_FOUND")
    if order.status != "delivered":
        raise AppError(
            "Return requests can only be submitted for delivered orders.",
            status_code=400,
            error_code="ORDER_NOT_DELIVERED",
        )

    existing = db.scalar(
        select(ReturnRequest).where(
            ReturnRequest.order_id == order.id,
            ReturnRequest.status.in_(("requested", "approved", "received")),
        )
    )
    if existing:
        raise AppError("An active return request already exists for this order.", status_code=409, error_code="RETURN_EXISTS")

    ret = ReturnRequest(
        order_id=order.id,
        user_id=user.id,
        reason=payload.reason.strip(),
        details=payload.details.strip() if payload.details else None,
        status="requested",
        refund_amount=order.total_amount,
    )
    db.add(ret)
    db.add(
        Notification(
            user_id=user.id,
            title=f"Return Request Submitted ({order.order_number})",
            message="Our client care team has received your return request and will respond within 24 hours.",
        )
    )
    db.commit()
    db.refresh(ret)
    return ok(
        {"id": ret.id, "order_number": order.order_number, "status": ret.status},
        message="Return request submitted.",
    )
