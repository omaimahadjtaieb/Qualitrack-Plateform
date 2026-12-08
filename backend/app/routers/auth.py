
import asyncio
from pathlib import Path
from uuid import uuid4

from fastapi import (
    APIRouter,
    Depends,
    File,
    HTTPException,
    UploadFile,
    status,
)
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_session
from app.deps import get_current_user
from app.models import Analysis, DataFile, Report, User
from app.schemas import (
    LoginIn,
    PasswordUpdate,
    ProfileStats,
    ProfileUpdate,
    RegisterIn,
    TokenOut,
    UserOut,
)
from app.security import create_access_token, hash_password, verify_password


router = APIRouter(prefix="/auth", tags=["auth"])


# -------------------------
# INSCRIPTION
# -------------------------

@router.post("/register", response_model=TokenOut, status_code=201)
async def register(
    data: RegisterIn,
    session: AsyncSession = Depends(get_session),
):
    # Vérifier si un compte utilise déjà cette adresse e-mail
    exists = await session.scalar(
        select(User).where(User.email == data.email.lower())
    )

    if exists:
        raise HTTPException(
            status.HTTP_409_CONFLICT,
            "Un compte existe déjà avec cet e-mail",
        )

    # bcrypt est coûteux en CPU : on le déporte dans un thread
    hashed = await asyncio.to_thread(hash_password, data.password)

    user = User(
        email=data.email.lower(),
        full_name=data.full_name,
        hashed_password=hashed,
    )

    session.add(user)
    await session.commit()
    await session.refresh(user)

    return TokenOut(
        access_token=create_access_token(user.id),
        user=user,
    )


# -------------------------
# CONNEXION
# -------------------------

@router.post("/login", response_model=TokenOut)
async def login(
    data: LoginIn,
    session: AsyncSession = Depends(get_session),
):
    user = await session.scalar(
        select(User).where(User.email == data.email.lower())
    )

    # Vérification du mot de passe dans un thread séparé
    ok = (
        user is not None
        and await asyncio.to_thread(
            verify_password,
            data.password,
            user.hashed_password,
        )
    )

    if not ok or not user.is_active:
        raise HTTPException(
            status.HTTP_401_UNAUTHORIZED,
            "E-mail ou mot de passe incorrect",
        )

    return TokenOut(
        access_token=create_access_token(user.id),
        user=user,
    )


# -------------------------
# CONSULTER SON PROFIL
# -------------------------

@router.get("/me", response_model=UserOut)
async def me(
    user: User = Depends(get_current_user),
):
    return user


# -------------------------
# MODIFIER SON PROFIL
# -------------------------

@router.patch("/me", response_model=UserOut)
async def update_profile(
    data: ProfileUpdate,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    # Récupérer uniquement les champs réellement envoyés
    changes = data.model_dump(exclude_unset=True)

    # Modifier le nom si une nouvelle valeur est fournie
    if changes.get("full_name") is not None:
        user.full_name = changes["full_name"].strip()

    # Modifier l'e-mail si une nouvelle valeur est fournie
    if changes.get("email") is not None:
        new_email = str(changes["email"]).lower()

        # Vérifier que l'adresse n'est pas déjà utilisée
        existing_user = await session.scalar(
            select(User).where(
                User.email == new_email,
                User.id != user.id,
            )
        )

        if existing_user:
            raise HTTPException(
                status.HTTP_409_CONFLICT,
                "Cette adresse e-mail est déjà utilisée",
            )

        user.email = new_email

    await session.commit()
    await session.refresh(user)

    return user


# -------------------------
# MODIFIER SA PHOTO DE PROFIL
# -------------------------

@router.post("/me/avatar", response_model=UserOut)
async def update_avatar(
    upload: UploadFile = File(...),
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    # Lire au maximum 5 Mo + 1 octet pour détecter un dépassement
    max_size = 5 * 1024 * 1024
    content = await upload.read(max_size + 1)

    if not content:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Le fichier envoyé est vide",
        )

    if len(content) > max_size:
        raise HTTPException(
            status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            "La photo ne doit pas dépasser 5 Mo",
        )

    # Vérifier le véritable format à partir de la signature du fichier
    if content.startswith(b"\xff\xd8\xff"):
        extension = ".jpg"

    elif content.startswith(b"\x89PNG\r\n\x1a\n"):
        extension = ".png"

    elif (
        len(content) >= 12
        and content[:4] == b"RIFF"
        and content[8:12] == b"WEBP"
    ):
        extension = ".webp"

    else:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Format non accepté. Utilisez JPG, PNG ou WebP.",
        )

    # Créer un nom aléatoire pour éviter les collisions de fichiers
    filename = f"{uuid4().hex}{extension}"
    destination = settings.avatars_path / filename

    # Enregistrer le fichier sans bloquer le thread de l'API
    await asyncio.to_thread(destination.write_bytes, content)

    # Conserver l'ancienne photo pour pouvoir la supprimer après validation
    old_avatar_url = user.avatar_url

    # Enregistrer le chemin public de la nouvelle photo
    user.avatar_url = f"/media/avatars/{filename}"

    try:
        await session.commit()
        await session.refresh(user)

    except Exception:
        # Supprimer la nouvelle photo si la mise à jour échoue
        await asyncio.to_thread(destination.unlink, missing_ok=True)
        await session.rollback()
        raise

    # Supprimer l'ancienne photo après la réussite de la mise à jour
    if old_avatar_url and old_avatar_url.startswith("/media/avatars/"):
        old_filename = Path(old_avatar_url).name
        old_path = settings.avatars_path / old_filename

        if old_path.is_file():
            await asyncio.to_thread(old_path.unlink, missing_ok=True)

    return user


# -------------------------
# CHANGER SON MOT DE PASSE
# -------------------------

@router.patch("/me/password")
async def update_password(
    data: PasswordUpdate,
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    # Vérifier l'ancien mot de passe
    password_valid = await asyncio.to_thread(
        verify_password,
        data.current_password,
        user.hashed_password,
    )

    if not password_valid:
        raise HTTPException(
            status.HTTP_400_BAD_REQUEST,
            "Le mot de passe actuel est incorrect",
        )

    # Générer le nouveau hash dans un thread séparé
    new_hashed_password = await asyncio.to_thread(
        hash_password,
        data.new_password,
    )

    user.hashed_password = new_hashed_password

    await session.commit()

    return {"message": "Mot de passe modifié avec succès"}


# -------------------------
# STATISTIQUES PERSONNELLES
# -------------------------

@router.get("/me/stats", response_model=ProfileStats)
async def profile_stats(
    user: User = Depends(get_current_user),
    session: AsyncSession = Depends(get_session),
):
    # Compter les fichiers appartenant à l'utilisateur connecté
    total_files = await session.scalar(
        select(func.count(DataFile.id)).where(
            DataFile.owner_id == user.id
        )
    )

    # Compter les analyses appartenant à l'utilisateur connecté
    total_analyses = await session.scalar(
        select(func.count(Analysis.id)).where(
            Analysis.owner_id == user.id
        )
    )

    # Compter les rapports appartenant à l'utilisateur connecté
    total_reports = await session.scalar(
        select(func.count(Report.id)).where(
            Report.owner_id == user.id
        )
    )

    # Calculer la moyenne des scores de qualité disponibles
    average_quality = await session.scalar(
        select(func.avg(Analysis.quality_score)).where(
            Analysis.owner_id == user.id,
            Analysis.quality_score.is_not(None),
        )
    )

    return ProfileStats(
        total_files=total_files or 0,
        total_analyses=total_analyses or 0,
        total_reports=total_reports or 0,
        average_quality=(
            float(average_quality)
            if average_quality is not None
            else None
        ),
    )
