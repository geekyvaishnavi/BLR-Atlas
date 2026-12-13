"""Locality config, fetch, transform and load.

The transform runs on ingestion/fixtures/localities/: real OSM API responses
copied unchanged from a fetch run (2026-12-13). HTTP in the fetch test is faked.
"""

import copy
import io
import json
import urllib.error
from datetime import UTC, datetime
from pathlib import Path

import psycopg
import pytest

from ingestion.config import database_url
from ingestion.load import assign_localities, load_localities, load_places
from ingestion.localities import LOCALITIES, LocalityConfig
from ingestion.sources import osm_localities
from ingestion.transform.localities import (
    LocalityDataError,
    join_rings,
    outer_rings,
    read_run,
    transform_run,
)

FIXTURE_RUN = Path(__file__).resolve().parents[1] / "fixtures" / "localities"
T0 = datetime(2026, 12, 14, 12, 0, tzinfo=UTC)

# PRODUCT.md §5.6
PRODUCT_LOCALITIES = {
    "Indiranagar",
    "Koramangala",
    "HSR Layout",
    "Whitefield",
    "Jayanagar",
    "JP Nagar",
    "BTM Layout",
    "MG Road",
    "Malleshwaram",
    "Banashankari",
}


@pytest.fixture(scope="module")
def responses():
    return read_run(FIXTURE_RUN)


@pytest.fixture(scope="module")
def records(responses):
    return {r.slug: r for r in transform_run(responses)}


# --- config ---------------------------------------------------------------------------
def test_config_covers_exactly_the_product_localities():
    assert {loc.name for loc in LOCALITIES} == PRODUCT_LOCALITIES
    assert len({loc.slug for loc in LOCALITIES}) == len(LOCALITIES)


def test_config_needs_exactly_one_area_source():
    with pytest.raises(ValueError):
        LocalityConfig("x", "X", 1, "X")
    with pytest.raises(ValueError):
        LocalityConfig("x", "X", 1, "X", radius_m=100, boundary_relation=2)


# --- transform ------------------------------------------------------------------------
def test_every_locality_is_built_from_osm(records, responses):
    assert set(records) == {loc.slug for loc in LOCALITIES}
    for config in LOCALITIES:
        record = records[config.slug]
        (node,) = responses[f"node-{config.centre_node}.json"]["elements"]
        assert (record.centre_longitude, record.centre_latitude) == (node["lon"], node["lat"])
        assert record.source == "osm"
        assert record.licence == "ODbL-1.0"
        assert record.attribution == "© OpenStreetMap contributors"
        assert record.source_url == f"https://www.openstreetmap.org/{record.source_id}"


def test_approximate_localities_are_circles_around_their_node(records):
    jayanagar = records["jayanagar"]
    assert jayanagar.area_kind == "approximate"
    assert jayanagar.source_id == "node/429853334"
    assert jayanagar.radius_m == 1500
    assert jayanagar.outer_rings is None
    assert jayanagar.boundary_wkt() is None
    assert records["whitefield"].radius_m == 2500


def test_mg_road_is_centred_on_its_metro_station(records):
    mg_road = records["mg-road"]
    assert mg_road.source_id == "node/6400857554"
    assert mg_road.centre_label == "MG Road metro station"
    assert mg_road.radius_m == 1000


def test_hsr_layout_uses_its_osm_outline(records):
    hsr = records["hsr-layout"]
    assert hsr.area_kind == "boundary"
    assert hsr.source_id == "relation/17168010"
    assert hsr.radius_m is None
    (ring,) = hsr.outer_rings
    assert ring[0] == ring[-1]
    assert len(ring) == 233  # the outer way's node count
    assert hsr.boundary_wkt().startswith("MULTIPOLYGON(((")


def test_renamed_osm_element_stops_the_import(responses):
    changed = copy.deepcopy(dict(responses))
    changed["node-448991617.json"]["elements"][0]["tags"]["name"] = "Something else"
    with pytest.raises(LocalityDataError, match="indiranagar"):
        transform_run(changed)


def test_inner_ways_are_refused_not_dropped(responses):
    elements = copy.deepcopy(responses["relation-17168010-full.json"]["elements"])
    relation = next(e for e in elements if e["type"] == "relation" and e["id"] == 17168010)
    relation["members"][0]["role"] = "inner"
    with pytest.raises(LocalityDataError, match="inner"):
        outer_rings(elements, 17168010)


def test_join_rings_handles_reversed_and_split_ways():
    assert join_rings([[1, 2, 3], [5, 4, 3], [5, 6, 1]]) == [[1, 2, 3, 4, 5, 6, 1]]
    assert join_rings([[1, 2, 3, 1], [7, 8, 9, 7]]) == [[1, 2, 3, 1], [7, 8, 9, 7]]


def test_join_rings_refuses_an_open_outline():
    with pytest.raises(LocalityDataError, match="close"):
        join_rings([[1, 2, 3], [3, 4]])


# --- fetch ----------------------------------------------------------------------------
class FakeOpener:
    def __init__(self, *outcomes):
        self.outcomes = list(outcomes)
        self.urls = []

    def __call__(self, request, timeout):
        self.urls.append(request.full_url)
        assert request.headers["User-agent"].startswith("BLRAtlas-ingestion/")
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return io.BytesIO(json.dumps(outcome).encode())


def test_fetch_requests_each_element_once_and_writes_manifest_last(tmp_path):
    wanted = [path for loc in LOCALITIES for _, path in osm_localities.requests_for(loc)]
    opener = FakeOpener(*({"elements": []} for _ in wanted))
    run_dir = osm_localities.fetch(
        cache_dir=tmp_path, now=lambda: T0, urlopen=opener, sleep=lambda _: None, log=lambda _: None
    )
    assert [u.removeprefix(osm_localities.API_BASE) for u in opener.urls] == wanted
    manifest = json.loads((run_dir / "manifest.json").read_text())
    assert sorted(manifest["files"]) == sorted(p.name for p in run_dir.glob("*-*.json"))
    assert osm_localities.latest_complete_run(tmp_path) == run_dir


def test_fetch_retries_server_errors():
    error = urllib.error.HTTPError("https://x", 503, "busy", {}, io.BytesIO(b""))
    opener = FakeOpener(error, {"elements": []})
    delays = []
    body = osm_localities.get("/node/1.json", urlopen=opener, sleep=delays.append, log=print)
    assert json.loads(body) == {"elements": []}
    assert delays == [5]


def test_fetch_does_not_retry_not_found():
    error = urllib.error.HTTPError("https://x", 404, "gone", {}, io.BytesIO(b""))
    with pytest.raises(osm_localities.OsmApiError, match="404"):
        osm_localities.get("/node/1.json", urlopen=FakeOpener(error), sleep=lambda _: None)


# --- load (local PostGIS; rolled back) ------------------------------------------------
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


@pytest.mark.db
def test_load_draws_areas_and_assigns_places(conn, records):
    from ingestion.tests.test_load import SOURCE, fixture_places

    load_localities(conn, list(records.values()), loaded_at=T0)
    rows = dict(
        conn.execute(
            "SELECT slug, ST_Area(boundary_geometry) / 1e6 FROM localities ORDER BY slug"
        ).fetchall()
    )
    assert set(rows) == set(records)
    # A 1.5 km circle is ~7.07 km² (polygonised, slightly less).
    assert 7.0 < rows["jayanagar"] < 7.07
    assert 6 < rows["hsr-layout"] < 8

    load_places(conn, fixture_places())
    assign_localities(conn)
    # Blue Tokai, 10th Main Road (560041) is ~0.8 km from Jayanagar's OSM point.
    (locality,) = conn.execute(
        "SELECT locality FROM places WHERE source = %s AND source_id = 'node/11277885674'",
        (SOURCE,),
    ).fetchone()
    assert locality == "Jayanagar"
    (inside_hsr,) = conn.execute(
        """
        SELECT count(*) FROM places p JOIN localities l ON l.slug = 'hsr-layout'
        WHERE ST_Covers(l.boundary_geometry, p.location_geometry)
          AND p.locality IS DISTINCT FROM 'HSR Layout'
          AND NOT EXISTS (
              SELECT 1 FROM localities o
              WHERE o.slug <> 'hsr-layout' AND ST_Covers(o.boundary_geometry, p.location_geometry)
          )
        """
    ).fetchone()
    assert inside_hsr == 0


@pytest.mark.db
def test_reload_is_idempotent(conn, records):
    load_localities(conn, list(records.values()), loaded_at=T0)
    first = assign_localities(conn)
    load_localities(conn, list(records.values()), loaded_at=T0)
    assert conn.execute("SELECT count(*) FROM localities").fetchone()[0] == len(records)
    assert assign_localities(conn) == first


@pytest.mark.db
def test_localities_dropped_from_config_are_removed(conn, records):
    load_localities(conn, list(records.values()), loaded_at=T0)
    load_localities(conn, [records["koramangala"]], loaded_at=T0)
    slugs = [s for (s,) in conn.execute("SELECT slug FROM localities").fetchall()]
    assert slugs == ["koramangala"]
