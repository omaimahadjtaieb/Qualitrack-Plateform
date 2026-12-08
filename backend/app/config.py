
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", extra="ignore")

    database_url: str = "postgresql+asyncpg://qualitrack:qualitrack@localhost:5432/qualitrack"
    sync_database_url: str = "postgresql+psycopg2://qualitrack:qualitrack@localhost:5432/qualitrack"
    redis_url: str = "redis://localhost:6379/0"
    secret_key: str = "dev-secret-key-change-me"
    access_token_minutes: int = 60 * 12
    storage_dir: str = "/data"
    admin_email: str = "admin@gmail.com"
    admin_password: str = "admin1234"
    cors_origins: str = "http://localhost:3000,http://localhost:5173"
    max_upload_mb: int = 50

    @property
    def uploads_path(self) -> Path:
        """Dossier contenant les fichiers importés."""
        p = Path(self.storage_dir) / "uploads"
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def reports_path(self) -> Path:
        """Dossier contenant les rapports générés."""
        p = Path(self.storage_dir) / "reports"
        p.mkdir(parents=True, exist_ok=True)
        return p

    @property
    def avatars_path(self) -> Path:
        """Dossier contenant les photos de profil."""
        p = Path(self.storage_dir) / "avatars"
        p.mkdir(parents=True, exist_ok=True)
        return p


settings = Settings()
