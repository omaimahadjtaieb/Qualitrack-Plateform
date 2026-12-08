from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.config import settings
from app.database import get_session
from app.deps import require_admin
from app.models import Analysis, DataFile, Report, User
from app.schemas import UserAdminUpdate, UserOut

router = APIRouter(prefix="/admin", tags=["admin"])


@router.get("/users")
async def users(_: User = Depends(require_admin), session: AsyncSession = Depends(get_session)):
    files = dict((await session.execute(select(DataFile.owner_id, func.count()).group_by(DataFile.owner_id))).all())
    ana = dict((await session.execute(select(Analysis.owner_id, func.count()).group_by(Analysis.owner_id))).all())
    rows = (await session.scalars(select(User).order_by(User.created_at))).all()
    return [{**UserOut.model_validate(u).model_dump(mode="json"),
             "files": files.get(u.id, 0), "analyses": ana.get(u.id, 0)} for u in rows]


@router.patch("/users/{user_id}", response_model=UserOut)
async def update_user(user_id: int, data: UserAdminUpdate, admin: User = Depends(require_admin),
                      session: AsyncSession = Depends(get_session)):
    u = await session.get(User, user_id)
    if u is None:
        raise HTTPException(404, "Utilisateur introuvable")
    if u.id == admin.id:
        raise HTTPException(400, "Vous ne pouvez pas modifier votre propre compte")
    if data.role is not None:
        u.role = data.role
    if data.is_active is not None:
        u.is_active = data.is_active
    await session.commit()
    return u


@router.delete("/users/{user_id}", status_code=204)
async def delete_user(user_id: int, admin: User = Depends(require_admin), session: AsyncSession = Depends(get_session)):
    u = await session.get(User, user_id)
    if u is None:
        raise HTTPException(404, "Utilisateur introuvable")
    if u.id == admin.id:
        raise HTTPException(400, "Vous ne pouvez pas supprimer votre propre compte")
    await session.delete(u)
    await session.commit()


@router.get("/stats")
async def stats(_: User = Depends(require_admin), session: AsyncSession = Depends(get_session)):
    async def count(model, *cond):
        return await session.scalar(select(func.count()).select_from(model).where(*cond)) or 0

    return {
        "users": await count(User), "files": await count(DataFile), "analyses": await count(Analysis),
        "reports": await count(Report),
        "running": await count(Analysis, Analysis.status == "RUNNING"),
        "pending": await count(Analysis, Analysis.status == "PENDING"),
        "failed": await count(Analysis, Analysis.status == "FAILURE"),
        "settings": {"max_upload_mb": settings.max_upload_mb, "token_minutes": settings.access_token_minutes},
    }
