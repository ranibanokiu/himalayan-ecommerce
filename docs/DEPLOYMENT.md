# HIMALAYAN — Production Deployment Guide

## 1. Pre-Launch Security Checklist

- Generate a cryptographically random 64-byte `SECRET_KEY`:
  ```bash
  python -c "import secrets; print(secrets.token_urlsafe(48))"
  ```
- Set `APP_ENV=production`, `DEBUG=false`, `COOKIE_SECURE=true`, and `RUN_DEV_SEED=false` in `.env`.
- Use strong, unique credentials for `POSTGRES_USER` and `POSTGRES_PASSWORD`.
- Remove or replace all `[SAMPLE]` products seeded during development and upload official HIMALAYAN product photography and optional `.glb` 3D assets.
- Configure verified corporate bank transfer instructions in **Admin -> Settings**.
- Only set `ONLINE_PAYMENT_ENABLED=true` after configuring verified merchant API keys and webhook signing secrets (`STRIPE_SECRET_KEY` + `STRIPE_WEBHOOK_SECRET` or `PAYFAST_*`).

## 2. Production Docker Compose Launch (HTTPS)

1. Place your TLS certificate chain and private key in `./certs/fullchain.pem` and `./certs/privkey.pem` (e.g., via Let's Encrypt / Certbot).
2. Launch with the production override:
   ```bash
   docker compose -f docker-compose.yml -f docker-compose.prod.yml up -d --build
   ```
3. Run migrations:
   ```bash
   docker compose exec backend alembic upgrade head
   ```
4. Bootstrap your first Super Admin account safely using one-off environment variables (do not store live admin passwords in `.env` long-term):
   ```bash
   docker compose exec -e SEED_SUPER_ADMIN_EMAIL=founder@yourdomain.pk -e SEED_SUPER_ADMIN_PASSWORD='STRONG_UNIQUE_PASSWORD' backend python -c "from app.core.database import SessionLocal; from scripts.seed import seed_roles_and_permissions, seed_admin_users; db=SessionLocal(); r=seed_roles_and_permissions(db); seed_admin_users(db, r); db.commit()"
   ```

## 3. PostgreSQL Backup & Restore

### Daily Compressed Backup
```bash
docker compose exec -T db pg_dump -U "$POSTGRES_USER" "$POSTGRES_DB" | gzip > backups/himalayan_$(date +%Y%m%d_%H%M%S).sql.gz
```

### Restore Backup
```bash
gunzip -c backups/himalayan_YYYYMMDD_HHMMSS.sql.gz | docker compose exec -T db psql -U "$POSTGRES_USER" -d "$POSTGRES_DB"
```

## 4. CDN & Media Optimization

- Serve `/assets/` and `/uploads/` behind Cloudflare or CloudFront for global edge caching and automatic WebP/AVIF negotiation.
- Keep uploaded `.glb` 3D handbag models compressed (Draco/meshopt, under 3 MB) — the storefront Three.js viewer lazy-loads models only when the user opens the **360° 3D Studio** tab.
