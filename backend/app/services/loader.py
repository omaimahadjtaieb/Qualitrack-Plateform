"""Lecture des fichiers CSV / Excel. Tout est lu en texte pour pouvoir valider les formats."""
import csv
import re
from pathlib import Path

import pandas as pd

ALLOWED_EXTENSIONS = {".csv", ".xlsx", ".xls"}

ID_NAMES = {"id", "identifiant", "index", "n°", "num", "numero", "numéro"}
AMOUNT_HINT = re.compile(r"prix|price|montant|amount|cout|coût|cost|quantit|qty|stock|total", re.I)
ZERO_FORBIDDEN_HINT = re.compile(r"prix|price|quantit|qty", re.I)
CATEGORY_HINT = re.compile(r"qualit|statut|status|etat|état", re.I)
KNOWN_QUALITY_VALUES = ["Conforme", "Non conforme", "À vérifier"]


def read_dataframe(path: str | Path, nrows: int | None = None) -> pd.DataFrame:
    path = Path(path)
    suffix = path.suffix.lower()
    if suffix == ".csv":
        with open(path, "r", encoding="utf-8-sig", errors="replace") as f:
            sample = f.read(8192)
        try:
            sep = csv.Sniffer().sniff(sample, delimiters=",;\t|").delimiter
        except csv.Error:
            sep = ","
        df = pd.read_csv(path, sep=sep, dtype=str, keep_default_na=False, encoding="utf-8-sig",
                         encoding_errors="replace", nrows=nrows)
    elif suffix in {".xlsx", ".xls"}:
        df = pd.read_excel(path, dtype=str, keep_default_na=False, nrows=nrows)
    else:
        raise ValueError(f"Format non supporté : {suffix}")
    df.columns = [str(c).strip() for c in df.columns]
    return df.reset_index(drop=True)


def to_numeric(series: pd.Series) -> pd.Series:
    cleaned = series.astype(str).str.strip().str.replace("\u00a0", "", regex=False).str.replace(",", ".", regex=False)
    return pd.to_numeric(cleaned, errors="coerce")


def is_blank(series: pd.Series) -> pd.Series:
    return series.astype(str).str.strip() == ""


def is_id_like(name: str) -> bool:
    return name.strip().lower() in ID_NAMES


def suggest_params(df: pd.DataFrame) -> dict:
    """Règles proposées automatiquement à partir du contenu du fichier."""
    numeric_columns, rules, allowed = [], [], {}
    for col in df.columns:
        if is_id_like(col):
            continue
        non_blank = df[col][~is_blank(df[col])]
        if len(non_blank) == 0:
            continue
        parsed = to_numeric(non_blank)
        threshold = 0.5 if AMOUNT_HINT.search(col) else 0.9
        if parsed.notna().mean() >= threshold:
            numeric_columns.append(col)
            if AMOUNT_HINT.search(col):
                rules.append({"column": col, "min": 0, "max": None,
                              "allow_zero": not ZERO_FORBIDDEN_HINT.search(col)})
        elif CATEGORY_HINT.search(col):
            counts = non_blank.str.strip().value_counts()
            frequent = [v for v, c in counts.items() if c >= 3 and c / len(non_blank) >= 0.03]
            allowed[col] = sorted(set(KNOWN_QUALITY_VALUES) | set(frequent))
    return {
        "required_columns": list(df.columns),
        "unique_columns": [c for c in df.columns if not is_id_like(c)],
        "numeric_columns": numeric_columns,
        "numeric_rules": rules,
        "allowed_values": allowed,
        "workers": 2,
        "bootstrap_iterations": 100,
    }
