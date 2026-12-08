from conftest import auth_headers


def test_cod_order_transaction_stock_deduction_tracking_and_cancel(client):
    cust_h = auth_headers(client, "client@himalayan.pk")
    admin_h = auth_headers(client, "super@himalayan.pk")

    prod = client.get("/api/v1/products?category=tote-bags").json()["data"][0]
    variant = prod["variants"][0]
    initial_stock = variant["stock_quantity"]

    # Add to cart
    add = client.post(
        "/api/v1/cart/items",
        headers=cust_h,
        json={"product_id": prod["id"], "variant_id": variant["id"], "quantity": 2},
    )
    assert add.status_code == 201

    # Online payment gateway must reject when unconfigured (never fake payment)
    bad_pay = client.post(
        "/api/v1/orders",
        headers=cust_h,
        json={
            "customer_name": "Test Client",
            "customer_email": "client@himalayan.pk",
            "customer_phone": "+923001112233",
            "shipping_address_line1": "12-B Gulberg III",
            "shipping_city": "Lahore",
            "shipping_postal_code": "54660",
            "shipping_country": "Pakistan",
            "payment_method": "online_gateway",
        },
    )
    assert bad_pay.status_code == 400
    assert bad_pay.json()["error_code"] == "ONLINE_PAYMENT_UNAVAILABLE"

    # Place COD order
    order_res = client.post(
        "/api/v1/orders",
        headers=cust_h,
        json={
            "customer_name": "Test Client",
            "customer_email": "client@himalayan.pk",
            "customer_phone": "+923001112233",
            "shipping_address_line1": "12-B Gulberg III",
            "shipping_city": "Lahore",
            "shipping_postal_code": "54660",
            "shipping_country": "Pakistan",
            "coupon_code": "SAMPLE10",
            "payment_method": "cod",
        },
    )
    assert order_res.status_code == 201, order_res.text
    order = order_res.json()["data"]
    assert order["status"] == "pending"
    assert order["discount_amount"] > 0
    assert order["payments"][0]["method"] == "cod"

    # Verify stock decremented accurately
    refreshed_prod = client.get(f"/api/v1/products/{prod['slug']}").json()["data"]
    refreshed_var = next(v for v in refreshed_prod["variants"] if v["id"] == variant["id"])
    assert refreshed_var["stock_quantity"] == initial_stock - 2

    # Cart should now be empty
    assert client.get("/api/v1/cart", headers=cust_h).json()["data"]["item_count"] == 0

    # Public order tracking works
    track = client.post(
        "/api/v1/orders/track",
        json={"order_number": order["order_number"], "email": "client@himalayan.pk"},
    )
    assert track.status_code == 200
    assert track.json()["data"]["order_number"] == order["order_number"]

    # Cancel restores stock
    cancel = client.post(f"/api/v1/orders/{order['order_number']}/cancel", headers=cust_h)
    assert cancel.status_code == 200
    assert cancel.json()["data"]["status"] == "cancelled"

    restored_prod = client.get(f"/api/v1/products/{prod['slug']}").json()["data"]
    restored_var = next(v for v in restored_prod["variants"] if v["id"] == variant["id"])
    assert restored_var["stock_quantity"] == initial_stock

    # Insufficient stock direct checkout fails cleanly without negative inventory
    oversell = client.post(
        "/api/v1/orders",
        headers=cust_h,
        json={
            "customer_name": "Test Client",
            "customer_email": "client@himalayan.pk",
            "customer_phone": "+923001112233",
            "shipping_address_line1": "12-B Gulberg III",
            "shipping_city": "Lahore",
            "shipping_postal_code": "54660",
            "shipping_country": "Pakistan",
            "payment_method": "cod",
            "items": [{"variant_id": variant["id"], "quantity": 20}],
        },
    )
    assert oversell.status_code == 409
    assert oversell.json()["error_code"] == "INSUFFICIENT_STOCK"

    # Admin updates another order to delivered -> customer submits verified purchase review & return request
    order2 = client.post(
        "/api/v1/orders",
        headers=cust_h,
        json={
            "customer_name": "Test Client",
            "customer_email": "client@himalayan.pk",
            "customer_phone": "+923001112233",
            "shipping_address_line1": "12-B Gulberg III",
            "shipping_city": "Lahore",
            "shipping_postal_code": "54660",
            "shipping_country": "Pakistan",
            "payment_method": "cod",
            "items": [{"variant_id": variant["id"], "quantity": 1}],
        },
    ).json()["data"]

    upd = client.patch(
        f"/api/v1/admin/orders/{order2['id']}",
        headers=admin_h,
        json={"status": "delivered", "courier_name": "TCS", "tracking_number": "TCS-998877"},
    )
    assert upd.status_code == 200
    assert upd.json()["data"]["tracking_number"] == "TCS-998877"

    rev = client.post(
        "/api/v1/reviews",
        headers=cust_h,
        json={"product_id": prod["id"], "rating": 5, "title": "Superb Craft", "comment": "Immaculate structure and stitching."},
    )
    assert rev.status_code == 201
    assert rev.json()["data"]["is_verified_purchase"] is True

    ret = client.post(
        "/api/v1/returns",
        headers=cust_h,
        json={"order_id": order2["id"], "reason": "Prefer Warm Sand color instead"},
    )
    assert ret.status_code == 201
