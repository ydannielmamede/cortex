from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import func
from sqlalchemy.orm import Session

from backend.app.api.deps import require_auth
from backend.app.db.session import get_db
from backend.app.models.models import Category, Task
from backend.app.schemas.schemas import CategoryCreate, CategoryOut

router = APIRouter(prefix="/categories", tags=["categories"])


@router.get("", response_model=list[CategoryOut], dependencies=[Depends(require_auth)])
def list_categories(db: Session = Depends(get_db)):
    return db.query(Category).order_by(Category.name).all()


@router.post("", response_model=CategoryOut, dependencies=[Depends(require_auth)])
def create_category(payload: CategoryCreate, db: Session = Depends(get_db)):
    clean_name = payload.name.strip()
    if not clean_name:
        raise HTTPException(422, "O nome da categoria não pode ficar vazio")
    if db.query(Category).filter(func.lower(Category.name) == clean_name.lower()).first():
        raise HTTPException(409, "Categoria já existe")
    category = Category(name=clean_name, color=payload.color)
    db.add(category)
    db.commit()
    db.refresh(category)
    return category


@router.delete(
    "/{category_id}",
    status_code=status.HTTP_204_NO_CONTENT,
    dependencies=[Depends(require_auth)],
)
def delete_category(category_id: int, db: Session = Depends(get_db)):
    category = db.get(Category, category_id)
    if not category:
        raise HTTPException(404, "Categoria não encontrada")
    db.query(Task).filter(Task.category_id == category_id).update(
        {Task.category_id: None},
        synchronize_session=False,
    )
    db.delete(category)
    db.commit()
