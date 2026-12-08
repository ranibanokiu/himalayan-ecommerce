import secrets
from typing import Callable, Optional

import jwt
from fastapi import Cookie, Depends, Header, Request
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.security import decode_token
from app.models import Role, RolePermission, User, UserRole


def get_client_ip(request: Request) -> str:
    forwarded = request.headers.get("x-forwarded-for")
    if forwarded:
        return forwarded.split(",")[0].strip()
    return request.client.host if request.client else "unknown"


def _load_user_with_rbac(db: Session, user_id: int) -> Optional[User]:
    return db.scalar(
        select(User)
        .options(
            selectinload(User.user_roles)
            .selectinload(UserRole.role)
            .selectinload(Role.role_permissions)
            .selectinload(RolePermission.permission)
        )
        .where(User.id == user_id, User.is_deleted.is_(False))
    )


def get_optional_user(
    request: Request,
    db: Session = Depends(get_db),
    authorization: Optional[str] = Header(default=None),
    hm_access_token: Optional[str] = Cookie(default=None),
) -> Optional[User]:
    token: Optional[str] = None
    via_cookie = False
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization[7:].strip()
    elif hm_access_token:
        token = hm_access_token
        via_cookie = True

    if not token:
        return None

    # Double-submit CSRF verification when authenticated via cookie on state-changing requests
    if via_cookie and request.method in {"POST", "PUT", "PATCH", "DELETE"}:
        cookie_csrf = request.cookies.get(settings.CSRF_COOKIE_NAME)
        header_csrf = request.headers.get("X-CSRF-Token")
        if cookie_csrf and (not header_csrf or not secrets.compare_digest(cookie_csrf, header_csrf)):
            raise AppError("Invalid or missing CSRF token.", status_code=403, error_code="CSRF_FAILED")

    try:
        payload = decode_token(token, expected_type="access")
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None

    user = _load_user_with_rbac(db, user_id)
    if not user or not user.is_active:
        return None
    return user


def get_current_user(user: Optional[User] = Depends(get_optional_user)) -> User:
    if not user:
        raise AppError("Authentication required.", status_code=401, error_code="UNAUTHORIZED")
    return user


def require_permission(permission_code: str) -> Callable:
    def _checker(user: User = Depends(get_current_user)) -> User:
        roles = set(user.role_names)
        if "super_admin" in roles:
            return user
        if permission_code not in user.permission_codes:
            raise AppError(
                "You do not have permission to perform this action.",
                status_code=403,
                error_code="FORBIDDEN",
            )
        return user

    return _checker


def get_guest_cart_token(
    x_cart_session: Optional[str] = Header(default=None, alias="X-Cart-Session"),
    hm_cart_session: Optional[str] = Cookie(default=None),
) -> Optional[str]:
    return (x_cart_session or hm_cart_session or "").strip() or None
