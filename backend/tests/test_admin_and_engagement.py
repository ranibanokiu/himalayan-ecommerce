from conftest import auth_headers


def test_admin_crud_cms_newsletter_and_seo(client):
    admin_h = auth_headers(client, "super@himalayan.pk")

    # Create category
    cat = client.post(
        "/api/v1/admin/categories",
        headers=admin_h,
        json={"name": "Travel Weekenders", "slug": "travel-weekenders", "description": "Weekend leather travel bags"},
    )
    assert cat.status_code == 201
    cat_id = cat.json()["data"]["id"]

    # Create product
    prod = client.post(
        "/api/v1/admin/products",
        headers=admin_h,
        json={
            "category_id": cat_id,
            "title": "[SAMPLE] Swat Weekender",
            "slug": "sample-swat-weekender",
            "sku": "HML-SAMPLE-WK-01",
            "description": "Development sample weekender bag.",
            "base_price": 48000,
            "variants": [
                {"sku": "HML-SAMPLE-WK-01-BRN", "color_name": "Leather Brown", "color_hex": "#75523B", "stock_quantity": 5}
            ],
            "images": [{"url": "/assets/images/cat-tote.svg", "alt_text": "Swat Weekender"}],
        },
    )
    assert prod.status_code == 201
    assert prod.json()["data"]["slug"] == "sample-swat-weekender"

    # Update Homepage CMS and confirm public settings reflects update
    cms = client.put(
        "/api/v1/admin/settings/homepage_cms",
        headers=admin_h,
        json={"value": {"hero_headline": "Timeless Architecture."}, "category": "cms", "is_public": True},
    )
    assert cms.status_code == 200
    pub_settings = client.get("/api/v1/public/settings").json()["data"]
    assert pub_settings["homepage_cms"]["hero_headline"] == "Timeless Architecture."

    # Newsletter subscribe & CSV export
    sub = client.post("/api/v1/public/newsletter", json={"email": "vip@example.com", "source": "homepage"})
    assert sub.status_code == 201
    csv_res = client.get("/api/v1/admin/newsletter/export", headers=admin_h)
    assert csv_res.status_code == 200
    assert "vip@example.com" in csv_res.text

    # Contact inquiry
    inq = client.post(
        "/api/v1/public/contact",
        json={
            "full_name": "Zainab Ali",
            "email": "zainab@example.com",
            "subject": "Private Styling",
            "message": "Inquiring about structured tote availability in Lahore.",
        },
    )
    assert inq.status_code == 201

    # Sitemap XML & Security headers
    sitemap = client.get("/api/v1/public/sitemap.xml")
    assert sitemap.status_code == 200
    assert "sample-swat-weekender" in sitemap.text
    assert sitemap.headers["x-content-type-options"] == "nosniff"
    assert sitemap.headers["x-frame-options"] == "DENY"
