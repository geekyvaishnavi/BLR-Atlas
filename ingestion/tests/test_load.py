"""Loader tests against the local PostGIS database (real migrated schema).

Each test runs in a transaction that is rolled back, and loads the real fixture
places under source="pytest", so the development data is never touched.
Skipped when the database isn't running.
"""

import dataclasses
import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import psycopg
import pytest

from ingestion.config import database_url
from ingestion.load import load_places
from ingestion.transform.osm import PlaceRecord, transform_elements

pytestmark = pytest.mark.db

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "osm_elements.json"
T0 = datetime(2026, 12, 11, 12, 0, tzinfo=UTC)
SOURCE = "pytest"


def fixture_places(imported_at: datetime = T0) -> list[PlaceRecord]:
    elements = json.loads(FIXTURE.read_text())["elements"]
    places = transform_elements(elements, imported_at=imported_at).places
    return [
        dataclasses.replace(
            p,
            source=SOURCE,
            amenities=tuple(dataclasses.replace(a, source=SOURCE) for a in p.amenities),
        )
        for p in places
    ]


@pytest.fixture
def conn():
    try:
        connection = psycopg.connect(database_url(), connect_timeout=3)
    except psycopg.OperationalError as exc:
        pytest.skip(f"database not reachable: {exc}")
    try:
        yield connection
    finally:
        connection.rollback()
        connection.close()


def count(conn, sql: str, *params) -> int:
    return conn.execute(sql, params).fetchone()[0]


def place_count(conn) -> int:
    return count(conn, "SELECT count(*) FROM places WHERE source = %s", SOURCE)


def amenity_count(conn) -> int:
    return count(conn, "SELECT count(*) FROM place_amenities WHERE source = %s", SOURCE)


def test_first_load_adds_everything(conn):
    places = fixture_places()
    stats = load_places(conn, places)
    assert (stats.added, stats.updated, stats.unchanged) == (len(places), 0, 0)
    assert place_count(conn) == len(places)
    assert amenity_count(conn) == sum(len(p.amenities) for p in places)
    assert stats.amenities_added == amenity_count(conn)


def test_second_load_is_idempotent(conn):
    load_places(conn, fixture_places())
    places_before, amenities_before = place_count(conn), amenity_count(conn)

    stats = load_places(conn, fixture_places())
    assert (stats.added, stats.updated, stats.unchanged) == (0, 0, len(fixture_places()))
    assert (stats.amenities_added, stats.amenities_removed) == (0, 0)
    assert (place_count(conn), amenity_count(conn)) == (places_before, amenities_before)


def test_stored_row_matches_record(conn):
    places = fixture_places()
    load_places(conn, places)
    p = next(p for p in places if p.source_id == "node/11277885674")
    row = conn.execute(
        """SELECT name, category, subcategory, address, website, source_url, licence,
                  attribution, latitude, longitude, locality,
                  ST_X(location_geometry::geometry), ST_Y(location_geometry::geometry)
           FROM places WHERE source = %s AND source_id = %s""",
        (SOURCE, p.source_id),
    ).fetchone()
    assert row == (
        p.name,
        p.category,
        p.subcategory,
        p.address,
        p.website,
        p.source_url,
        p.licence,
        p.attribution,
        p.latitude,
        p.longitude,
        None,
        p.longitude,
        p.latitude,
    )


def test_changed_content_is_updated(conn):
    load_places(conn, fixture_places())
    changed = fixture_places()
    changed[0] = dataclasses.replace(changed[0], phone="changed in source")
    stats = load_places(conn, changed)
    assert (stats.added, stats.updated) == (0, 1)
    assert (
        conn.execute(
            "SELECT phone FROM places WHERE source = %s AND source_id = %s",
            (SOURCE, changed[0].source_id),
        ).fetchone()[0]
        == "changed in source"
    )


def test_reload_bumps_last_updated(conn):
    load_places(conn, fixture_places(T0))
    later = T0 + timedelta(days=1)
    load_places(conn, fixture_places(later))
    assert (
        count(
            conn,
            "SELECT count(*) FROM places WHERE source = %s AND last_updated <> %s",
            SOURCE,
            later,
        )
        == 0
    )


def test_reload_preserves_locality(conn):
    load_places(conn, fixture_places())
    conn.execute("UPDATE places SET locality = 'set-by-phase-9' WHERE source = %s", (SOURCE,))
    load_places(conn, fixture_places())
    assert (
        count(conn, "SELECT count(*) FROM places WHERE source = %s AND locality IS NULL", SOURCE)
        == 0
    )


def test_amenities_follow_the_source(conn):
    load_places(conn, fixture_places())
    places = fixture_places()
    i = next(i for i, p in enumerate(places) if len(p.amenities) >= 2)
    dropped = places[i].amenities[0]
    places[i] = dataclasses.replace(places[i], amenities=places[i].amenities[1:])

    stats = load_places(conn, places)
    assert (stats.amenities_added, stats.amenities_removed) == (0, 1)

    stats = load_places(conn, fixture_places())  # tag comes back
    assert (stats.amenities_added, stats.amenities_removed) == (1, 0)
    assert dropped.amenity  # sanity: a real amenity was used


def test_reload_keeps_our_verified_flag(conn):
    load_places(conn, fixture_places())
    conn.execute("UPDATE place_amenities SET verified = true WHERE source = %s", (SOURCE,))
    load_places(conn, fixture_places())
    assert (
        count(
            conn, "SELECT count(*) FROM place_amenities WHERE source = %s AND NOT verified", SOURCE
        )
        == 0
    )


def test_places_missing_from_run_are_reported_not_deleted(conn):
    places = fixture_places()
    load_places(conn, places)
    stats = load_places(conn, places[2:])
    assert stats.not_in_run == 2
    assert place_count(conn) == len(places)


def test_rejects_mixed_sources(conn):
    places = fixture_places()
    places[0] = dataclasses.replace(places[0], source="other")
    with pytest.raises(ValueError, match="one source"):
        load_places(conn, places)
