from conftest import auth_headers


def test_catalog_filtering_search_and_detail(client):
    res = client.get("/api/v1/products?category=tote-bags&sort=price_asc")
    assert res.status_code == 200
    items = res.json()["data"]
    assert len(items) >= 2
    assert items[0]["effective_price"] <= items[1]["effective_price"]

    search_res = client.get("/api/v1/products?search=Evening")
    assert search_res.status_code == 200
    assert any("Evening" in p["title"] for p in search_res.json()["data"])

    slug = items[0]["slug"]
    detail = client.get(f"/api/v1/products/{slug}")
    assert detail.status_code == 200
    d = detail.json()["data"]
    assert d["slug"] == slug
    assert len(d["variants"]) >= 1
    assert "related_products" in d


def test_guest_cart_coupon_and_login_merge(client):
    products = client.get("/api/v1/products").json()["data"]
    prod = products[0]
    variant = prod["variants"][0]

    guest_headers = {"X-Cart-Session": "guest-session-test-001"}
    add = client.post(
        "/api/v1/cart/items",
        headers=guest_headers,
        json={"product_id": prod["id"], "variant_id": variant["id"], "quantity": 1},
    )
    assert add.status_code == 201
    cart = add.json()["data"]
    assert cart["item_count"] == 1
    assert cart["subtotal"] == variant["effective_price"]

    # Apply sample coupon
    cp = client.post("/api/v1/cart/coupon", headers=guest_headers, json={"code": "SAMPLE10"})
    assert cp.status_code == 200
    assert cp.json()["data"]["discount_amount"] > 0

    # Login with guest_cart_token merges into authenticated user's cart
    login = client.post(
        "/api/v1/auth/login",
        json={
            "email": "client@himalayan.pk",
            "password": "TestPass123!",
            "guest_cart_token": "guest-session-test-001",
        },
    )
    assert login.status_code == 200
    token = login.json()["data"]["access_token"]
    user_cart = client.get("/api/v1/cart", headers={"Authorization": f"Bearer {token}"}).json()["data"]
    assert user_cart["item_count"] == 1
    assert user_cart["coupon"]["code"] == "SAMPLE10"


def test_wishlist_flow(client):
    headers = auth_headers(client, "client@himalayan.pk")
    prod = client.get("/api/v1/products").json()["data"][0]

    add = client.post("/api/v1/wishlist", headers=headers, json={"product_id": prod["id"]})
    assert add.status_code == 201

    wl = client.get("/api/v1/wishlist", headers=headers).json()["data"]
    assert len(wl) == 1
    assert wl[0]["product_id"] == prod["id"]

    rem = client.delete(f"/api/v1/wishlist/{prod['id']}", headers=headers)
    assert rem.status_code == 200
    assert len(client.get("/api/v1/wishlist", headers=headers).json()["data"]) == 0
