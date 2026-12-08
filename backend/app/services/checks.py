"""Contrôles de qualité.

Les 4 contrôles sont INDÉPENDANTS : ils peuvent donc être lancés dans des threads
(MULTITHREADING). `run_checks(concurrent=False)` donne la version séquentielle
pour comparer les temps d'exécution.

Remarque : à cause du GIL, le gain des threads est surtout visible quand les
contrôles attendent des I/O (lecture de règles distantes, appel à une API, base de données…).
Le paramètre `io_ms` simule cette latence pour la démonstration.
"""
import threading
import time
from concurrent.futures import ThreadPoolExecutor

import pandas as pd

from app.services.loader import is_blank, to_numeric

MAX_VALUE_LEN = 200


def _row(idx: int) -> int:
    return int(idx) + 2  # +1 pour l'en-tête, +1 car les lignes commencent à 1


def _anomaly(idx, column, type_, message, value="") -> dict:
    return {"row_number": _row(idx), "column": column, "type": type_,
            "message": message, "value": str(value)[:MAX_VALUE_LEN]}


def check_missing(df: pd.DataFrame, params: dict) -> list[dict]:
    out = []
    for col in params.get("required_columns", []):
        if col not in df.columns:
            continue
        for idx in df.index[is_blank(df[col])]:
            out.append(_anomaly(idx, col, "champ_manquant", f"Champ obligatoire « {col} » vide"))
    return out


def check_formats(df: pd.DataFrame, params: dict) -> list[dict]:
    out = []
    for col in params.get("numeric_columns", []):
        if col not in df.columns:
            continue
        blank = is_blank(df[col])
        invalid = to_numeric(df[col]).isna() & ~blank
        for idx in df.index[invalid]:
            out.append(_anomaly(idx, col, "format_invalide", f"« {col} » doit être numérique", df.at[idx, col]))
    return out


def check_values(df: pd.DataFrame, params: dict) -> list[dict]:
    out = []
    for rule in params.get("numeric_rules", []):
        col = rule.get("column")
        if col not in df.columns:
            continue
        num = to_numeric(df[col])
        lo, hi, allow_zero = rule.get("min"), rule.get("max"), rule.get("allow_zero", True)
        if not allow_zero:
            for idx in df.index[num == 0]:
                out.append(_anomaly(idx, col, "valeur_nulle", f"« {col} » ne peut pas être nul", df.at[idx, col]))
        if lo is not None:
            for idx in df.index[num < lo]:
                kind = "valeur_negative" if num[idx] < 0 else "hors_plage"
                msg = f"« {col} » négatif" if kind == "valeur_negative" else f"« {col} » inférieur à {lo}"
                out.append(_anomaly(idx, col, kind, msg, df.at[idx, col]))
        if hi is not None:
            for idx in df.index[num > hi]:
                out.append(_anomaly(idx, col, "hors_plage", f"« {col} » supérieur à {hi}", df.at[idx, col]))
    for col, allowed in (params.get("allowed_values") or {}).items():
        if col not in df.columns or not allowed:
            continue
        ok = {str(a).strip().lower() for a in allowed}
        bad = ~df[col].astype(str).str.strip().str.lower().isin(ok) & ~is_blank(df[col])
        for idx in df.index[bad]:
            out.append(_anomaly(idx, col, "valeur_incoherente",
                                f"Valeur non autorisée pour « {col} »", df.at[idx, col]))
    return out


def check_duplicates(df: pd.DataFrame, params: dict) -> list[dict]:
    keys = [c for c in params.get("unique_columns", []) if c in df.columns]
    if not keys:
        return []
    dup = df.duplicated(subset=keys, keep="first")
    out = []
    for idx in df.index[dup]:
        out.append(_anomaly(idx, ", ".join(keys), "doublon", "Ligne en doublon d'une ligne précédente",
                            " | ".join(str(df.at[idx, k]) for k in keys)))
    return out


CHECKS = {
    "formats": check_formats,
    "champs_manquants": check_missing,
    "doublons": check_duplicates,
    "valeurs": check_values,
}


def run_checks(df: pd.DataFrame, params: dict, concurrent: bool = True, io_ms: int = 0) -> dict:
    """Exécute les contrôles. Retourne anomalies + timings détaillés (avec nom du thread)."""

    def run_one(item):
        name, fn = item
        start = time.perf_counter()
        if io_ms:
            time.sleep(io_ms / 1000)  # latence I/O simulée (ex. règles métier distantes)
        found = fn(df, params)
        return {"check": name, "anomalies": found, "seconds": time.perf_counter() - start,
                "thread": threading.current_thread().name}

    t0 = time.perf_counter()
    if concurrent:
        with ThreadPoolExecutor(max_workers=len(CHECKS), thread_name_prefix="check") as pool:
            results = list(pool.map(run_one, CHECKS.items()))
    else:
        results = [run_one(item) for item in CHECKS.items()]
    total = time.perf_counter() - t0

    anomalies = [a for r in results for a in r["anomalies"]]
    anomalies.sort(key=lambda a: (a["row_number"], a["column"]))
    return {
        "anomalies": anomalies,
        "total_seconds": total,
        "mode": "threads" if concurrent else "sequentiel",
        "details": [{"check": r["check"], "count": len(r["anomalies"]),
                     "seconds": round(r["seconds"], 4), "thread": r["thread"]} for r in results],
    }
