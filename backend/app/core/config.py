from functools import lru_cache

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    database_url: str = "postgresql+psycopg://postgres:postgres@127.0.0.1:5432/project_manager?connect_timeout=3"
    backend_cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173"
    minio_endpoint: str = "127.0.0.1:9000"
    minio_access_key: str = "minioadmin"
    minio_secret_key: str = "minioadmin"
    minio_bucket: str = "project-assets"
    minio_use_ssl: bool = False
    typesense_host: str = "127.0.0.1"
    typesense_port: int = 8108
    typesense_api_key: str = "typesense-dev-key"
    gmail_imap_host: str = "imap.gmail.com"
    gmail_imap_port: int = 993
    gmail_smtp_host: str = "smtp.gmail.com"
    gmail_smtp_port: int = 587
    gmail_username: str | None = None
    gmail_app_password: str | None = None
    notification_email: str | None = None
    notification_password: str | None = None

    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    @property
    def cors_origins(self) -> list[str]:
        return [origin.strip() for origin in self.backend_cors_origins.split(",") if origin.strip()]

    @property
    def typesense_base_url(self) -> str:
        return f"http://{self.typesense_host}:{self.typesense_port}"

    @property
    def mail_username(self) -> str | None:
        return self.gmail_username or self.notification_email

    @property
    def mail_password(self) -> str | None:
        return self.gmail_app_password or self.notification_password


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
