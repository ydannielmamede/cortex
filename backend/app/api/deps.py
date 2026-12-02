from fastapi import Depends, Header, HTTPException, Request, status

from backend.app.core.security import verify_password


def require_auth(request: Request, authorization: str | None = Header(default=None)):
    if request.session.get("authenticated") is True:
        return
    if authorization:
        scheme, _, credential = authorization.partition(" ")
        if scheme.lower() == "bearer" and verify_password(credential):
            return
    raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Não autenticado")
