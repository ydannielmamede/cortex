from contextlib import asynccontextmanager

from fastapi import FastAPI
from sqlalchemy.orm import Session
from starlette.middleware.sessions import SessionMiddleware

from backend.app.api.v1.auth import router as auth_router
from backend.app.api.v1.categories import router as categories_router
from backend.app.api.v1.capture import router as capture_router
from backend.app.api.v1.tasks import router as tasks_router
from backend.app.core.config import settings
from backend.app.db.session import SessionLocal
from backend.app.models.models import Category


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
    yield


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


@app.get("/api/v1/health")
def health():
    return {"status": "ok"}
