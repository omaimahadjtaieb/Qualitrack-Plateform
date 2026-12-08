"""Génération des rapports PDF (reportlab) et Excel (openpyxl). Code synchrone, exécuté par Celery."""
from datetime import datetime
from pathlib import Path
from xml.sax.saxutils import escape

import pandas as pd
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
from reportlab.lib.units import cm
from reportlab.platypus import Paragraph, SimpleDocTemplate, Spacer, Table, TableStyle
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.models import Analysis, Anomaly, DataFile

INK = colors.HexColor("#10242B")
TYPE_LABELS = {
    "champ_manquant": "Champ manquant", "doublon": "Doublon", "format_invalide": "Format invalide",
    "valeur_negative": "Valeur négative", "valeur_nulle": "Valeur nulle", "hors_plage": "Hors plage",
    "valeur_incoherente": "Valeur incohérente",
}


def _table(data, col_widths=None):
    t = Table(data, colWidths=col_widths, repeatRows=1)
    t.setStyle(TableStyle([
        ("BACKGROUND", (0, 0), (-1, 0), INK), ("TEXTCOLOR", (0, 0), (-1, 0), colors.white),
        ("FONTSIZE", (0, 0), (-1, -1), 8.5), ("FONTNAME", (0, 0), (-1, 0), "Helvetica-Bold"),
        ("ROWBACKGROUNDS", (0, 1), (-1, -1), [colors.white, colors.HexColor("#F1F5F6")]),
        ("GRID", (0, 0), (-1, -1), 0.25, colors.HexColor("#C9D3D6")),
        ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
    ]))
    return t


def build_pdf(session: Session, analysis: Analysis, out_path: Path) -> None:
    file = session.get(DataFile, analysis.file_id)
    r = analysis.result or {}
    styles = getSampleStyleSheet()
    h1 = ParagraphStyle("h1", parent=styles["Title"], textColor=INK, alignment=0, fontSize=20)
    h2 = ParagraphStyle("h2", parent=styles["Heading2"], textColor=INK, spaceBefore=14)
    body = styles["BodyText"]

    doc = SimpleDocTemplate(str(out_path), pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm,
                            topMargin=2 * cm, bottomMargin=2 * cm, title="Rapport QualiTrack")
    s = [Paragraph("Rapport de qualité des données", h1),
         Paragraph(f"Fichier : <b>{escape(file.filename)}</b> — analyse n°{analysis.id} — "
                   f"généré le {datetime.now():%d/%m/%Y à %H:%M}", body), Spacer(1, 10)]

    s.append(Paragraph("Résumé", h2))
    s.append(_table([
        ["Indicateur", "Valeur"],
        ["Score de qualité", f"{r.get('conformity_pct', 0)} %"],
        ["Lignes analysées", r.get("total_rows", 0)],
        ["Lignes conformes", r.get("conforming_rows", 0)],
        ["Lignes avec anomalie", r.get("anomalous_rows", 0)],
        ["Anomalies détectées", r.get("anomalies_count", 0)],
    ], [8 * cm, 6 * cm]))

    s.append(Paragraph("Répartition des anomalies", h2))
    by_type = r.get("anomalies_by_type", {})
    rows = [["Type", "Nombre"]] + [[TYPE_LABELS.get(k, k), v] for k, v in sorted(by_type.items(), key=lambda x: -x[1])]
    s.append(_table(rows if len(rows) > 1 else [["Type", "Nombre"], ["Aucune anomalie", 0]], [8 * cm, 6 * cm]))

    stats = r.get("statistics", {})
    if stats:
        s.append(Paragraph("Statistiques des colonnes numériques", h2))
        rows = [["Colonne", "N", "Moyenne", "Écart-type", "Min", "Max", "IC 95 % (moyenne)"]]
        for col, v in stats.items():
            ic = f"{v['ci_low']} – {v['ci_high']}" if v.get("ci_low") is not None else "—"
            rows.append([col, v["count"], v["mean"], v["std"], v["min"], v["max"], ic])
        s.append(_table(rows))

    t = r.get("timings", {})
    if t:
        s.append(Paragraph("Exécution", h2))
        s.append(Paragraph(
            f"Contrôles : {t.get('checks_seconds')} s ({t.get('checks_mode')}). "
            f"Statistiques : {t.get('stats_seconds')} s sur {t.get('stats_workers')} processus.", body))

    top = session.scalars(select(Anomaly).where(Anomaly.analysis_id == analysis.id)
                          .order_by(Anomaly.row_number).limit(40)).all()
    if top:
        s.append(Paragraph("Premières anomalies (40 max.) — la liste complète est dans l'export Excel", h2))
        rows = [["Ligne", "Colonne", "Type", "Valeur"]] + [
            [a.row_number, a.column[:28], TYPE_LABELS.get(a.type, a.type), a.value[:30]] for a in top]
        s.append(_table(rows, [2 * cm, 5 * cm, 5 * cm, 5 * cm]))
    doc.build(s)


def build_excel(session: Session, analysis: Analysis, out_path: Path) -> None:
    file = session.get(DataFile, analysis.file_id)
    r = analysis.result or {}
    summary = pd.DataFrame([
        ("Fichier", file.filename), ("Analyse n°", analysis.id), ("Score de qualité (%)", r.get("conformity_pct")),
        ("Lignes analysées", r.get("total_rows")), ("Lignes conformes", r.get("conforming_rows")),
        ("Lignes avec anomalie", r.get("anomalous_rows")), ("Anomalies détectées", r.get("anomalies_count")),
    ], columns=["Indicateur", "Valeur"])
    by_type = pd.DataFrame([(TYPE_LABELS.get(k, k), v) for k, v in r.get("anomalies_by_type", {}).items()],
                           columns=["Type d'anomalie", "Nombre"])
    stats = pd.DataFrame([{"Colonne": c, **v} for c, v in r.get("statistics", {}).items()])
    rows = session.execute(select(Anomaly.row_number, Anomaly.column, Anomaly.type, Anomaly.message, Anomaly.value)
                           .where(Anomaly.analysis_id == analysis.id).order_by(Anomaly.row_number)).all()
    anomalies = pd.DataFrame(rows, columns=["Ligne", "Colonne", "Type", "Message", "Valeur"])

    with pd.ExcelWriter(out_path, engine="openpyxl") as xw:
        summary.to_excel(xw, sheet_name="Résumé", index=False)
        by_type.to_excel(xw, sheet_name="Résumé", index=False, startrow=len(summary) + 2)
        if not stats.empty:
            stats.to_excel(xw, sheet_name="Statistiques", index=False)
        anomalies.to_excel(xw, sheet_name="Anomalies", index=False)
        for ws in xw.book.worksheets:
            for col in ws.columns:
                width = max(len(str(c.value)) if c.value is not None else 0 for c in col[:200])
                ws.column_dimensions[col[0].column_letter].width = min(max(width + 2, 10), 60)
            ws.freeze_panes = "A2"
