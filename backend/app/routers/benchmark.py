"""Endpoints de démonstration : mesurent et comparent les 3 mécanismes de concurrence/parallélisme."""
import asyncio
import os
import time

from fastapi import APIRouter, Depends, Query
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession

from app.database import AsyncSessionLocal, get_session
from app.deps import get_current_user
from app.models import User
from app.routers.files import get_owned_file
from app.schemas import ProcessBenchIn, ThreadingBenchIn
from app.services.checks import run_checks
from app.services.loader import read_dataframe, suggest_params, to_numeric
from app.services.stats import compute_statistics

router = APIRouter(prefix="/benchmark", tags=["benchmark"])


@router.get("/async")
async def bench_async(n: int = Query(20, ge=2, le=40), delay_ms: int = Query(100, ge=10, le=1000),
                      user: User = Depends(get_current_user)):
    """n requêtes SQL qui « attendent » delay_ms chacune (pg_sleep) :
    l'une après l'autre vs. en même temps avec asyncio.gather (async/await)."""

    async def one():
        async with AsyncSessionLocal() as s:
            await s.execute(text("SELECT pg_sleep(:d)"), {"d": delay_ms / 1000})

    t = time.perf_counter()
    for _ in range(n):
        await one()
    sequential = time.perf_counter() - t

    t = time.perf_counter()
    await asyncio.gather(*[one() for _ in range(n)])
    concurrent = time.perf_counter() - t

    return {"mechanism": "async/await", "requests": n, "delay_ms": delay_ms,
            "sequential_seconds": round(sequential, 3), "concurrent_seconds": round(concurrent, 3),
            "speedup": round(sequential / concurrent, 2)}


@router.post("/threading")
async def bench_threading(data: ThreadingBenchIn, user: User = Depends(get_current_user),
                          session: AsyncSession = Depends(get_session)):
    f = await get_owned_file(data.file_id, user, session)

    def work():
        df = read_dataframe(f.stored_path)
        params = suggest_params(df)
        seq = run_checks(df, params, concurrent=False, io_ms=data.io_ms)
        thr = run_checks(df, params, concurrent=True, io_ms=data.io_ms)
        return df, seq, thr

    df, seq, thr = await asyncio.to_thread(work)
    return {
        "mechanism": "threading", "rows": len(df), "io_ms": data.io_ms,
        "sequential_seconds": round(seq["total_seconds"], 3), "threaded_seconds": round(thr["total_seconds"], 3),
        "speedup": round(seq["total_seconds"] / thr["total_seconds"], 2),
        "same_result": len(seq["anomalies"]) == len(thr["anomalies"]), "anomalies": len(thr["anomalies"]),
        "sequential_details": seq["details"], "threaded_details": thr["details"],
    }


@router.post("/multiprocessing")
async def bench_multiprocessing(data: ProcessBenchIn, user: User = Depends(get_current_user),
                                session: AsyncSession = Depends(get_session)):
    f = await get_owned_file(data.file_id, user, session)
    cpus = os.cpu_count() or 1
    workers = sorted({max(1, min(w, 8)) for w in data.workers})

    def work():
        df = read_dataframe(f.stored_path)
        cols = suggest_params(df)["numeric_columns"]
        columns = {c: to_numeric(df[c]).dropna().astype(float).tolist() for c in cols}
        runs = []
        for w in workers:
            r = compute_statistics(columns, workers=w, iterations=data.iterations)
            runs.append({"workers": w, "seconds": r["seconds"]})
        return len(df), runs

    rows, runs = await asyncio.to_thread(work)
    base = runs[0]["seconds"]
    for r in runs:
        r["speedup"] = round(base / r["seconds"], 2) if r["seconds"] else None
    return {"mechanism": "multiprocessing", "rows": rows, "cpu_count": cpus,
            "iterations": data.iterations, "runs": runs}
