"""Tâches distribuées (Celery + Redis).

L'état est écrit en base : l'utilisateur peut fermer la page, revenir plus tard
et retrouver le statut, la progression et le résultat.
"""
import logging
from datetime import datetime, timezone
from pathlib import Path

from sqlalchemy import delete, insert

from app.config import settings
from app.database import SyncSessionLocal
from app.models import Analysis, Anomaly, DataFile, Report
from app.services.analysis import analyze_dataframe
from app.services.loader import read_dataframe
from app.services.reports import build_excel, build_pdf
from app.worker.celery_app import celery_app

log = logging.getLogger(__name__)


class Cancelled(Exception):
    pass


def _now():
    return datetime.now(timezone.utc)


@celery_app.task(name="qualitrack.run_analysis", bind=True)
def run_analysis(self, analysis_id: int) -> dict:
    with SyncSessionLocal() as session:
        analysis = session.get(Analysis, analysis_id)
        if analysis is None or analysis.status == "CANCELLED":
            return {"status": "skipped"}

        def progress(pct: int, step: str):
            session.refresh(analysis)
            if analysis.status == "CANCELLED":
                raise Cancelled()
            analysis.progress, analysis.step = pct, step
            session.commit()

        try:
            analysis.status, analysis.started_at, analysis.celery_task_id = "RUNNING", _now(), self.request.id
            session.commit()
            progress(5, "Lecture du fichier")

            file = session.get(DataFile, analysis.file_id)
            df = read_dataframe(file.stored_path)
            file.n_rows, file.n_columns, file.columns = len(df), len(df.columns), list(df.columns)
            session.commit()

            result, anomalies = analyze_dataframe(df, analysis.params, progress)

            progress(92, "Enregistrement des anomalies")
            session.execute(delete(Anomaly).where(Anomaly.analysis_id == analysis_id))
            for i in range(0, len(anomalies), 5000):
                batch = [{**a, "analysis_id": analysis_id} for a in anomalies[i:i + 5000]]
                session.execute(insert(Anomaly), batch)
            analysis.result, analysis.quality_score = result, result["conformity_pct"]
            analysis.status, analysis.progress, analysis.step = "SUCCESS", 100, "Terminé"
            analysis.finished_at = _now()
            session.commit()
            return {"status": "SUCCESS", "score": result["conformity_pct"]}
        except Cancelled:
            session.rollback()
            analysis.finished_at, analysis.step = _now(), "Annulé"
            session.commit()
            return {"status": "CANCELLED"}
        except Exception as exc:  # gestion des erreurs : on garde la trace pour l'utilisateur
            log.exception("Analyse %s en échec", analysis_id)
            session.rollback()
            analysis.status, analysis.error = "FAILURE", f"{type(exc).__name__}: {exc}"
            analysis.step, analysis.finished_at = "Échec", _now()
            session.commit()
            raise


@celery_app.task(name="qualitrack.generate_report", bind=True)
def generate_report(self, report_id: int) -> dict:
    with SyncSessionLocal() as session:
        report = session.get(Report, report_id)
        if report is None:
            return {"status": "skipped"}
        try:
            report.status, report.celery_task_id = "RUNNING", self.request.id
            session.commit()
            analysis = session.get(Analysis, report.analysis_id)
            out = Path(settings.reports_path) / f"rapport_{report.analysis_id}_{report.id}.{report.kind}"
            (build_pdf if report.kind == "pdf" else build_excel)(session, analysis, out)
            report.path, report.status, report.finished_at = str(out), "SUCCESS", _now()
            session.commit()
            return {"status": "SUCCESS", "path": str(out)}
        except Exception as exc:
            log.exception("Rapport %s en échec", report_id)
            session.rollback()
            report.status, report.error, report.finished_at = "FAILURE", f"{type(exc).__name__}: {exc}", _now()
            session.commit()
            raise
