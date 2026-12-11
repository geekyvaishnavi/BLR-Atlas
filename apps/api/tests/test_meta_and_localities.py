"""/meta/*, /localities and /health. Localities are empty until Phase 9."""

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


def test_localities_empty_until_phase_9(client):
    assert client.get("/localities").json() == []
    assert client.get("/localities/indiranagar").status_code == 404


def test_cors_allows_web_dev_server(client):
    response = client.get("/health", headers={"Origin": "http://localhost:3000"})
    assert response.headers["access-control-allow-origin"] == "http://localhost:3000"
    other = client.get("/health", headers={"Origin": "http://evil.example"})
    assert "access-control-allow-origin" not in other.headers
