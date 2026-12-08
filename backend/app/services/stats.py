"""Calculs statistiques PARALLÈLES (MULTIPROCESSING).

Ce module n'importe que la bibliothèque standard : les processus enfants (contexte "spawn")
démarrent donc vite, sans recharger pandas.

Deux calculs répartis entre processus :
  1. statistiques exactes (n, moyenne, variance, min, max) par morceaux (map-reduce, fusion de Chan)
  2. intervalle de confiance bootstrap de la moyenne : calcul volontairement CPU-intensif
     (réétantillonnages répétés), découpé en lots indépendants.
"""
import math
import multiprocessing as mp
import random
import time
from concurrent.futures import ProcessPoolExecutor

N_BOOTSTRAP_BATCHES = 8     # nombre de lots FIXE => même travail quel que soit le nombre de processus
BOOTSTRAP_SAMPLE_CAP = 50_000


def chunk_stats(values: list[float]) -> tuple:
    n = len(values)
    if n == 0:
        return (0, 0.0, 0.0, math.inf, -math.inf)
    mean = sum(values) / n
    m2 = sum((x - mean) ** 2 for x in values)
    return (n, mean, m2, min(values), max(values))


def merge_stats(a: tuple, b: tuple) -> tuple:
    n1, m1, s1, lo1, hi1 = a
    n2, m2, s2, lo2, hi2 = b
    if n1 == 0:
        return b
    if n2 == 0:
        return a
    n = n1 + n2
    delta = m2 - m1
    mean = m1 + delta * n2 / n
    m2_total = s1 + s2 + delta * delta * n1 * n2 / n
    return (n, mean, m2_total, min(lo1, lo2), max(hi1, hi2))


def bootstrap_batch(args: tuple) -> list[float]:
    values, n_iter, seed = args
    rng = random.Random(seed)
    n = len(values)
    means = []
    for _ in range(n_iter):
        sample = rng.choices(values, k=n)
        means.append(sum(sample) / n)
    return means


def _split(seq: list, parts: int) -> list[list]:
    size = max(1, math.ceil(len(seq) / parts))
    return [seq[i:i + size] for i in range(0, len(seq), size)]


def _percentile(sorted_vals: list[float], q: float) -> float:
    if not sorted_vals:
        return float("nan")
    k = (len(sorted_vals) - 1) * q
    f, c = math.floor(k), math.ceil(k)
    return sorted_vals[f] if f == c else sorted_vals[f] + (sorted_vals[c] - sorted_vals[f]) * (k - f)


def compute_statistics(columns: dict[str, list[float]], workers: int = 1, iterations: int = 100,
                       progress_cb=None) -> dict:
    """Retourne {"columns": {col: stats}, "seconds": float, "workers": int}."""
    workers = max(1, int(workers))
    start = time.perf_counter()
    iterations = max(0, int(iterations))

    # Construction de la liste de tâches (identique quel que soit `workers`)
    tasks: list[tuple[str, str, tuple]] = []   # (colonne, type, payload)
    for col, values in columns.items():
        for part in _split(values, N_BOOTSTRAP_BATCHES):
            tasks.append((col, "chunk", (part,)))
        if iterations and len(values) > 1:
            sample = values if len(values) <= BOOTSTRAP_SAMPLE_CAP else random.Random(0).sample(values, BOOTSTRAP_SAMPLE_CAP)
            per_batch = max(1, math.ceil(iterations / N_BOOTSTRAP_BATCHES))
            for b in range(N_BOOTSTRAP_BATCHES):
                tasks.append((col, "boot", (sample, per_batch, 1000 + b)))

    results = []
    if workers == 1:
        for i, t in enumerate(tasks):
            results.append(run_task(t))
            if progress_cb:
                progress_cb((i + 1) / len(tasks))
    else:
        ctx = mp.get_context("spawn")
        with ProcessPoolExecutor(max_workers=workers, mp_context=ctx) as pool:
            futures = [pool.submit(_run_task_remote, t[1], t[2]) for t in tasks]
            for i, fut in enumerate(futures):
                results.append(fut.result())
                if progress_cb:
                    progress_cb((i + 1) / len(tasks))

    merged: dict[str, dict] = {c: {"stats": (0, 0.0, 0.0, math.inf, -math.inf), "boot": []} for c in columns}
    for (col, kind, _), res in zip(tasks, results):
        if kind == "chunk":
            merged[col]["stats"] = merge_stats(merged[col]["stats"], res)
        else:
            merged[col]["boot"].extend(res)

    out = {}
    for col, m in merged.items():
        n, mean, m2, lo, hi = m["stats"]
        std = math.sqrt(m2 / (n - 1)) if n > 1 else 0.0
        boot = sorted(m["boot"])
        out[col] = {
            "count": n,
            "mean": round(mean, 4),
            "std": round(std, 4),
            "min": None if n == 0 else lo,
            "max": None if n == 0 else hi,
            "ci_low": round(_percentile(boot, 0.025), 4) if boot else None,
            "ci_high": round(_percentile(boot, 0.975), 4) if boot else None,
        }
    return {"columns": out, "seconds": round(time.perf_counter() - start, 4), "workers": workers}


def _run_task_remote(kind: str, payload: tuple):
    """Fonction de niveau module (picklable) exécutée dans les processus enfants."""
    return chunk_stats(*payload) if kind == "chunk" else bootstrap_batch(payload)
