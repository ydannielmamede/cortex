"""Cópia consistente do SQLite usando a API sqlite3 Backup.

Execute dentro do contêiner para incluir a pasta /backups:
  docker compose exec app python scripts/backup_database.py
"""

import sqlite3
from datetime import datetime
from pathlib import Path

DATABASE = Path("/data/cortex.db")
BACKUP_DIR = Path("/backups")


def main():
    BACKUP_DIR.mkdir(parents=True, exist_ok=True)
    destination = BACKUP_DIR / f"cortex-{datetime.now():%Y-%m-%d-%H%M%S}.db"
    source_connection = sqlite3.connect(DATABASE)
    destination_connection = sqlite3.connect(destination)
    try:
        source_connection.backup(destination_connection)
    finally:
        destination_connection.close()
        source_connection.close()
    print(destination)


if __name__ == "__main__":
    main()
