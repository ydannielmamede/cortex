import asyncio
from contextlib import asynccontextmanager
import logging
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from starlette.middleware.sessions import SessionMiddleware

from backend.app.api.v1.auth import router as auth_router
from backend.app.api.v1.calendar import router as calendar_router
from backend.app.api.v1.capture import router as capture_router
from backend.app.api.v1.categories import router as categories_router
from backend.app.api.v1.dev_clock import router as dev_clock_router
from backend.app.api.v1.integrations import router as integrations_router
from backend.app.api.v1.maintenance import router as maintenance_router
from backend.app.api.v1.pomodoro import router as pomodoro_router
from backend.app.api.v1.projects import router as projects_router
from backend.app.api.v1.recurrence import router as recurrence_router
from backend.app.api.v1.routine import router as routine_router
from backend.app.api.v1.tasks import router as tasks_router
from backend.app.api.v1.time_blocks import router as time_blocks_router
from backend.app.core.config import settings
from backend.app.core.security import derive_session_secret
from backend.app.db.session import SessionLocal
from backend.app.services.task_scheduling import local_now, reschedule_overdue_high_priority_tasks
from backend.app.services.telegram_bot import TelegramBotManager, build_telegram_bot_from_settings

logger = logging.getLogger(__name__)


def run_maintenance_cycle(generated_for, session_factory=SessionLocal):
    from backend.app.services.recurrence import generate_all_occurrences
    from backend.app.services.routine import apply_routine_horizon

    now = local_now()
    db = session_factory()
    try:
        reschedule_overdue_high_priority_tasks(db, now)
        if generated_for != now.date():
            generate_all_occurrences(db, now.date())
            apply_routine_horizon(db, now.date())
            return now.date()
        return generated_for
    finally:
        db.close()


@asynccontextmanager
async def lifespan(app: FastAPI):
    async def maintain_tasks():
        generated_for = None
        while True:
            try:
                generated_for = run_maintenance_cycle(generated_for)
            except asyncio.CancelledError:
                raise
            except Exception:
                logger.exception("Erro durante o ciclo de manutenção de tarefas")
            await asyncio.sleep(60)

    maintenance_task = asyncio.create_task(maintain_tasks())
    telegram_manager = TelegramBotManager(
        session_factory=SessionLocal,
        runtime_builder=lambda cfg: build_telegram_bot_from_settings(cfg),
    )
    app.state.telegram_manager = telegram_manager
    await telegram_manager.reload(settings)

    try:
        yield
    finally:
        maintenance_task.cancel()
        try:
            await maintenance_task
        except asyncio.CancelledError:
            pass
        await telegram_manager.stop()


app = FastAPI(title="Cortex", lifespan=lifespan)
app.add_middleware(
    SessionMiddleware,
    secret_key=derive_session_secret(settings.session_secret_key, settings.auth_password_hash),
    same_site="lax",
    https_only=settings.cookie_secure,
)

app.include_router(auth_router, prefix="/api/v1")
app.include_router(categories_router, prefix="/api/v1")
app.include_router(tasks_router, prefix="/api/v1")
app.include_router(capture_router, prefix="/api/v1")
app.include_router(recurrence_router, prefix="/api/v1")
app.include_router(projects_router, prefix="/api/v1")
app.include_router(time_blocks_router, prefix="/api/v1")
app.include_router(routine_router, prefix="/api/v1")
app.include_router(dev_clock_router, prefix="/api/v1")
app.include_router(integrations_router, prefix="/api/v1")
app.include_router(maintenance_router, prefix="/api/v1")
app.include_router(pomodoro_router, prefix="/api/v1")
app.include_router(calendar_router, prefix="/api/v1")

FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


@app.get("/api/v1/health")
def health():
    return {"status": "ok"}


@app.get("/{full_path:path}", include_in_schema=False)
def serve_frontend(full_path: str):
    if full_path == "api" or full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API route not found")
    if FRONTEND_DIST.exists():
        dist_root = FRONTEND_DIST.resolve()
        if full_path:
            candidate = (dist_root / full_path).resolve()
            if candidate.is_relative_to(dist_root) and candidate.is_file():
                return FileResponse(candidate)
        index = dist_root / "index.html"
        if index.is_file():
            return FileResponse(index)
    raise HTTPException(status_code=404, detail="Frontend build not found")
