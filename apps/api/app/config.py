"""Settings read from the environment (and the repo-root .env for local dev)."""

import os
from pathlib import Path

from dotenv import load_dotenv

# apps/api/app/config.py -> repo root
REPO_ROOT = Path(__file__).resolve().parents[3]
load_dotenv(REPO_ROOT / ".env")  # never overrides variables already set


def database_url() -> str:
    """DATABASE_URL, pointed at the psycopg 3 driver.

    .env.example uses the plain `postgresql://` scheme so the same value works
    for psql and other tools; SQLAlchemy needs the driver named explicitly.
    """
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set. Copy .env.example to .env at the repo root.")
    if url.startswith("postgresql://"):
        url = "postgresql+psycopg://" + url.removeprefix("postgresql://")
    return url
