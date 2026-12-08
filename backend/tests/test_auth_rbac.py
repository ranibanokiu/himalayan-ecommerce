from conftest import auth_headers


def test_register_login_and_password_flows(client):
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Ayesha Khan",
            "email": "ayesha@example.com",
            "password": "StrongPassword1!",
            "phone": "+923001234567",
        },
    )
    assert reg.status_code == 201
    body = reg.json()
    assert body["success"] is True
    assert "customer" in body["data"]["user"]["roles"]
    token = body["data"]["access_token"]

    # Duplicate email blocked
    dup = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Dup", "email": "ayesha@example.com", "password": "StrongPassword1!"},
    )
    assert dup.status_code == 409

    # Profile fetch with Bearer token
    me = client.get("/api/v1/auth/me", headers={"Authorization": f"Bearer {token}"})
    assert me.status_code == 200
    assert me.json()["data"]["user"]["email"] == "ayesha@example.com"

    # Password change
    ch = client.post(
        "/api/v1/auth/change-password",
        headers={"Authorization": f"Bearer {token}"},
        json={"current_password": "StrongPassword1!", "new_password": "NewStrongPassword2!"},
    )
    assert ch.status_code == 200

    # Forgot & reset password
    fp = client.post("/api/v1/auth/forgot-password", json={"email": "ayesha@example.com"})
    assert fp.status_code == 200
    reset_token = fp.json()["data"]["dev_reset_token"]
    rp = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": "ResetPassword3!"},
    )
    assert rp.status_code == 200

    login_res = client.post("/api/v1/auth/login", json={"email": "ayesha@example.com", "password": "ResetPassword3!"})
    assert login_res.status_code == 200


def test_csrf_enforced_for_cookie_mutations(client):
    login = client.post("/api/v1/auth/login", json={"email": "client@himalayan.pk", "password": "TestPass123!"})
    assert login.status_code == 200
    csrf_token = login.json()["data"]["csrf_token"]

    # Cookie-authenticated PATCH without X-CSRF-Token should be blocked (403)
    blocked = client.patch("/api/v1/users/profile", json={"full_name": "Blocked Name"})
    assert blocked.status_code == 403

    # With matching X-CSRF-Token succeeds
    allowed = client.patch(
        "/api/v1/users/profile",
        headers={"X-CSRF-Token": csrf_token},
        json={"full_name": "Verified Client Name"},
    )
    assert allowed.status_code == 200
    assert allowed.json()["data"]["full_name"] == "Verified Client Name"


def test_rbac_enforcement_across_roles(client):
    cust_h = auth_headers(client, "client@himalayan.pk")
    order_mgr_h = auth_headers(client, "orders@himalayan.pk")
    store_mgr_h = auth_headers(client, "store@himalayan.pk")
    super_h = auth_headers(client, "super@himalayan.pk")

    # Customer cannot access admin analytics or orders
    assert client.get("/api/v1/analytics/dashboard", headers=cust_h).status_code == 403
    assert client.get("/api/v1/admin/orders", headers=cust_h).status_code == 403

    # Order Manager can access orders & analytics, but NOT products or admin users
    assert client.get("/api/v1/admin/orders", headers=order_mgr_h).status_code == 200
    assert client.get("/api/v1/analytics/dashboard", headers=order_mgr_h).status_code == 200
    assert client.get("/api/v1/admin/products", headers=order_mgr_h).status_code == 403
    assert client.get("/api/v1/admin/users", headers=order_mgr_h).status_code == 403

    # Store Manager can manage products & CMS, but NOT admin users
    assert client.get("/api/v1/admin/products", headers=store_mgr_h).status_code == 200
    assert client.get("/api/v1/admin/users", headers=store_mgr_h).status_code == 403

    # Super Admin can access admin users and audit logs
    assert client.get("/api/v1/admin/users", headers=super_h).status_code == 200
    assert client.get("/api/v1/admin/audit-logs", headers=super_h).status_code == 200
