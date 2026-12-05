"""Application configuration.

All secrets and environment-specific values are read from the environment
(optionally a local ``backend/.env`` file, which is git-ignored). Nothing in
this module writes secrets to disk or to logs.
"""

from __future__ import annotations

from functools import lru_cache
from typing import Literal

from pydantic import Field, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

DEV_JWT_SECRET = "dev-only-insecure-jwt-secret-change-before-deploying"

Environment = Literal["development", "test", "staging", "production"]
RepositoryBackend = Literal["auto", "memory", "postgres"]


class Settings(BaseSettings):
    """Runtime settings for the MEDORA API."""

    model_config = SettingsConfigDict(
        env_file=(".env",),
        env_prefix="MEDORA_",
        case_sensitive=False,
        extra="ignore",
    )

    # -- application -------------------------------------------------------
    app_name: str = "MEDORA API"
    version: str = "2.0.0"
    environment: Environment = "development"
    debug: bool = False
    api_prefix: str = "/api/v1"
    docs_enabled: bool = True
    public_base_url: str = "http://127.0.0.1:8000"

    # -- persistence -------------------------------------------------------
    repository_backend: RepositoryBackend = "auto"
    database_url: str | None = None
    database_pool_size: int = 5
    database_pool_recycle_seconds: int = 1800

    # -- authentication ----------------------------------------------------
    jwt_secret: SecretStr = SecretStr(DEV_JWT_SECRET)
    jwt_algorithm: str = "HS256"
    jwt_issuer: str = "medora.local"
    jwt_audience: str = "medora-api"
    access_token_minutes: int = 480
    refresh_token_days: int = 30
    password_min_length: int = 10
    auth_max_attempts: int = 8
    auth_window_seconds: int = 900
    auth_lockout_seconds: int = 900
    expose_verification_token: bool = True
    verification_token_minutes: int = 60 * 24

    # -- web security ------------------------------------------------------
    cors_origins: str = "http://127.0.0.1:5173,http://localhost:5173"
    max_request_bytes: int = 1_000_000
    security_headers_enabled: bool = True

    # -- clinical safety policy -------------------------------------------
    # When false (the production default) interaction findings must come from
    # evidence rows marked clinically reviewed; unreviewed/demo evidence is
    # returned only as an explicit limitation, never as a finding.
    allow_unverified_evidence: bool = True
    demo_seed: bool = True
    prototype_banner: bool = True

    # -- external data sources (all optional; no fabrication is permitted) --
    dailymed_base_url: str = "https://dailymed.nlm.nih.gov/dailymed/services/v2"
    rxnorm_base_url: str = "https://rxnav.nlm.nih.gov/REST"
    openfda_base_url: str = "https://api.fda.gov/drug/event.json"
    openfda_api_key: SecretStr | None = None
    umls_api_key: SecretStr | None = None
    umls_base_url: str = "https://uts-ws.nlm.nih.gov/rest"
    snomed_licence_reference: str | None = None
    http_timeout_seconds: float = 20.0
    user_agent: str = "MEDORA-Prototype/2.0 (medicine-safety research prototype)"

    # -- email / notifications --------------------------------------------
    # The prototype never sends real email; tokens are returned in development
    # only and every simulated delivery is logged as simulated.
    email_delivery_mode: Literal["simulated", "smtp"] = "simulated"
    smtp_host: str | None = None
    smtp_port: int = 587
    smtp_username: str | None = None
    smtp_password: SecretStr | None = None
    smtp_from: str = "no-reply@medora.local"

    # -- pagination limits -------------------------------------------------
    default_page_size: int = 25
    max_page_size: int = 100

    # -- private file storage (uploaded clinical documents) --------------
    # Files are stored outside any public directory and are only served by an
    # authenticated endpoint that checks ownership.
    private_storage_dir: str = "var/private"
    max_upload_bytes: int = 5_000_000
    allowed_upload_types: str = "application/pdf,image/jpeg,image/png"

    @field_validator("cors_origins")
    @classmethod
    def _strip_origins(cls, value: str) -> str:
        return ",".join(part.strip() for part in value.split(",") if part.strip())

    @model_validator(mode="after")
    def _enforce_production_hardening(self) -> "Settings":
        if self.environment == "production":
            secret = self.jwt_secret.get_secret_value()
            if secret == DEV_JWT_SECRET or len(secret) < 32:
                raise ValueError(
                    "MEDORA_JWT_SECRET must be set to a random value of at least 32 characters in production."
                )
            if self.demo_seed:
                raise ValueError("MEDORA_DEMO_SEED must be false in production; demo records are illustrative.")
            if self.expose_verification_token:
                raise ValueError(
                    "MEDORA_EXPOSE_VERIFICATION_TOKEN must be false in production; deliver tokens by email instead."
                )
            if self.allow_unverified_evidence:
                raise ValueError(
                    "MEDORA_ALLOW_UNVERIFIED_EVIDENCE must be false in production; clinical evidence must be reviewed."
                )
        return self

    # -- derived helpers ---------------------------------------------------
    @property
    def is_production(self) -> bool:
        return self.environment == "production"

    @property
    def is_test(self) -> bool:
        return self.environment == "test"

    @property
    def cors_origin_list(self) -> list[str]:
        return [origin for origin in self.cors_origins.split(",") if origin]

    @property
    def repository(self) -> Literal["memory", "postgres"]:
        """Resolve which repository implementation to use."""
        if self.repository_backend == "auto":
            return "postgres" if self.database_url else "memory"
        return self.repository_backend

    @property
    def openapi_url(self) -> str:
        return f"{self.api_prefix}/openapi.json"

    @property
    def allowed_upload_type_list(self) -> list[str]:
        return [item.strip().lower() for item in self.allowed_upload_types.split(",") if item.strip()]


@lru_cache
def get_settings() -> Settings:
    """Return the process-wide settings object (cached)."""
    return Settings()


settings = get_settings()
