"""/search, against real fixture places."""

import pytest

pytestmark = pytest.mark.usefixtures("database")


def search(client, q):
    response = client.get("/search", params={"q": q})
    assert response.status_code == 200
    return response.json()


def test_partial_name_prefix_ranks_first(client):
    body = search(client, "champ")
    assert body["places"][0]["name"] == "Champaca Bookstore, Library & Cafe"


def test_substring_match(client):
    assert "Higginbotham's" in {p["name"] for p in search(client, "botham")["places"]}


def test_typo_matches_by_similarity(client):
    assert "Higginbotham's" in {p["name"] for p in search(client, "higinbotham")["places"]}


def test_case_insensitive(client):
    assert "Lou Han" in {p["name"] for p in search(client, "LOU HAN")["places"]}


def test_category_suggestions(client):
    body = search(client, "caf")
    assert {"id": "cafe", "label": "Cafes"} in body["categories"]
    assert search(client, "museum")["categories"] == [{"id": "museum", "label": "Museums"}]


def test_place_suggestion_has_what_the_map_needs(client):
    place = search(client, "lalbagh")["places"][0]
    assert set(place) == {"id", "name", "category", "address", "locality", "latitude", "longitude"}


def test_at_most_ten_results(client):
    body = search(client, "ca")
    assert len(body["places"]) + len(body["localities"]) + len(body["categories"]) <= 10


def test_like_wildcards_are_literal(client):
    # "%" and "_" must not act as wildcards that match everything.
    assert search(client, "%%")["places"] == []
    assert search(client, "__")["places"] == []


def test_no_match(client):
    body = search(client, "zzqqxx")
    assert body["places"] == body["localities"] == body["categories"] == []


@pytest.mark.parametrize("q", ["", "a", "x" * 101])
def test_query_length_validated(client, q):
    assert client.get("/search", params={"q": q}).status_code == 422
