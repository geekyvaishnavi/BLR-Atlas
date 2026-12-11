"""Settings shared by ingestion steps."""

import os
from pathlib import Path
from typing import NamedTuple

from dotenv import load_dotenv

REPO_ROOT = Path(__file__).resolve().parents[1]
load_dotenv(REPO_ROOT / ".env")  # never overrides variables already set


def database_url() -> str:
    """DATABASE_URL in plain postgresql:// form (what psycopg expects)."""
    url = os.environ.get("DATABASE_URL")
    if not url:
        raise RuntimeError("DATABASE_URL is not set. Copy .env.example to .env at the repo root.")
    return url.replace("postgresql+psycopg://", "postgresql://", 1)


class BBox(NamedTuple):
    west: float
    south: float
    east: float
    north: float


# Must equal apps/api/app/geo.py BENGALURU_BBOX (and the places CHECK constraint);
# tests/test_config.py enforces this. Ingestion doesn't import API code.
BENGALURU_BBOX = BBox(west=77.30, south=12.65, east=77.85, north=13.25)

CACHE_DIR = Path(__file__).parent / ".cache"
