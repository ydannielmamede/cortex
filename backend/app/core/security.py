from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError

_password_hasher = PasswordHasher()


def verify_password(password: str) -> bool:
    from .config import settings

    if not settings.auth_password_hash:
        return False
    try:
        return _password_hasher.verify(settings.auth_password_hash, password)
    except VerifyMismatchError:
        return False
