import asyncio

from app.worker.celery_app import celery_app


async def dispatch(task_name: str, *args) -> str:
    """send_task() ouvre une connexion Redis (bloquant) : on le déporte dans un thread
    pour ne pas bloquer la boucle d'événements asyncio."""
    result = await asyncio.to_thread(celery_app.send_task, task_name, args=list(args))
    return result.id
