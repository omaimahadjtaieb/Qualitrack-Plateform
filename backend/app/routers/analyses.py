from datetime import datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.deps import get_current_user
from app.models import Analysis, Anomaly, DataFile, User
from app.schemas import AnalysisCreate, AnalysisOut, AnomalyPage
from app.services.dispatch import dispatch
from app.services.loader import read_dataframe, suggest_params
from app.routers.files import get_owned_file
import asyncio

router = APIRouter(prefix="/analyses", tags=["analyses"])


def to_out(a: Analysis, filename: str) -> AnalysisOut:
    return AnalysisOut(id=a.id, file_id=a.file_id, filename=filename, status=a.status, progress=a.progress,
                       step=a.step, params=a.params, result=a.result, quality_score=a.quality_score,
                       error=a.error, celery_task_id=a.celery_task_id, created_at=a.created_at,
                       started_at=a.started_at, finished_at=a.finished_at)


async def get_owned(analysis_id: int, user: User, session: AsyncSession) -> tuple[Analysis, str]:
    row = (await session.execute(
        select(Analysis, DataFile.filename).join(DataFile, DataFile.id == Analysis.file_id)
        .where(Analysis.id == analysis_id, Analysis.owner_id == user.id))).first()
    if row is None:
        raise HTTPException(404, "Analyse introuvable")
    return row[0], row[1]


@router.post("", response_model=AnalysisOut, status_code=202)
async def create_analysis(data: AnalysisCreate, user: User = Depends(get_current_user),
                          session: AsyncSession = Depends(get_session)):
    f = await get_owned_file(data.file_id, user, session)
    if data.params is None:
        df = await asyncio.to_thread(read_dataframe, f.stored_path, 5000)
        params = await asyncio.to_thread(suggest_params, df)
    else:
        params = data.params.model_dump()
    a = Analysis(file_id=f.id, owner_id=user.id, params=params)
    session.add(a)
    await session.commit()
    # L'analyse part dans la file Celery : la requête HTTP répond immédiatement (202 Accepted)
    a.celery_task_id = await dispatch("qualitrack.run_analysis", a.id)
    await session.commit()
    return to_out(a, f.filename)


@router.get("", response_model=list[AnalysisOut])
async def list_analyses(status: str | None = None, file_id: int | None = None,
                        user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    q = (select(Analysis, DataFile.filename).join(DataFile, DataFile.id == Analysis.file_id)
         .where(Analysis.owner_id == user.id).order_by(Analysis.created_at.desc()).limit(200))
    if status:
        q = q.where(Analysis.status == status)
    if file_id:
        q = q.where(Analysis.file_id == file_id)
    return [to_out(a, name) for a, name in (await session.execute(q)).all()]


@router.get("/compare", response_model=list[AnalysisOut])
async def compare(ids: str = Query(..., description="ids séparés par des virgules"),
                  user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    try:
        id_list = [int(i) for i in ids.split(",") if i][:6]
    except ValueError:
        raise HTTPException(400, "Paramètre ids invalide")
    q = (select(Analysis, DataFile.filename).join(DataFile, DataFile.id == Analysis.file_id)
         .where(Analysis.owner_id == user.id, Analysis.id.in_(id_list), Analysis.status == "SUCCESS"))
    return [to_out(a, name) for a, name in (await session.execute(q)).all()]


@router.get("/{analysis_id}", response_model=AnalysisOut)
async def get_analysis(analysis_id: int, user: User = Depends(get_current_user),
                       session: AsyncSession = Depends(get_session)):
    a, name = await get_owned(analysis_id, user, session)
    return to_out(a, name)


@router.get("/{analysis_id}/anomalies", response_model=AnomalyPage)
async def anomalies(analysis_id: int, page: int = Query(1, ge=1), size: int = Query(50, ge=1, le=500),
                    type: str | None = None, user: User = Depends(get_current_user),
                    session: AsyncSession = Depends(get_session)):
    await get_owned(analysis_id, user, session)
    cond = [Anomaly.analysis_id == analysis_id] + ([Anomaly.type == type] if type else [])
    total = await session.scalar(select(func.count()).select_from(Anomaly).where(*cond))
    items = (await session.scalars(select(Anomaly).where(*cond).order_by(Anomaly.row_number, Anomaly.id)
                                   .offset((page - 1) * size).limit(size))).all()
    return AnomalyPage(total=total or 0, items=list(items))


@router.post("/{analysis_id}/cancel", response_model=AnalysisOut)
async def cancel(analysis_id: int, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    a, name = await get_owned(analysis_id, user, session)
    if a.status in ("PENDING", "RUNNING"):
        a.status, a.step, a.finished_at = "CANCELLED", "Annulé", datetime.now(timezone.utc)
        await session.commit()
    return to_out(a, name)


@router.post("/{analysis_id}/retry", response_model=AnalysisOut, status_code=202)
async def retry(analysis_id: int, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    a, name = await get_owned(analysis_id, user, session)
    if a.status not in ("FAILURE", "CANCELLED"):
        raise HTTPException(409, "Seules les analyses en échec ou annulées peuvent être relancées")
    a.status, a.progress, a.step, a.error, a.finished_at = "PENDING", 0, "En file d'attente", None, None
    await session.commit()
    a.celery_task_id = await dispatch("qualitrack.run_analysis", a.id)
    await session.commit()
    return to_out(a, name)


@router.delete("/{analysis_id}", status_code=204)
async def delete_analysis(analysis_id: int, user: User = Depends(get_current_user),
                          session: AsyncSession = Depends(get_session)):
    a, _ = await get_owned(analysis_id, user, session)
    await session.delete(a)
    await session.commit()
