"""Test setup: a separate database, migrated and seeded with real fixture places.

The tests never touch the development database. They use `<db>_test` on the
same server (override with TEST_DATABASE_URL), created and migrated on first
use. Tests that need it are skipped if Postgres isn't running.
"""

import json
import os
from datetime import UTC, datetime
from pathlib import Path

import pytest
from dotenv import dotenv_values
from sqlalchemy.engine import make_url

API_DIR = Path(__file__).resolve().parents[1]
REPO_ROOT = API_DIR.parents[1]
FIXTURE = API_DIR / "tests/fixtures/places.json"
IMPORTED_AT = datetime(2026, 12, 11, 12, 0, tzinfo=UTC)


def _test_database_url() -> str:
    if url := os.environ.get("TEST_DATABASE_URL"):
        return url
    base = os.environ.get("DATABASE_URL") or dotenv_values(REPO_ROOT / ".env").get("DATABASE_URL")
    if not base:
        raise RuntimeError("Set DATABASE_URL (or TEST_DATABASE_URL); see .env.example")
    parsed = make_url(base)
    return parsed.set(database=f"{parsed.database}_test").render_as_string(hide_password=False)


# Must happen before anything imports app.db, which reads DATABASE_URL.
TEST_DATABASE_URL = _test_database_url()
os.environ["DATABASE_URL"] = TEST_DATABASE_URL


def _ensure_database() -> None:
    from sqlalchemy import create_engine, text

    url = make_url(TEST_DATABASE_URL).set(drivername="postgresql+psycopg")
    admin = create_engine(url.set(database="postgres"), isolation_level="AUTOCOMMIT")
    with admin.connect() as conn:
        exists = conn.scalar(
            text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": url.database}
        )
        if not exists:
            conn.execute(text(f'CREATE DATABASE "{url.database}"'))
    admin.dispose()


def _migrate() -> None:
    from alembic import command
    from alembic.config import Config

    config = Config(str(API_DIR / "alembic.ini"))
    config.set_main_option("script_location", str(REPO_ROOT / "db/migrations"))
    command.upgrade(config, "head")


def _seed() -> None:
    from sqlalchemy import func, insert, text

    from app.db import engine
    from app.models import (
        DataImport,
        Locality,
        LocalityImage,
        Place,
        PlaceAmenity,
        PlaceImage,
        PlaceSummary,
        Tree,
    )

    data = json.loads(FIXTURE.read_text())
    with engine.begin() as conn:
        conn.execute(
            text(
                "TRUNCATE places, place_amenities, place_images, place_summaries, localities,"
                " locality_images, trees,"
                " data_imports"
                " RESTART IDENTITY CASCADE"
            )
        )
        images = data["images"]
        for row in data["places"]:
            amenities = row.pop("amenities")
            place_id = conn.scalar(
                insert(Place).values(**row, last_updated=IMPORTED_AT).returning(Place.id)
            )
            for a in amenities:
                conn.execute(insert(PlaceAmenity).values(place_id=place_id, **a))
            for image in images["places"].get(row["source_id"], []):
                conn.execute(insert(PlaceImage).values(place_id=place_id, **image))
            if summary := data["summaries"].get(row["source_id"]):
                conn.execute(insert(PlaceSummary).values(place_id=place_id, **summary))
        for row in data["localities"]:
            row = dict(row)
            locality_id = conn.scalar(
                insert(Locality)
                .values(
                    **{k: v for k, v in row.items() if not k.endswith("_wkt")},
                    boundary_geometry=func.ST_GeogFromText(row["area_wkt"]),
                    centre=func.ST_GeogFromText(row["centre_wkt"]),
                    last_updated=IMPORTED_AT,
                )
                .returning(Locality.id)
            )
            for image in images["localities"].get(row["slug"], []):
                conn.execute(insert(LocalityImage).values(locality_id=locality_id, **image))
        for tree in data["trees"]:
            conn.execute(insert(Tree).values(**tree, last_updated=IMPORTED_AT))
        conn.execute(
            insert(DataImport).values(
                source="osm",
                imported_at=IMPORTED_AT,
                finished_at=IMPORTED_AT,
                status="succeeded",
                records_processed=len(data["places"]),
                records_added=len(data["places"]),
            )
        )
        # A failed later run must not count as the last import.
        conn.execute(
            insert(DataImport).values(source="osm", status="failed", error="test: failed run")
        )


@pytest.fixture(scope="session")
def database() -> None:
    """Create, migrate and seed the test database once per session."""
    import psycopg

    try:
        _ensure_database()
    except Exception as exc:  # noqa: BLE001 - any connection problem means "skip"
        if isinstance(getattr(exc, "orig", exc), psycopg.OperationalError):
            pytest.skip(f"test database not reachable: {exc}")
        raise
    _migrate()
    _seed()


@pytest.fixture(scope="session")
def fixture_places() -> list[dict]:
    return json.loads(FIXTURE.read_text())["places"]


@pytest.fixture(scope="session")
def client(database):
    from fastapi.testclient import TestClient

    from app.main import app

    return TestClient(app)
