"""Application configuration via environment variables."""

from pydantic_settings import BaseSettings
from functools import lru_cache


class Settings(BaseSettings):
    # App
    APP_NAME: str = "OpenSpends NG"
    APP_ENV: str = "development"
    DEBUG: bool = True
    SECRET_KEY: str = "change-me-in-production"

    # Database
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/openspends"

    # Supabase
    SUPABASE_URL: str = ""
    SUPABASE_KEY: str = ""
    SUPABASE_SERVICE_KEY: str = ""

    # Redis
    REDIS_URL: str = "redis://localhost:6379/0"

    # OpenRouter
    OPENROUTER_API_KEY: str = ""

    # Extraction — separate key to allow using a key with credits for LLM calls
    # Falls back to OPENROUTER_API_KEY if not set
    EXTRACTION_API_KEY: str = ""

    # Extraction model
    EXTRACTION_MODEL: str = "openai/gpt-4o-mini"

    # Shared secret required on every non-GET request
    INGEST_TOKEN: str = ""

    @property
    def effective_extraction_key(self) -> str:
        """Return the extraction API key, falling back to OpenRouter key."""
        return self.EXTRACTION_API_KEY or self.OPENROUTER_API_KEY

    @property
    def database_url(self) -> str:
        """Return DATABASE_URL from env (already includes credentials)."""
        return self.DATABASE_URL

    class Config:
        env_file = ".env"
        env_file_encoding = "utf-8"


@lru_cache()
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
