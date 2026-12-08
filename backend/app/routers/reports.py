import asyncio
from pathlib import Path

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.deps import get_current_user
from app.models import Analysis, DataFile, Report, User
from app.schemas import ReportCreate, ReportOut
from app.services.dispatch import dispatch

router = APIRouter(prefix="/reports", tags=["reports"])
MEDIA = {"pdf": "application/pdf",
         "xlsx": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"}


def to_out(r: Report, filename: str) -> ReportOut:
    return ReportOut(id=r.id, analysis_id=r.analysis_id, filename=filename, kind=r.kind, status=r.status,
                     error=r.error, created_at=r.created_at, finished_at=r.finished_at)


@router.post("", response_model=ReportOut, status_code=202)
async def create_report(data: ReportCreate, user: User = Depends(get_current_user),
                        session: AsyncSession = Depends(get_session)):
    a = await session.get(Analysis, data.analysis_id)
    if a is None or a.owner_id != user.id:
        raise HTTPException(404, "Analyse introuvable")
    if a.status != "SUCCESS":
        raise HTTPException(409, "L'analyse doit être terminée avec succès")
    f = await session.get(DataFile, a.file_id)
    r = Report(analysis_id=a.id, owner_id=user.id, kind=data.kind)
    session.add(r)
    await session.commit()
    r.celery_task_id = await dispatch("qualitrack.generate_report", r.id)
    await session.commit()
    return to_out(r, f.filename)


@router.get("", response_model=list[ReportOut])
async def list_reports(user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    q = (select(Report, DataFile.filename).join(Analysis, Analysis.id == Report.analysis_id)
         .join(DataFile, DataFile.id == Analysis.file_id)
         .where(Report.owner_id == user.id).order_by(Report.created_at.desc()).limit(200))
    return [to_out(r, name) for r, name in (await session.execute(q)).all()]


@router.get("/{report_id}/download")
async def download(report_id: int, user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    r = await session.get(Report, report_id)
    if r is None or r.owner_id != user.id:
        raise HTTPException(404, "Rapport introuvable")
    if r.status != "SUCCESS" or not r.path or not Path(r.path).exists():
        raise HTTPException(409, "Rapport non disponible")
    return FileResponse(r.path, media_type=MEDIA[r.kind], filename=f"qualitrack_analyse_{r.analysis_id}.{r.kind}")


@router.delete("/{report_id}", status_code=204)
async def delete_report(report_id: int, user: User = Depends(get_current_user),
                        session: AsyncSession = Depends(get_session)):
    r = await session.get(Report, report_id)
    if r is None or r.owner_id != user.id:
        raise HTTPException(404, "Rapport introuvable")
    path = r.path
    await session.delete(r)
    await session.commit()
    if path:
        await asyncio.to_thread(lambda: Path(path).unlink(missing_ok=True))
