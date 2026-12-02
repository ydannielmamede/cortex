import asyncio
from contextlib import asynccontextmanager

from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session
from starlette.middleware.sessions import SessionMiddleware

from backend.app.api.v1.auth import router as auth_router
from backend.app.api.v1.categories import router as categories_router
from backend.app.api.v1.capture import router as capture_router
from backend.app.api.v1.tasks import router as tasks_router
from backend.app.api.v1.recurrence import router as recurrence_router
from backend.app.api.v1.projects import router as projects_router
from backend.app.core.config import settings
from backend.app.db.session import SessionLocal
from backend.app.models.models import Category
from backend.app.services.task_scheduling import local_now, reschedule_overdue_high_priority_tasks


INITIAL_CATEGORIES = {
    "Faculdade": "#4F46E5",
    "SENAC": "#0284C7",
    "Projetos pessoais": "#7C3AED",
    "Casa": "#65A30D",
    "Treino": "#EA580C",
    "Finanças": "#CA8A04",
    "Saúde": "#DC2626",
}


@asynccontextmanager
async def lifespan(app: FastAPI):
    db: Session = SessionLocal()
    try:
        for name, color in INITIAL_CATEGORIES.items():
            if not db.query(Category).filter(Category.name == name).first():
                db.add(Category(name=name, color=color))
        db.commit()
    finally:
        db.close()

    from backend.app.services.recurrence import generate_all_occurrences

    async def maintain_tasks():
        generated_for = None
        while True:
            now = local_now()
            db = SessionLocal()
            try:
                reschedule_overdue_high_priority_tasks(db, now)
                if generated_for != now.date():
                    generate_all_occurrences(db, now.date())
                    generated_for = now.date()
            finally:
                db.close()
            await asyncio.sleep(60)

    maintenance_task = asyncio.create_task(maintain_tasks())
    try:
        yield
    finally:
        maintenance_task.cancel()
        try:
            await maintenance_task
        except asyncio.CancelledError:
            pass


app = FastAPI(title="Cortex", lifespan=lifespan)
app.add_middleware(
    SessionMiddleware,
    secret_key=settings.auth_password_hash or "development-only-secret-change-me",
    same_site="lax",
    https_only=settings.cookie_secure,
)

app.include_router(auth_router, prefix="/api/v1")
app.include_router(categories_router, prefix="/api/v1")
app.include_router(tasks_router, prefix="/api/v1")
app.include_router(capture_router, prefix="/api/v1")
app.include_router(recurrence_router, prefix="/api/v1")
app.include_router(projects_router, prefix="/api/v1")

FRONTEND_DIST = Path(__file__).resolve().parents[2] / "frontend" / "dist"


@app.get("/api/v1/health")
def health():
    return {"status": "ok"}


@app.get("/{full_path:path}", include_in_schema=False)
def serve_frontend(full_path: str):
    if full_path.startswith("api/"):
        raise HTTPException(status_code=404, detail="API route not found")
    if FRONTEND_DIST.exists():
        candidate = FRONTEND_DIST / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        index = FRONTEND_DIST / "index.html"
        if index.is_file():
            return FileResponse(index)
    raise HTTPException(status_code=404, detail="Frontend build not found")
