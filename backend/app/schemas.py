
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class ORM(BaseModel):
    model_config = ConfigDict(from_attributes=True)


# -------------------------
# AUTHENTIFICATION
# -------------------------

class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)
    full_name: str = ""


class LoginIn(BaseModel):
    email: EmailStr
    password: str


# -------------------------
# UTILISATEUR
# -------------------------

class UserOut(ORM):
    id: int
    email: str
    full_name: str
    role: str
    is_active: bool
    created_at: datetime
    avatar_url: str | None = None  # URL de la photo de profil


class TokenOut(BaseModel):
    access_token: str
    user: UserOut


# -------------------------
# PROFIL UTILISATEUR
# -------------------------

class ProfileUpdate(BaseModel):
    """Informations modifiables du profil."""

    full_name: str | None = Field(default=None, min_length=2, max_length=255)
    email: EmailStr | None = None


class PasswordUpdate(BaseModel):
    """Données nécessaires au changement de mot de passe."""

    current_password: str
    new_password: str = Field(min_length=8, max_length=128)


class ProfileStats(BaseModel):
    """Statistiques personnelles de l'utilisateur."""

    total_files: int
    total_analyses: int
    total_reports: int
    average_quality: float | None


# -------------------------
# FICHIERS
# -------------------------

class FileOut(ORM):
    id: int
    filename: str
    size_bytes: int
    n_rows: int
    n_columns: int
    columns: list[str]
    status: str
    created_at: datetime


class FileUpdate(BaseModel):
    status: str = Field(pattern="^(active|archived)$")


# -------------------------
# RÈGLES DE QUALITÉ
# -------------------------

class NumericRule(BaseModel):
    column: str
    min: float | None = None
    max: float | None = None
    allow_zero: bool = True


class AnalysisParams(BaseModel):
    required_columns: list[str] = []
    unique_columns: list[str] = []
    numeric_columns: list[str] = []
    numeric_rules: list[NumericRule] = []
    allowed_values: dict[str, list[str]] = {}
    workers: int = Field(default=2, ge=1, le=8)
    bootstrap_iterations: int = Field(default=100, ge=0, le=1000)


# -------------------------
# ANALYSES
# -------------------------

class AnalysisCreate(BaseModel):
    file_id: int
    params: AnalysisParams | None = None  # None => règles suggérées automatiquement


class AnalysisOut(BaseModel):
    id: int
    file_id: int
    filename: str
    status: str
    progress: int
    step: str
    params: dict[str, Any]
    result: dict[str, Any] | None
    quality_score: float | None
    error: str | None
    celery_task_id: str | None
    created_at: datetime
    started_at: datetime | None
    finished_at: datetime | None


# -------------------------
# ANOMALIES
# -------------------------

class AnomalyOut(ORM):
    id: int
    row_number: int
    column: str
    type: str
    message: str
    value: str


class AnomalyPage(BaseModel):
    total: int
    items: list[AnomalyOut]


# -------------------------
# RAPPORTS
# -------------------------

class ReportCreate(BaseModel):
    analysis_id: int
    kind: str = Field(pattern="^(pdf|xlsx)$")


class ReportOut(BaseModel):
    id: int
    analysis_id: int
    filename: str
    kind: str
    status: str
    error: str | None
    created_at: datetime
    finished_at: datetime | None


# -------------------------
# BENCHMARKS
# -------------------------

class ThreadingBenchIn(BaseModel):
    file_id: int
    io_ms: int = Field(default=200, ge=0, le=2000)


class ProcessBenchIn(BaseModel):
    file_id: int
    workers: list[int] = [1, 2, 4]
    iterations: int = Field(default=200, ge=10, le=600)


# -------------------------
# ADMINISTRATION
# -------------------------

class UserAdminUpdate(BaseModel):
    role: str | None = Field(default=None, pattern="^(user|admin)$")
    is_active: bool | None = None
