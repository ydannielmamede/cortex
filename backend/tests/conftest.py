import os
import tempfile

from argon2 import PasswordHasher


PASSWORD = "teste-seguro"
PASSWORD_HASH = PasswordHasher().hash(PASSWORD)
_database_fd, _database_path = tempfile.mkstemp(prefix="cortex-tests-", suffix=".db")
os.close(_database_fd)

os.environ["AUTH_PASSWORD_HASH"] = PASSWORD_HASH
os.environ["DATABASE_URL"] = f"sqlite:///{_database_path}"


def pytest_sessionfinish(session, exitstatus):
    for path in (_database_path, _database_path + "-wal", _database_path + "-shm"):
        if os.path.exists(path):
            os.unlink(path)
