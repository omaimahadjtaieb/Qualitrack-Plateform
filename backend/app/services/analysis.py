"""Pipeline d'analyse complet : chargement -> contrôles (threads) -> statistiques (processus) -> score."""
import time
from collections import Counter

import pandas as pd

from app.services.checks import run_checks
from app.services.loader import to_numeric
from app.services.stats import compute_statistics

MAX_STORED_ANOMALIES = 50_000


def analyze_dataframe(df: pd.DataFrame, params: dict, progress_cb=None) -> tuple[dict, list[dict]]:
    """Retourne (résultat JSON, liste d'anomalies à stocker). progress_cb(pct, étape)."""
    report = progress_cb or (lambda pct, step: None)
    total_rows = len(df)

    report(25, "Contrôles de qualité (multithreading)")
    checks = run_checks(df, params, concurrent=True)
    anomalies = checks["anomalies"]

    report(55, "Calculs statistiques (multiprocessing)")
    numeric_cols = [c for c in params.get("numeric_columns", []) if c in df.columns]
    columns = {c: to_numeric(df[c]).dropna().astype(float).tolist() for c in numeric_cols}
    stats = compute_statistics(
        columns,
        workers=params.get("workers", 2),
        iterations=params.get("bootstrap_iterations", 100),
        progress_cb=lambda f: report(55 + int(f * 30), "Calculs statistiques (multiprocessing)"),
    )

    report(88, "Calcul du score de qualité")
    bad_rows = {a["row_number"] for a in anomalies}
    anomalous_rows = len(bad_rows)
    conforming = total_rows - anomalous_rows
    score = round(100 * conforming / total_rows, 2) if total_rows else 0.0

    result = {
        "total_rows": total_rows,
        "conforming_rows": conforming,
        "anomalous_rows": anomalous_rows,
        "conformity_pct": score,
        "anomalies_count": len(anomalies),
        "anomalies_by_type": dict(Counter(a["type"] for a in anomalies)),
        "anomalies_by_column": dict(Counter(a["column"] for a in anomalies)),
        "statistics": stats["columns"],
        "timings": {
            "checks_mode": checks["mode"],
            "checks_seconds": round(checks["total_seconds"], 4),
            "checks_details": checks["details"],
            "stats_workers": stats["workers"],
            "stats_seconds": stats["seconds"],
        },
        "truncated": len(anomalies) > MAX_STORED_ANOMALIES,
    }
    return result, anomalies[:MAX_STORED_ANOMALIES]
