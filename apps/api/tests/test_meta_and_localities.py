"""/meta/*, /localities and /health."""

from collections import Counter

import pytest

from app.catalog import AMENITY_FILTERS

pytestmark = pytest.mark.usefixtures("database")


def expected_filter_counts(fixture_places, categories):
    counts = {}
    for f in AMENITY_FILTERS:
        applicable = [c for c in categories if c in f.categories]
        if not applicable:
            continue
        n = sum(
            1
            for p in fixture_places
            if p["category"] in applicable
            and any(a["amenity"] == f.amenity and a["value"] in f.values for a in p["amenities"])
        )
        if n:
            counts[f.key] = n
    return counts


@pytest.mark.parametrize("categories", [["cafe"], ["restaurant"], ["park"], ["cafe", "park"]])
def test_filters_only_those_with_data(client, fixture_places, categories):
    body = client.get("/meta/filters", params={"categories": ",".join(categories)}).json()
    assert body["categories"] == categories
    assert {f["key"]: f["count"] for f in body["filters"]} == expected_filter_counts(
        fixture_places, categories
    )
    assert all(f["count"] > 0 for f in body["filters"])


def test_filters_never_offer_inapplicable_filters(client):
    keys = {
        f["key"]
        for f in client.get("/meta/filters", params={"categories": "museum"}).json()["filters"]
    }
    assert keys == set()


def test_cuisines_only_for_food_categories(client, fixture_places):
    cuisines = client.get("/meta/filters", params={"categories": "restaurant"}).json()["cuisines"]
    expected = {
        a["value"]
        for p in fixture_places
        if p["category"] == "restaurant"
        for a in p["amenities"]
        if a["amenity"] == "cuisine"
    }
    assert {c["value"] for c in cuisines} == expected
    assert client.get("/meta/filters", params={"categories": "park"}).json()["cuisines"] == []


def test_filters_reject_unknown_category(client):
    assert client.get("/meta/filters", params={"categories": "pub"}).status_code == 422


def test_sources_report_licence_and_last_successful_import(client, fixture_places):
    (osm,) = client.get("/meta/sources").json()
    assert osm["source"] == "osm"
    assert osm["licence"] == "ODbL-1.0"
    assert osm["attribution"] == "© OpenStreetMap contributors"
    assert osm["place_count"] == len(fixture_places)
    # The seed adds a later *failed* run; it must be ignored.
    assert osm["last_import"]["imported_at"].startswith("2026-12-11T12:00:00")


@pytest.fixture(scope="module")
def fixture_localities():
    import json

    from tests.conftest import FIXTURE

    return {loc["slug"]: loc for loc in json.loads(FIXTURE.read_text())["localities"]}


def test_localities_list_counts_places(client, fixture_places, fixture_localities):
    body = client.get("/localities").json()
    assert {loc["slug"] for loc in body} == set(fixture_localities)
    counts = Counter(p["locality"] for p in fixture_places if p["locality"])
    for loc in body:
        assert loc["place_count"] == counts[loc["name"]]
        assert loc["area_kind"] == fixture_localities[loc["slug"]]["area_kind"]


def test_approximate_locality_says_how_it_was_drawn(client, fixture_places):
    body = client.get("/localities/mg-road").json()
    assert body["area_kind"] == "approximate"
    assert body["radius_m"] == 1000
    assert body["centre_label"] == "MG Road metro station"
    assert body["source_url"] == "https://www.openstreetmap.org/node/6400857554"
    assert body["licence"] == "ODbL-1.0"
    assert body["attribution"] == "© OpenStreetMap contributors"
    west, south, east, north = body["bbox"]
    lon, lat = body["centre"]
    assert west < lon < east and south < lat < north
    assert body["area"]["type"] == "MultiPolygon"

    expected = Counter(p["category"] for p in fixture_places if p["locality"] == "MG Road")
    assert {c["category"]: c["count"] for c in body["category_counts"]} == expected
    assert body["place_count"] == sum(expected.values())
    counts = [c["count"] for c in body["category_counts"]]
    assert counts == sorted(counts, reverse=True)


def test_boundary_locality_returns_its_outline(client):
    body = client.get("/localities/hsr-layout").json()
    assert body["area_kind"] == "boundary"
    assert body["radius_m"] is None
    assert body["centre_label"] is None
    assert body["source_id"] == "relation/17168010"
    (polygon,) = body["area"]["coordinates"]
    (ring,) = polygon
    assert ring[0] == ring[-1] and len(ring) > 100


def test_locality_cover_photo_is_credited(client):
    (cover,) = client.get("/localities/whitefield").json()["images"]
    assert cover["source_url"] == "https://commons.wikimedia.org/wiki/File:Shantinikethan.jpg"
    assert cover["licence"].startswith("CC BY")
    assert cover["attribution"]


def test_locality_without_photo_has_none(client):
    # MG Road's centre is a metro station; its photo isn't one of the locality.
    assert client.get("/localities/mg-road").json()["images"] == []


def test_unknown_locality_is_404(client):
    assert client.get("/localities/atlantis").status_code == 404


def test_places_filter_by_locality(client, fixture_places):
    body = client.get(
        "/places", params={"bbox": "77.30,12.65,77.85,13.25", "locality": "malleshwaram"}
    ).json()
    expected = {p["name"] for p in fixture_places if p["locality"] == "Malleshwaram"}
    assert {f["properties"]["name"] for f in body["features"]} == expected


def test_cors_allows_web_dev_server(client):
    response = client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    other = client.get("/health", headers={"Origin": "http://evil.example"})
    assert "access-control-allow-origin" not in other.headers
