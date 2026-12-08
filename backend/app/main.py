
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select, text

from app.config import settings
from app.database import AsyncSessionLocal, Base, async_engine
from app.models import User
from app.routers import admin, analyses, auth, benchmark, dashboard, files, reports
from app.security import hash_password


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Création des tables qui n'existent pas encore
    async with async_engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

        # Ajout de avatar_url si la table users existe déjà.
        # Cette commande conserve les utilisateurs et leurs données.
        await conn.execute(
            text(
                "ALTER TABLE users "
                "ADD COLUMN IF NOT EXISTS avatar_url VARCHAR(500)"
            )
        )

    # Création du compte administrateur initial si nécessaire
    async with AsyncSessionLocal() as session:
        admin_user = await session.scalar(
            select(User).where(User.email == settings.admin_email.lower())
        )

        if not admin_user:
            session.add(
                User(
                    email=settings.admin_email.lower(),
                    full_name="Administrateur",
                    role="admin",
                    hashed_password=hash_password(settings.admin_password),
                )
            )
            await session.commit()

    yield

    # Fermeture propre de la connexion à la base de données
    await async_engine.dispose()


# Création de l'application FastAPI
app = FastAPI(
    title="QualiTrack API",
    version="1.0.0",
    lifespan=lifespan,
)

# Configuration CORS pour autoriser le frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        origin.strip()
        for origin in settings.cors_origins.split(",")
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Accès aux photos de profil depuis le frontend
app.mount(
    "/media/avatars",
    StaticFiles(directory=str(settings.avatars_path)),
    name="avatars",
)

# Enregistrement des routes de l'application
for router in (auth, files, analyses, reports, dashboard, benchmark, admin):
    app.include_router(router.router, prefix="/api")


# Route de vérification du fonctionnement de l'API
@app.get("/api/health")
async def health():
    return {"status": "ok"}
