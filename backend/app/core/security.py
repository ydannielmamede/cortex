import hashlib

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError

_password_hasher = PasswordHasher()


def verify_password(password: str) -> bool:
    from .config import settings

    if not settings.auth_password_hash:
        return False
    try:
        return _password_hasher.verify(settings.auth_password_hash, password)
    except (VerifyMismatchError, InvalidHashError, VerificationError):
        return False


def derive_session_secret(session_secret_key: str, auth_password_hash: str) -> str:
    if session_secret_key:
        return session_secret_key
    if auth_password_hash:
        return hashlib.sha256(f"cortex-session:{auth_password_hash}".encode("utf-8")).hexdigest()
    return "development-only-secret-change-me"
