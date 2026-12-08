from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import Field, field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
        case_sensitive=False,
    )

    APP_NAME: str = "HIMALAYAN"
    APP_ENV: str = "development"
    DEBUG: bool = False
    API_V1_PREFIX: str = "/api/v1"
    FRONTEND_URL: str = "http://localhost:8080"
    ALLOWED_ORIGINS: str = "http://localhost:8080,http://127.0.0.1:8080,http://localhost:3000"

    # Security
    SECRET_KEY: str = Field(
        default="dev-only-change-me-before-production-use-64-bytes-entropy-key",
        min_length=32,
    )
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 14
    COOKIE_SECURE: bool = False
    COOKIE_SAMESITE: str = "lax"
    CSRF_COOKIE_NAME: str = "hm_csrf_token"

    # Database
    DATABASE_URL: str = "postgresql+psycopg://himalayan_user:himalayan_dev_pass@db:5432/himalayan_db"

    # Uploads
    UPLOAD_DIR: str = str(Path(__file__).resolve().parents[2] / "uploads")
    MAX_UPLOAD_MB: int = 10

    # Rate Limiting
    RATE_LIMIT_PER_MINUTE: int = 120
    RATE_LIMIT_AUTH_PER_MINUTE: int = 20

    # Payment Providers (never fake online payments when disabled/unconfigured)
    ONLINE_PAYMENT_ENABLED: bool = False
    STRIPE_SECRET_KEY: str = ""
    STRIPE_WEBHOOK_SECRET: str = ""
    PAYFAST_MERCHANT_ID: str = ""
    PAYFAST_SECURED_KEY: str = ""
    PAYFAST_WEBHOOK_SECRET: str = ""

    @property
    def cors_origins(self) -> List[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]

    @property
    def is_production(self) -> bool:
        return self.APP_ENV.lower() == "production"

    @field_validator("COOKIE_SAMESITE")
    @classmethod
    def validate_samesite(cls, value: str) -> str:
        lowered = value.lower()
        if lowered not in {"lax", "strict", "none"}:
            return "lax"
        return lowered


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
