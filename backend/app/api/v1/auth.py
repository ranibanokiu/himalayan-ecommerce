from datetime import datetime, timezone

import jwt
from fastapi import APIRouter, Cookie, Depends, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.api.deps import get_client_ip, get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.exceptions import AppError
from app.core.security import (
    create_token,
    decode_token,
    generate_csrf_token,
    hash_password,
    verify_password,
)
from app.models import Role, RolePermission, User, UserRole
from app.schemas.auth import (
    ForgotPasswordRequest,
    LoginRequest,
    PasswordChangeRequest,
    RegisterRequest,
    ResetPasswordRequest,
)
from app.schemas.common import ok
from app.services.audit_service import record_audit_log
from app.services.cart_service import merge_guest_cart_into_user

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _serialize_user(user: User) -> dict:
    return {
        "id": user.id,
        "email": user.email,
        "full_name": user.full_name,
        "phone": user.phone,
        "is_active": user.is_active,
        "is_verified": user.is_verified,
        "roles": user.role_names,
        "permissions": sorted(user.permission_codes),
        "created_at": user.created_at.isoformat() if user.created_at else None,
    }


def _set_auth_cookies(response: Response, user: User) -> tuple[str, str, str]:
    access_token = create_token(str(user.id), token_type="access", extra_claims={"roles": user.role_names})
    refresh_token = create_token(str(user.id), token_type="refresh")
    csrf_token = generate_csrf_token()

    response.set_cookie(
        key="hm_access_token",
        value=access_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=settings.ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        path="/",
    )
    response.set_cookie(
        key="hm_refresh_token",
        value=refresh_token,
        httponly=True,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path="/",
    )
    response.set_cookie(
        key=settings.CSRF_COOKIE_NAME,
        value=csrf_token,
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        max_age=settings.REFRESH_TOKEN_EXPIRE_DAYS * 86400,
        path="/",
    )
    return access_token, refresh_token, csrf_token


def _load_full_user(db: Session, user_id: int) -> User:
    return db.scalar(
        select(User)
        .options(
            selectinload(User.user_roles)
            .selectinload(UserRole.role)
            .selectinload(Role.role_permissions)
            .selectinload(RolePermission.permission)
        )
        .where(User.id == user_id)
    )


@router.get("/csrf")
def get_csrf(response: Response):
    token = generate_csrf_token()
    response.set_cookie(
        key=settings.CSRF_COOKIE_NAME,
        value=token,
        httponly=False,
        secure=settings.COOKIE_SECURE,
        samesite=settings.COOKIE_SAMESITE,
        path="/",
    )
    return ok({"csrf_token": token})


@router.post("/register", status_code=201)
def register(payload: RegisterRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    existing = db.scalar(select(User).where(User.email == email))
    if existing:
        raise AppError("An account with this email already exists.", status_code=409, error_code="EMAIL_EXISTS")

    user = User(
        email=email,
        password_hash=hash_password(payload.password),
        full_name=payload.full_name.strip(),
        phone=payload.phone.strip() if payload.phone else None,
        is_active=True,
        is_verified=False,
    )
    db.add(user)
    db.flush()

    customer_role = db.scalar(select(Role).where(Role.name == "customer"))
    if not customer_role:
        customer_role = Role(name="customer", description="Customer")
        db.add(customer_role)
        db.flush()
    db.add(UserRole(user_id=user.id, role_id=customer_role.id))

    record_audit_log(db, "user.registered", "user", str(user.id), user.id, get_client_ip(request))
    db.commit()

    full_user = _load_full_user(db, user.id)
    if payload.guest_cart_token:
        merge_guest_cart_into_user(db, full_user, payload.guest_cart_token)

    access_token, _, csrf_token = _set_auth_cookies(response, full_user)
    return ok(
        {"user": _serialize_user(full_user), "access_token": access_token, "csrf_token": csrf_token},
        message="Welcome to HIMALAYAN. Your account has been created.",
    )


@router.post("/login")
def login(payload: LoginRequest, request: Request, response: Response, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.scalar(
        select(User)
        .options(
            selectinload(User.user_roles)
            .selectinload(UserRole.role)
            .selectinload(Role.role_permissions)
            .selectinload(RolePermission.permission)
        )
        .where(User.email == email, User.is_deleted.is_(False))
    )
    if not user or not verify_password(payload.password, user.password_hash):
        raise AppError("Invalid email or password.", status_code=401, error_code="INVALID_CREDENTIALS")
    if not user.is_active:
        raise AppError("This account has been deactivated. Contact concierge support.", status_code=403, error_code="ACCOUNT_DISABLED")

    user.last_login_at = datetime.now(timezone.utc)
    record_audit_log(db, "user.login", "user", str(user.id), user.id, get_client_ip(request))
    db.commit()

    if payload.guest_cart_token:
        merge_guest_cart_into_user(db, user, payload.guest_cart_token)

    access_token, _, csrf_token = _set_auth_cookies(response, user)
    return ok(
        {"user": _serialize_user(user), "access_token": access_token, "csrf_token": csrf_token},
        message="Signed in successfully.",
    )


@router.post("/logout")
def logout(response: Response):
    response.delete_cookie("hm_access_token", path="/")
    response.delete_cookie("hm_refresh_token", path="/")
    return ok(message="Signed out successfully.")


@router.post("/refresh")
def refresh_token(
    response: Response,
    db: Session = Depends(get_db),
    hm_refresh_token: str | None = Cookie(default=None),
):
    if not hm_refresh_token:
        raise AppError("Refresh token missing.", status_code=401, error_code="NO_REFRESH_TOKEN")
    try:
        payload = decode_token(hm_refresh_token, expected_type="refresh")
        user_id = int(payload["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise AppError("Invalid or expired session.", status_code=401, error_code="INVALID_REFRESH_TOKEN")

    user = _load_full_user(db, user_id)
    if not user or not user.is_active or user.is_deleted:
        raise AppError("Account unavailable.", status_code=401, error_code="ACCOUNT_UNAVAILABLE")

    access_token, _, csrf_token = _set_auth_cookies(response, user)
    return ok({"user": _serialize_user(user), "access_token": access_token, "csrf_token": csrf_token})


@router.get("/me")
def me(user: User = Depends(get_current_user)):
    return ok({"user": _serialize_user(user)})


@router.post("/change-password")
def change_password(
    payload: PasswordChangeRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, user.password_hash):
        raise AppError("Current password is incorrect.", status_code=400, error_code="WRONG_PASSWORD")
    user.password_hash = hash_password(payload.new_password)
    record_audit_log(db, "user.password_changed", "user", str(user.id), user.id, get_client_ip(request))
    db.commit()
    return ok(message="Password updated successfully.")


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    email = payload.email.strip().lower()
    user = db.scalar(select(User).where(User.email == email, User.is_deleted.is_(False)))
    reset_token = None
    if user:
        reset_token = create_token(str(user.id), token_type="reset")
        record_audit_log(db, "user.password_reset_requested", "user", str(user.id), user.id, get_client_ip(request))
        db.commit()

    # Never leak account existence in production; include token only in local development/test
    data = {"sent": True}
    if not settings.is_production and reset_token:
        data["dev_reset_token"] = reset_token
    return ok(
        data,
        message="If an account matches this email, password reset instructions have been issued.",
    )


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, request: Request, db: Session = Depends(get_db)):
    try:
        decoded = decode_token(payload.token, expected_type="reset")
        user_id = int(decoded["sub"])
    except (jwt.PyJWTError, KeyError, ValueError):
        raise AppError("Invalid or expired password reset token.", status_code=400, error_code="INVALID_RESET_TOKEN")

    user = db.get(User, user_id)
    if not user or user.is_deleted:
        raise AppError("Account not found.", status_code=404, error_code="USER_NOT_FOUND")

    user.password_hash = hash_password(payload.new_password)
    record_audit_log(db, "user.password_reset_completed", "user", str(user.id), user.id, get_client_ip(request))
    db.commit()
    return ok(message="Your password has been reset. You may now sign in.")
