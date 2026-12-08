from collections import Counter

from fastapi import APIRouter, Depends
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import get_session
from app.deps import get_current_user
from app.models import Analysis, DataFile, Report, User

router = APIRouter(prefix="/dashboard", tags=["dashboard"])


@router.get("")
async def summary(user: User = Depends(get_current_user), session: AsyncSession = Depends(get_session)):
    files = await session.scalar(select(func.count()).select_from(DataFile)
                                 .where(DataFile.owner_id == user.id, DataFile.status == "active"))
    reports = await session.scalar(select(func.count()).select_from(Report)
                                   .where(Report.owner_id == user.id, Report.status == "SUCCESS"))
    by_status = dict((await session.execute(
        select(Analysis.status, func.count()).where(Analysis.owner_id == user.id).group_by(Analysis.status))).all())
    avg = await session.scalar(select(func.avg(Analysis.quality_score))
                               .where(Analysis.owner_id == user.id, Analysis.status == "SUCCESS"))

    done = (await session.execute(
        select(Analysis.id, Analysis.quality_score, Analysis.created_at, Analysis.result, DataFile.filename)
        .join(DataFile, DataFile.id == Analysis.file_id)
        .where(Analysis.owner_id == user.id, Analysis.status == "SUCCESS")
        .order_by(Analysis.created_at.desc()).limit(30))).all()

    types: Counter = Counter()
    for _, _, _, result, _ in done:
        types.update((result or {}).get("anomalies_by_type", {}))

    return {
        "files": files or 0,
        "reports": reports or 0,
        "analyses_total": sum(by_status.values()),
        "analyses_by_status": by_status,
        "average_quality": round(avg, 1) if avg is not None else None,
        "score_history": [{"id": i, "filename": fn, "score": s, "date": d.isoformat()}
                          for i, s, d, _, fn in reversed(done)],
        "anomalies_by_type": dict(types),
    }
