import os
import sys
from pathlib import Path

os.environ["APP_ENV"] = "test"
os.environ["DATABASE_URL"] = "sqlite:///./test_himalayan.db"
os.environ["SECRET_KEY"] = "test-only-secret-key-with-sufficient-length-for-jwt-hs256"

BACKEND_ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(BACKEND_ROOT))

import pytest
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import get_db
from app.core.security import hash_password
from app.main import app
from app.models import Base, User, UserRole
from scripts.seed import (
    seed_roles_and_permissions,
    seed_sample_catalog,
    seed_shipping_methods,
    seed_store_settings,
)

TEST_DB_PATH = BACKEND_ROOT / "test_himalayan.db"
engine = create_engine(f"sqlite:///{TEST_DB_PATH}", connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(bind=engine, autoflush=False, autocommit=False, expire_on_commit=False)


def override_get_db():
    db = TestingSessionLocal()
    try:
        yield db
    finally:
        db.close()


app.dependency_overrides[get_db] = override_get_db


@pytest.fixture(scope="function")
def db_session():
    Base.metadata.drop_all(bind=engine)
    Base.metadata.create_all(bind=engine)
    db = TestingSessionLocal()
    try:
        roles = seed_roles_and_permissions(db)
        seed_shipping_methods(db)
        seed_store_settings(db)
        seed_sample_catalog(db)

        # Create test staff accounts for RBAC verification
        for email, role_name, name in [
            ("super@himalayan.pk", "super_admin", "Test Super Admin"),
            ("store@himalayan.pk", "store_manager", "Test Store Manager"),
            ("orders@himalayan.pk", "order_manager", "Test Order Manager"),
            ("client@himalayan.pk", "customer", "Test Client"),
        ]:
            u = User(
                email=email,
                password_hash=hash_password("TestPass123!"),
                full_name=name,
                phone="+923001112233",
                is_active=True,
                is_verified=True,
            )
            db.add(u)
            db.flush()
            db.add(UserRole(user_id=u.id, role_id=roles[role_name].id))
        db.commit()
        yield db
    finally:
        db.close()


@pytest.fixture(scope="function")
def client(db_session):
    with TestClient(app) as c:
        yield c


def auth_headers(client: TestClient, email: str, password: str = "TestPass123!") -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"email": email, "password": password})
    assert res.status_code == 200, res.text
    token = res.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}
