import os

from argon2 import PasswordHasher


PASSWORD = "teste-seguro"
PASSWORD_HASH = PasswordHasher().hash(PASSWORD)

os.environ["AUTH_PASSWORD_HASH"] = PASSWORD_HASH
os.environ["DATABASE_URL"] = "sqlite:///./test_cortex.db"
