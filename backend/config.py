"""
Refel Configuration Module
Manages environment variables and runtime settings with clean validation.
Gemini API key is optional — Refel's core Check-In & Review Studio runs 100% locally.
"""

from pathlib import Path
from typing import List
from pydantic import Field, validator
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(Path(__file__).parent.parent / ".env"),
        env_file_encoding="utf-8",
        case_sensitive=False,
        extra="ignore",
    )

    # Database
    database_url: str = Field(
        default="postgresql://healthloom:healthloom@localhost:5432/healthloom",
        description="PostgreSQL connection string",
    )
    db_password: str = Field(default="healthloom")

    # Optional Gemini Vision API (only used when a coach uploads a PDF in Quarterly Labs)
    gemini_api_key: str = Field(default="")
    gemini_model: str = Field(default="gemini-2.0-flash-exp")

    # Application
    environment: str = Field(default="development")
    api_host: str = Field(default="0.0.0.0")
    api_port: int = Field(default=8000, ge=1024, le=65535)
    api_reload: bool = Field(default=True)

    # CORS
    cors_origins: str = Field(
        default="http://localhost:5173,http://localhost:3000,http://127.0.0.1:3000"
    )

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.cors_origins.split(",") if o.strip()]

    # Media & Upload Limits
    max_upload_size_mb: int = Field(default=15, ge=1, le=50)

    @property
    def max_upload_size_bytes(self) -> int:
        return self.max_upload_size_mb * 1024 * 1024

    # Security
    secret_key: str = Field(
        default="development-secret-key-change-in-production",
        min_length=32,
    )
    session_expiration_minutes: int = Field(default=10080, ge=30)  # 7 days

    # Logging
    log_level: str = Field(default="INFO")
    log_format: str = Field(default="json")

    @property
    def base_dir(self) -> Path:
        return Path(__file__).parent

    @property
    def upload_dir(self) -> Path:
        path = self.base_dir / "uploads"
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def photos_dir(self) -> Path:
        path = self.upload_dir / "photos"
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def audio_dir(self) -> Path:
        path = self.upload_dir / "audio"
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def labs_tmp_dir(self) -> Path:
        path = self.upload_dir / "labs_tmp"
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def has_real_gemini_key(self) -> bool:
        key = (self.gemini_api_key or "").strip()
        return bool(key) and "placeholder" not in key.lower() and key != "your_gemini_api_key_here"

    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def is_development(self) -> bool:
        return self.environment == "development"

    @validator("environment")
    def validate_environment(cls, v: str) -> str:
        allowed = ["development", "staging", "production"]
        if v not in allowed:
            raise ValueError(f"Environment must be one of {allowed}")
        return v

    @validator("log_level")
    def validate_log_level(cls, v: str) -> str:
        allowed = ["DEBUG", "INFO", "WARNING", "ERROR", "CRITICAL"]
        v = v.upper()
        if v not in allowed:
            raise ValueError(f"Log level must be one of {allowed}")
        return v

    def get_database_url_async(self) -> str:
        return self.database_url.replace("postgresql://", "postgresql+asyncpg://")


settings = Settings()
