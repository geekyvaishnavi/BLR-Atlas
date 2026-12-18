"""/places and /places/{id}, against real fixture places."""

import pytest

from app.catalog import FILTERS_BY_KEY
from app.schemas import PlaceFeatureCollection

pytestmark = pytest.mark.usefixtures("database")


def by_source_id(fixture_places, sid):
    return next(p for p in fixture_places if p["source_id"] == sid)


def names(response) -> set[str]:
    return {f["properties"]["name"] for f in response.json()["features"]}


def ids_for(client, **params) -> set[int]:
    return {f["id"] for f in client.get("/places", params=params).json()["features"]}


def has(place, amenity, values) -> bool:
    return any(a["amenity"] == amenity and a["value"] in values for a in place["amenities"])


def test_returns_geojson_for_all_places(client, fixture_places):
    response = client.get("/places")
    assert response.status_code == 200
    body = response.json()
    assert body["type"] == "FeatureCollection"
    assert body["truncated"] is False
    assert len(body["features"]) == len(fixture_places)

    feature = body["features"][0]
    assert feature["type"] == "Feature"
    assert feature["geometry"]["type"] == "Point"
    assert set(feature["properties"]) == {"id", "name", "category"}
    assert feature["id"] == feature["properties"]["id"]
    # Built as plain data for speed, so check it is still the documented shape.
    assert PlaceFeatureCollection.model_validate(body).model_dump(mode="json") == body


def test_coordinates_are_lng_lat(client, fixture_places):
    lalbagh = by_source_id(fixture_places, "way/15802464")
    feature = next(
        f
        for f in client.get("/places").json()["features"]
        if f["properties"]["name"] == lalbagh["name"]
    )
    assert feature["geometry"]["coordinates"] == [lalbagh["longitude"], lalbagh["latitude"]]


def test_bbox_filter(client, fixture_places):
    p = by_source_id(fixture_places, "way/15802464")
    d = 0.001
    bbox = f"{p['longitude'] - d},{p['latitude'] - d},{p['longitude'] + d},{p['latitude'] + d}"
    assert names(client.get("/places", params={"bbox": bbox})) == {p["name"]}


def test_category_filter(client, fixture_places):
    expected = {p["source_id"] for p in fixture_places if p["category"] in ("cafe", "park")}
    response = client.get("/places", params={"categories": "cafe,park"})
    assert len(response.json()["features"]) == len(expected)
    assert {f["properties"]["category"] for f in response.json()["features"]} == {"cafe", "park"}


@pytest.mark.parametrize("keys", [["wifi"], ["outdoor_seating"], ["outdoor_seating", "takeaway"]])
def test_amenity_filters_all_must_match(client, fixture_places, keys):
    expected = [
        p
        for p in fixture_places
        if all(has(p, FILTERS_BY_KEY[k].amenity, FILTERS_BY_KEY[k].values) for k in keys)
    ]
    assert expected, "fixture should cover this filter"
    response = client.get("/places", params={"amenities": ",".join(keys)})
    assert len(response.json()["features"]) == len(expected)


def test_cuisine_filter_any_may_match(client, fixture_places):
    expected = {p["name"] for p in fixture_places if has(p, "cuisine", ("chinese", "pizza"))}
    assert names(client.get("/places", params={"cuisine": "chinese,pizza"})) == expected


def test_limit_sets_truncated(client):
    body = client.get("/places", params={"limit": 3}).json()
    assert len(body["features"]) == 3
    assert body["truncated"] is True


@pytest.mark.parametrize(
    ("params", "status"),
    [
        ({"categories": "pub"}, 422),
        ({"amenities": "free_beer"}, 422),
        ({"bbox": "1,2,3"}, 422),
        ({"bbox": "a,b,c,d"}, 422),
        ({"bbox": "77.7,12.9,77.6,13.0"}, 422),  # west > east
        ({"limit": 0}, 422),
        ({"locality": "nowhere"}, 404),
    ],
)
def test_bad_parameters(client, params, status):
    assert client.get("/places", params=params).status_code == status


def test_detail_matches_source_and_keeps_attribution(client, fixture_places):
    p = by_source_id(fixture_places, "node/663568572")
    # Two fixture places are called "Cafe Coffee Day"; only this one has Wi-Fi.
    (place_id,) = ids_for(client, categories="cafe", amenities="wifi")
    body = client.get(f"/places/{place_id}").json()
    for key in (
        "name",
        "category",
        "subcategory",
        "address",
        "latitude",
        "longitude",
        "source",
        "source_id",
        "source_url",
        "licence",
        "attribution",
    ):
        assert body[key] == p[key], key
    assert body["category_label"] == "Cafes"
    assert body["last_updated"].startswith("2026-12-11T12:00:00")
    assert {(a["amenity"], a["value"]) for a in body["amenities"]} == {
        (a["amenity"], a["value"]) for a in p["amenities"]
    }
    assert all(a["source"] == "osm" and a["verified"] is False for a in body["amenities"])
    assert body["images"] == []


def test_detail_gives_weekly_hours_when_understood(client, fixture_places):
    body = client.get(f"/places/{place_named(client, 'Champaca Bookstore, Library & Cafe')}").json()
    assert body["opening_hours"] == "Tu-Su 11:00-19:00"
    assert {i["day"] for i in body["weekly_hours"]} == {1, 2, 3, 4, 5, 6}  # closed Mondays
    assert all(i["opens"] == 660 and i["closes"] == 1140 for i in body["weekly_hours"])


def test_open_now_keeps_only_places_open_then(client, fixture_places):
    from datetime import datetime

    from app.main import app
    from app.opening_hours import IST, now

    def names_open_at(when: datetime) -> set[str]:
        app.dependency_overrides[now] = lambda: when
        try:
            return names(client.get("/places", params={"open_now": "true"}))
        finally:
            app.dependency_overrides.pop(now)

    monday_noon = names_open_at(datetime(2026, 12, 14, 12, 0, tzinfo=IST))
    assert "Pizza Hut" in monday_noon  # Mo-Su 11:00-23:00
    assert "Champaca Bookstore, Library & Cafe" not in monday_noon  # Tu-Su
    assert "Athicas Canteen" not in monday_noon  # no opening hours: unknown, not open
    tuesday_noon = names_open_at(datetime(2026, 12, 15, 12, 0, tzinfo=IST))
    assert "Champaca Bookstore, Library & Cafe" in tuesday_noon
    assert names_open_at(datetime(2026, 12, 15, 3, 0, tzinfo=IST)) == set()


def place_named(client, name: str) -> int:
    return next(
        f["id"] for f in client.get("/places").json()["features"] if f["properties"]["name"] == name
    )


def test_detail_returns_wikipedia_summary_with_credit(client, fixture_places):
    body = client.get(f"/places/{place_named(client, 'Lalbagh Botanical Gardens')}").json()
    summary = body["summary"]
    assert summary["text"].startswith("Lalbagh Botanical Garden, or simply Lalbagh")
    assert summary["source_url"] == "https://en.wikipedia.org/wiki/Lal_Bagh"
    assert summary["licence"] == "CC BY-SA 4.0"
    assert summary["attribution"] == "Wikipedia contributors"


def test_detail_summary_is_null_without_one(client, fixture_places):
    body = client.get(f"/places/{place_named(client, 'Pizza Hut')}").json()
    assert body["summary"] is None


def test_detail_returns_photos_with_credit(client, fixture_places):
    p = by_source_id(fixture_places, "way/41662659")  # Hesaraghatta Lake
    place_id = next(
        f["id"]
        for f in client.get("/places", params={"categories": "lake"}).json()["features"]
        if f["properties"]["name"] == p["name"]
    )
    (image,) = client.get(f"/places/{place_id}").json()["images"]
    assert image["source_url"] == "https://commons.wikimedia.org/wiki/File:BangaloreLake.jpg"
    assert image["licence"] == "CC BY 2.0"
    assert image["licence_url"] == "https://creativecommons.org/licenses/by/2.0"
    assert image["attribution"] == "The original uploader was Nikkul at English Wikipedia."
    assert image["source"] == "wikimedia_commons"
    assert image["width"] > 0 and image["height"] > 0
    assert "position" not in image


def test_detail_missing_fields_are_null_not_placeholders(client, fixture_places):
    p = by_source_id(fixture_places, "node/247974102")  # sparse real place
    place_id = next(
        f["id"]
        for f in client.get("/places").json()["features"]
        if f["properties"]["name"] == p["name"]
    )
    body = client.get(f"/places/{place_id}").json()
    for key in ("website", "phone", "opening_hours", "description", "locality"):
        assert body[key] == p[key], key
    assert None in (body["website"], body["phone"], body["opening_hours"])
    assert "N/A" not in str(body)


def test_detail_not_found(client):
    assert client.get("/places/999999999").status_code == 404


def test_near_radius_filter(client, fixture_places):
    import math

    centre = by_source_id(fixture_places, "way/15802464")  # Lalbagh

    def metres(p):  # equirectangular approximation; fine at city scale
        dx = math.radians(p["longitude"] - centre["longitude"]) * math.cos(
            math.radians(centre["latitude"])
        )
        dy = math.radians(p["latitude"] - centre["latitude"])
        return 6_371_000 * math.hypot(dx, dy)

    radius = 3000
    # Compare by name, so skip names that two fixture places share.
    counts = {}
    for p in fixture_places:
        counts[p["name"]] = counts.get(p["name"], 0) + 1
    fixture_places = [p for p in fixture_places if counts[p["name"]] == 1]
    expected = {p["name"] for p in fixture_places if metres(p) <= radius * 0.98}
    near = f"{centre['longitude']},{centre['latitude']}"
    got = names(client.get("/places", params={"near": near, "radius": radius}))
    assert centre["name"] in got
    assert expected <= got
    assert all(metres(p) <= radius * 1.02 for p in fixture_places if p["name"] in got)


@pytest.mark.parametrize(
    "params",
    [
        {"near": "77.5,12.9"},  # radius missing
        {"radius": 1000},  # near missing
        {"near": "77.5", "radius": 1000},
        {"near": "77.5,12.9", "radius": 0},
        {"near": "77.5,12.9", "radius": 999999},
    ],
)
def test_near_radius_validation(client, params):
    assert client.get("/places", params=params).status_code == 422


def test_list_is_cached_except_open_now(client, fixture_places):
    first = client.get("/places", params={"limit": 25000})
    second = client.get("/places", params={"limit": 25000})
    assert second.content == first.content
    assert "max-age" in second.headers["cache-control"]
    open_now = client.get("/places", params={"limit": 25000, "open_now": "true"})
    assert "cache-control" not in open_now.headers


def test_cached_list_is_sent_gzipped_or_plain(client):
    params = {"limit": 25000}
    gzipped = client.get("/places", params=params, headers={"Accept-Encoding": "gzip"})
    assert gzipped.headers["content-encoding"] == "gzip"
    assert "Accept-Encoding" in gzipped.headers["vary"]
    plain = client.get("/places", params=params, headers={"Accept-Encoding": "identity"})
    assert "content-encoding" not in plain.headers
    assert plain.content == gzipped.content  # httpx has already decompressed it
