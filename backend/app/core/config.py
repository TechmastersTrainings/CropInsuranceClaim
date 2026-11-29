import logging
from typing import List, Union
from pydantic import field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

logger = logging.getLogger("uvicorn.error")

INSECURE_DEFAULT_SECRET = "insecure_dev_secret_key_change_in_production_min_32_bytes_long"


class Settings(BaseSettings):
    PROJECT_NAME: str = "AgriClaim Shield - Crop Insurance Automation"
    VERSION: str = "1.1.0"
    ENVIRONMENT: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"

    SECRET_KEY: str = INSECURE_DEFAULT_SECRET
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7

    # Primary database. Any SQLAlchemy URL works (PostgreSQL in Docker/CI, MySQL via PyMySQL,
    # or SQLite for zero-setup local development). Outside production, an unreachable
    # server database falls back to SQLITE_FALLBACK_URL (see backend/app/db/session.py).
    DATABASE_URL: str = "sqlite:///./backend/app.db"
    SQLITE_FALLBACK_URL: str = "sqlite:///./backend/app.db"
    # Hosted deployments (Render + Neon) set this to false so an unreachable Neon database
    # fails the boot loudly instead of silently writing into an ephemeral SQLite file.
    ALLOW_SQLITE_FALLBACK: bool = True

    # Public self-registration is limited to farmers. Insurer / admin / auditor accounts are
    # provisioned by an administrator (POST /api/v1/admin/users) unless this is enabled.
    ALLOW_PRIVILEGED_SELF_REGISTRATION: bool = False

    # CORS
    CORS_ORIGINS: Union[List[str], str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:3000",
        "http://127.0.0.1:3000",
        "https://crop-insurance-claim.vercel.app"
    ]
    # Optional regex for origins that cannot be listed up front (e.g. Vercel preview deployments)
    CORS_ORIGIN_REGEX: str = r"^https://.*\.vercel\.app$"

    # Upload storage
    UPLOAD_DIR: str = "./backend/uploads"
    MAX_UPLOAD_SIZE_BYTES: int = 15 * 1024 * 1024  # 15 MB

    # IoT ingestion always requires this shared secret in the X-Device-Key header.
    # An empty value DISABLES ingestion (fail closed) rather than allowing anonymous frames.
    IOT_INGEST_API_KEY: str = ""
    # Unknown devices are rejected by default; provision them explicitly via /devices.
    IOT_AUTO_PROVISION_DEVICES: bool = False

    # Blockchain Network
    FABRIC_CHANNEL_NAME: str = "cropinsurancechannel"
    FABRIC_CHAINCODE_NAME: str = "claimlifecycle"

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def assemble_cors_origins(cls, v: Union[str, List[str]]) -> List[str]:
        if isinstance(v, str):
            return [origin.strip() for origin in v.split(",") if origin.strip()]
        elif isinstance(v, list):
            return v
        return ["http://localhost:5173", "http://127.0.0.1:5173"]

    @field_validator("DATABASE_URL", "SQLITE_FALLBACK_URL", mode="before")
    @classmethod
    def normalise_database_url(cls, v: str) -> str:
        """Accepts the URL formats Neon and Render hand out (postgres://, postgresql://)."""
        if not isinstance(v, str):
            return v
        v = v.strip()
        if v.startswith("postgres://"):
            v = "postgresql://" + v[len("postgres://"):]
        if v.startswith("postgresql://"):
            v = "postgresql+psycopg2://" + v[len("postgresql://"):]
        return v

    @model_validator(mode="after")
    def enforce_production_safety(self):
        if self.is_production:
            if self.SECRET_KEY == INSECURE_DEFAULT_SECRET or len(self.SECRET_KEY) < 32:
                raise ValueError("SECRET_KEY must be set to a random value of at least 32 characters in production.")
            if len(self.IOT_INGEST_API_KEY) < 16:
                raise ValueError("IOT_INGEST_API_KEY must be set to a secret of at least 16 characters in production.")
            if self.IOT_AUTO_PROVISION_DEVICES:
                logger.warning("IOT_AUTO_PROVISION_DEVICES is disabled in production.")
                self.IOT_AUTO_PROVISION_DEVICES = False
        return self

    @property
    def is_production(self) -> bool:
        return self.ENVIRONMENT.lower() == "production"

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        case_sensitive=True,
        extra="ignore"
    )


settings = Settings()
