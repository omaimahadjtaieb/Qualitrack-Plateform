import asyncio
import os
import uuid
from pathlib import Path

import aiofiles
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_session
from app.deps import get_current_user
from app.models import DataFile, User
from app.schemas import FileOut, FileUpdate
from app.services.loader import ALLOWED_EXTENSIONS, read_dataframe, suggest_params

router = APIRouter(prefix="/files", tags=["files"])


async def get_owned_file(file_id: int, user: User, session: AsyncSession) -> DataFile:
    f = await session.get(DataFile, file_id)
    if f is None or f.owner_id != user.id:
        raise HTTPException(404, "Fichier introuvable")
    return f


@router.get("", response_model=list[FileOut])
async def list_files(include_archived: bool = True, user: User = Depends(get_current_user),
                     session: AsyncSession = Depends(get_session)):
    q = select(DataFile).where(DataFile.owner_id == user.id).order_by(DataFile.created_at.desc())
    if not include_archived:
        q = q.where(DataFile.status == "active")
    return (await session.scalars(q)).all()


@router.post("", response_model=FileOut, status_code=201)
async def upload_file(upload: UploadFile = File(...), user: User = Depends(get_current_user),
                      session: AsyncSession = Depends(get_session)):
    ext = Path(upload.filename or "").suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise HTTPException(400, "Format non supporté. Importez un fichier .csv, .xlsx ou .xls")

    dest = settings.uploads_path / f"{uuid.uuid4().hex}{ext}"
    size, limit = 0, settings.max_upload_mb * 1024 * 1024
    # Écriture asynchrone par blocs : n'occupe pas la boucle d'événements
    async with aiofiles.open(dest, "wb") as out:
        while chunk := await upload.read(1024 * 1024):
            size += len(chunk)
            if size > limit:
                await out.close()
                os.remove(dest)
                raise HTTPException(413, f"Fichier trop volumineux (max {settings.max_upload_mb} Mo)")
            await out.write(chunk)

    try:  # lecture des métadonnées (pandas est bloquant -> thread)
        df = await asyncio.to_thread(read_dataframe, dest)
    except Exception as exc:
        os.remove(dest)
        raise HTTPException(400, f"Fichier illisible : {exc}")

    f = DataFile(owner_id=user.id, filename=upload.filename or dest.name, stored_path=str(dest),
                 size_bytes=size, n_rows=len(df), n_columns=len(df.columns), columns=list(df.columns))
    session.add(f)
    await session.commit()
    return f


@router.get("/{file_id}", response_model=FileOut)
async def get_file(file_id: int, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    return await get_owned_file(file_id, user, session)


@router.get("/{file_id}/preview")
async def preview(file_id: int, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    f = await get_owned_file(file_id, user, session)
    df = await asyncio.to_thread(read_dataframe, f.stored_path, 15)
    return {"columns": list(df.columns), "rows": df.values.tolist()}


@router.get("/{file_id}/suggest")
async def suggest(file_id: int, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    """Règles de contrôle proposées automatiquement pour ce fichier."""
    f = await get_owned_file(file_id, user, session)
    df = await asyncio.to_thread(read_dataframe, f.stored_path, 5000)
    return await asyncio.to_thread(suggest_params, df)


@router.patch("/{file_id}", response_model=FileOut)
async def update_file(file_id: int, data: FileUpdate, user: User = Depends(get_current_user),
                      session: AsyncSession = Depends(get_session)):
    f = await get_owned_file(file_id, user, session)
    f.status = data.status
    await session.commit()
    return f


@router.delete("/{file_id}", status_code=204)
async def delete_file(file_id: int, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    f = await get_owned_file(file_id, user, session)
    path = f.stored_path
    await session.delete(f)
    await session.commit()
    await asyncio.to_thread(lambda: Path(path).unlink(missing_ok=True))
