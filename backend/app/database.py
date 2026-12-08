"""Accès base de données.

- moteur ASYNCHRONE (asyncpg) pour l'API FastAPI  -> démontre async/await
- moteur SYNCHRONE (psycopg2) pour les workers Celery (code bloquant par nature)
"""
from sqlalchemy import create_engine
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.config import settings

async_engine = create_async_engine(settings.database_url, pool_size=20, max_overflow=20, pool_pre_ping=True)
AsyncSessionLocal = async_sessionmaker(async_engine, expire_on_commit=False)

sync_engine = create_engine(settings.sync_database_url, pool_size=5, max_overflow=5, pool_pre_ping=True)
SyncSessionLocal = sessionmaker(sync_engine, expire_on_commit=False)


class Base(DeclarativeBase):
    pass


async def get_session():
    async with AsyncSessionLocal() as session:
        yield session
