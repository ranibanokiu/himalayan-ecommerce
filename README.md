# HIMALAYAN — Luxury Handbag E-Commerce Platform

> **"Carry Your Identity."**

A production-ready, full-stack luxury handbag e-commerce platform designed for **HIMALAYAN** (Pakistan-first with international expansion support). Built strictly with **HTML5, production-compiled Tailwind CSS, Vanilla ES6 JavaScript, GSAP, Three.js**, a modular **FastAPI + SQLAlchemy 2.0 + Alembic + PostgreSQL** backend, and **Docker + Nginx** infrastructure.

---

## Architecture Overview

- **Frontend (`frontend/`)**: Plain HTML5 + production Tailwind CSS (`npm run build:css`, zero CDN Tailwind in production) + Vanilla ES6 JavaScript modules + GSAP scroll/hero/magnetic animations + lazy-loaded Three.js GLB/GLTF 360° viewer.
  - **18 Customer-Facing Pages**: Home, Shop, Collections, Product Details, Our Story, Journal, Contact, Shopping Cart, Checkout, Login, Register, Customer Dashboard, Wishlist, Order Tracking, FAQ, Privacy Policy, Terms & Conditions, Shipping & Returns.
  - **16 Separate Admin Pages (`/admin/`)**: Admin Login, Dashboard, Products, Add/Edit Product, Categories, Collections, Inventory, Orders & Returns, Customers, Reviews Moderation, Coupons, Homepage CMS, Newsletter, Sales Analytics, Admin Users & Roles, Store Settings.
- **Backend (`backend/`)**: FastAPI REST API (`/api/v1/*`) with Pydantic v2 validation, SQLAlchemy 2.0 ORM (29 normalized PostgreSQL tables), Alembic migrations, memory-hard `scrypt` password hashing, HttpOnly JWT cookies + double-submit CSRF protection, sliding-window rate limiting, security headers, audit logging, and backend-enforced RBAC (`super_admin`, `store_manager`, `order_manager`, `customer`).
- **Database**: PostgreSQL 16 with persistent volume (`himalayan_pgdata`), foreign key constraints, composite indexes, `Numeric(12, 2)` pricing, UTC timestamps, soft deletion, and row-locked atomic order transactions (`SELECT ... FOR UPDATE`).
- **Reverse Proxy (`nginx/`)**: Nginx routing `/` to frontend, `/api/` & `/uploads/` & `/health` & `/sitemap.xml` to FastAPI with gzip compression, asset caching, and security headers.

---

## Quick Start (Local Development with Docker)

1. **Create your `.env` file** from `.env.example` and set strong passwords/secrets:

```bash
cp .env.example .env
```

Edit `.env` to set `SECRET_KEY`, `POSTGRES_PASSWORD`, and (for local development only) `SEED_SUPER_ADMIN_EMAIL` / `SEED_SUPER_ADMIN_PASSWORD`.

2. **Build and launch all 4 services** (PostgreSQL, FastAPI, Tailwind-compiled Frontend, Nginx):

```bash
docker compose up --build
```

3. **Access the platform**:
   - Storefront: `http://localhost:8080/`
   - Admin Dashboard: `http://localhost:8080/admin/login.html`
   - OpenAPI / Swagger Docs: `http://localhost:8080/api/docs`
   - Health Check: `http://localhost:8080/health`
   - XML Sitemap: `http://localhost:8080/sitemap.xml`

---

## Database Migrations & Development Seed Commands

Migrations run automatically on container startup via `backend/scripts/entrypoint.sh`. To run them manually:

```bash
# Run Alembic migrations
docker compose exec backend alembic upgrade head

# Create a new migration after model changes
docker compose exec backend alembic revision --autogenerate -m "describe_change"

# Run development sample seed (clearly labeled [SAMPLE] products only)
docker compose exec backend python scripts/seed.py
```

> **Note on Sample Data & Placeholders**: `scripts/seed.py` populates only clearly identified `[SAMPLE]` handbags, SVG studio placeholders, Pakistan shipping methods, default CMS settings, and a sample test coupon (`SAMPLE10`). It does **not** fabricate customer accounts, fake reviews, or fake sales figures. Replace sample products and studio placeholders with official HIMALAYAN product photography and optional `.glb` 3D models via the Admin Dashboard before going live.

---

## Running Backend Tests

```bash
cd backend
python -m venv .venv
# Windows: .venv\Scripts\activate  |  Linux/macOS: source .venv/bin/activate
pip install -r requirements.txt
pytest -v
```

---

## Payment Methods & Security Policy

- **Cash on Delivery (COD)**: Enabled and prioritized for nationwide Pakistan orders.
- **Direct Bank Transfer**: Supported with client transaction reference submission and admin verification.
- **Online Payment Gateway**: Disabled by default (`ONLINE_PAYMENT_ENABLED=false`). The backend explicitly rejects online card checkout until live merchant credentials and HMAC webhook secrets (`STRIPE_*` or `PAYFAST_*`) are configured in `.env`.

See [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md) for production deployment, TLS/HTTPS setup, and PostgreSQL backup procedures.
