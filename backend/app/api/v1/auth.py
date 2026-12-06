from fastapi import APIRouter, Depends, HTTPException, Request, status

from backend.app.api.deps import require_auth
from backend.app.core.security import verify_password
from backend.app.schemas.schemas import LoginRequest

router = APIRouter(prefix="/auth", tags=["auth"])


@router.post("/login")
def login(payload: LoginRequest, request: Request):
    if not verify_password(payload.password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Senha inválida")
    request.session["authenticated"] = True
    return {"authenticated": True}


@router.post("/logout")
def logout(request: Request):
    request.session.clear()
    return {"authenticated": False}


@router.get("/me", dependencies=[Depends(require_auth)])
def me():
    return {"authenticated": True}
