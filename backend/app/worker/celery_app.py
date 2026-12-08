from celery import Celery

from app.config import settings

celery_app = Celery("qualitrack", broker=settings.redis_url, backend=settings.redis_url,
                    include=["app.worker.tasks"])
celery_app.conf.update(
    task_track_started=True,
    result_expires=3600 * 24,
    task_acks_late=True,
    worker_prefetch_multiplier=1,
    timezone="UTC",
)
