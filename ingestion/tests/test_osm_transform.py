"""Transform tests against real OSM elements in fixtures/osm_elements.json."""

import json
from datetime import UTC, datetime
from pathlib import Path

import pytest

from ingestion.config import BBox
from ingestion.mapping import CATEGORY_RULES
from ingestion.transform.osm import (
    AmenityRecord,
    PlaceRecord,
    Skip,
    latest_complete_run,
    transform_element,
    transform_elements,
)

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "osm_elements.json"
# Dispensary Road: highway=unclassified + abutters=retail (README Q12).
SHOPPING_STREET = "way/143240401"
IMPORTED_AT = datetime(2026, 12, 11, 12, 0, tzinfo=UTC)
ELEMENTS = {f"{e['type']}/{e['id']}": e for e in json.loads(FIXTURE.read_text())["elements"]}


def place(sid: str) -> PlaceRecord:
    result = transform_element(ELEMENTS[sid], imported_at=IMPORTED_AT)
    assert isinstance(result, PlaceRecord), f"{sid} was skipped: {result}"
    return result


def amenities(sid: str) -> set[tuple[str, str]]:
    return {(a.amenity, a.value) for a in place(sid).amenities}


# --- source and attribution -------------------------------------------------


@pytest.mark.parametrize("sid", ["node/663568572", "way/15802464", "relation/5665654"])
def test_every_place_keeps_source_and_attribution(sid):
    p = place(sid)
    assert p.source == "osm"
    assert p.source_id == sid
    assert p.source_url == f"https://www.openstreetmap.org/{sid}"
    assert p.licence == "ODbL-1.0"
    assert p.attribution == "© OpenStreetMap contributors"
    assert p.last_updated == IMPORTED_AT


def test_locality_is_never_set():
    assert all(
        p.locality is None
        for p in transform_elements(ELEMENTS.values(), imported_at=IMPORTED_AT).places
    )


# --- coordinates --------------------------------------------------------------


def test_node_uses_its_own_coordinates():
    element = ELEMENTS["node/663568572"]
    p = place("node/663568572")
    assert (p.latitude, p.longitude) == (element["lat"], element["lon"])


@pytest.mark.parametrize("sid", ["way/15802464", "relation/5665654"])
def test_way_and_relation_use_overpass_center(sid):
    center = ELEMENTS[sid]["center"]
    p = place(sid)
    assert (p.latitude, p.longitude) == (center["lat"], center["lon"])


def test_outside_bbox_is_skipped():
    element = ELEMENTS["node/663568572"]
    tiny = BBox(west=element["lon"] + 0.01, south=0, east=element["lon"] + 0.02, north=90)
    assert transform_element(element, imported_at=IMPORTED_AT, bbox=tiny) is Skip.OUTSIDE_BBOX


# --- names --------------------------------------------------------------------


def test_unnamed_element_is_skipped():
    assert transform_element(ELEMENTS["way/28086224"], imported_at=IMPORTED_AT) is Skip.NO_NAME


def test_name_en_used_only_when_name_missing():
    tags = ELEMENTS["node/6076100927"]["tags"]
    assert "name" not in tags
    assert place("node/6076100927").name == tags["name:en"]


# --- categories and precedence ---------------------------------------------------


@pytest.mark.parametrize(
    ("sid", "category", "subcategory"),
    [
        ("node/663568572", "cafe", "cafe"),
        ("node/3198533405", "restaurant", "restaurant"),
        ("node/247974102", "restaurant", "fast_food"),  # Q1
        ("node/628901926", "restaurant", "food_court"),
        ("relation/5665654", "park", "park"),
        ("node/1184210770", "park", "garden"),
        ("node/4294272999", "museum", "gallery"),  # Q6
        ("node/574314073", "attraction", "monument"),
        ("node/456039716", "entertainment", "cinema"),
        ("node/3412399008", "library", "library"),
        ("node/1387516391", "shopping", "mall"),
        ("node/1026441558", "sports", "swimming_pool"),
        ("relation/20071915", "bookstore", "books"),
        ("node/3808585051", "coworking", "coworking_space"),
        ("node/3024967812", "coworking", "coworking"),
        ("node/2098484831", "bar", "pub"),
        ("node/446995814", "bar", "bar"),
        ("node/1368933540", "bakery", "bakery"),
        ("node/1420105706", "bakery", "ice_cream"),  # Q3
        ("node/3556033544", "cafe", "coffee"),  # Q9
        ("node/3342201618", "cafe", "tea"),  # Q9
        ("node/1306429239", "hotel", "hotel"),
        ("way/23000626", "lake", "lake"),  # Q11
        ("way/41662659", "lake", "reservoir"),
        (SHOPPING_STREET, "shopping", "shopping_street"),  # Q12
    ],
)
def test_category_and_subcategory(sid, category, subcategory):
    p = place(sid)
    assert (p.category, p.subcategory) == (category, subcategory)


@pytest.mark.parametrize(
    ("sid", "category"),
    [
        ("node/6594341985", "bookstore"),  # shop=books + amenity=cafe
        ("node/12468378369", "restaurant"),  # restaurant + amusement_arcade
        ("way/15802464", "attraction"),  # leisure=park + tourism=attraction
        ("node/9759746780", "museum"),  # tourism=gallery + arts_centre
        ("node/428457212", "cafe"),  # amenity=cafe + shop=bakery
        ("node/4294260126", "restaurant"),  # fast_food + shop=bakery
        ("way/41206188", "lake"),  # water=lake + leisure=park
    ],
)
def test_precedence_decides_elements_matching_several_rules(sid, category):
    assert place(sid).category == category


def test_private_garden_or_pool_gets_no_category():
    # Same real element, with access changed to private: the rule must reject it.
    for sid in ("node/1184210770", "node/1026441558"):
        element = ELEMENTS[sid]
        private = {**element, "tags": {**element["tags"], "access": "private"}}
        assert transform_element(private, imported_at=IMPORTED_AT) is Skip.NO_CATEGORY


def test_every_rule_category_is_a_product_category():
    from ingestion.sources.osm import CATEGORY_SELECTORS

    assert {rule.category for rule in CATEGORY_RULES} == set(CATEGORY_SELECTORS)


# --- fields: only what the tags state ---------------------------------------------


def test_addr_full_wins_over_parts():
    assert place("node/621235471").address == ELEMENTS["node/621235471"]["tags"]["addr:full"]


def test_address_joins_parts_in_order():
    tags = ELEMENTS["node/3198533405"]["tags"]
    expected = ", ".join(
        tags[k]
        for k in (
            "addr:housenumber",
            "addr:housename",
            "addr:street",
            "addr:suburb",
            "addr:city",
            "addr:postcode",
        )
        if k in tags
    )
    assert place("node/3198533405").address == expected


def test_contact_fallbacks():
    assert (
        place("node/11277885674").website == ELEMENTS["node/11277885674"]["tags"]["contact:website"]
    )
    assert place("node/6542893133").phone == ELEMENTS["node/6542893133"]["tags"]["contact:phone"]


def test_missing_fields_stay_none():
    p = place("node/247974102")
    tags = ELEMENTS["node/247974102"]["tags"]
    for column, keys in {
        "website": ("website", "contact:website"),
        "phone": ("phone", "contact:phone"),
        "opening_hours": ("opening_hours",),
        "description": ("description",),
    }.items():
        if not any(k in tags for k in keys):
            assert getattr(p, column) is None, column


def test_opening_hours_kept_raw():
    sid = "node/1386045373"
    assert place(sid).opening_hours == ELEMENTS[sid]["tags"]["opening_hours"]


# --- amenities ------------------------------------------------------------------


def test_new_categories_keep_their_amenity_tags():
    assert ("outdoor_seating", "yes") in amenities("node/2098484831")  # pub
    assert ("takeaway", "only") in amenities("node/1368933540")  # bakery
    assert ("internet_access", "wlan") in amenities("node/1306429239")  # hotel


def test_cafe_amenities_taken_from_tags():
    assert amenities("node/663568572") == {
        ("outdoor_seating", "yes"),
        ("takeaway", "yes"),
        ("internet_access", "wlan"),
        ("wheelchair", "limited"),
        ("cuisine", "coffee_shop"),
    }


def test_multi_value_cuisine_split_one_row_each():  # Q8
    assert {v for a, v in amenities("node/3198533405") if a == "cuisine"} == {"chinese", "thai"}


def test_cuisine_values_trimmed():
    # Real tag value is "indian; chinese".
    assert {v for a, v in amenities("node/14318364019") if a == "cuisine"} == {"indian", "chinese"}


def test_vegan_and_vegetarian():
    assert {("diet_vegetarian", "yes"), ("diet_vegan", "no")} <= amenities("node/844423869")


def test_food_amenities_not_attached_to_non_food_places():
    # This bookstore carries internet_access=no; only wheelchair applies to it.
    assert "internet_access" in ELEMENTS["relation/20071915"]["tags"]
    assert amenities("relation/20071915") == {("wheelchair", "limited")}


def test_amenities_are_osm_sourced_not_verified():  # Q7
    for p in transform_elements(ELEMENTS.values(), imported_at=IMPORTED_AT).places:
        for a in p.amenities:
            assert a == AmenityRecord(a.amenity, a.value, source="osm", verified=False)


def test_place_without_amenity_tags_has_none():
    assert amenities("node/247974102") == set()


# --- whole runs ---------------------------------------------------------------------


def test_repeated_elements_across_files_kept_once():
    elements = list(ELEMENTS.values())
    result = transform_elements(elements + elements[:3], imported_at=IMPORTED_AT)
    ids = [p.source_id for p in result.places]
    assert len(ids) == len(set(ids))
    assert result.duplicates == 3
    assert result.elements_read == len(elements) + 3
    assert result.skipped == {Skip.NO_NAME: 1}
    assert len(result.places) == len(elements) - 1


def test_latest_complete_run_ignores_runs_without_manifest(tmp_path):
    (tmp_path / "osm" / "20260101T000000Z").mkdir(parents=True)
    (tmp_path / "osm" / "20260101T000000Z" / "manifest.json").write_text("{}")
    (tmp_path / "osm" / "20270101T000000Z").mkdir()  # newer but incomplete
    assert latest_complete_run(tmp_path).name == "20260101T000000Z"


def test_latest_complete_run_explains_when_missing(tmp_path):
    with pytest.raises(FileNotFoundError, match="ingestion.fetch osm"):
        latest_complete_run(tmp_path)


def test_shopping_street_needs_a_highway():
    """abutters=retail alone (e.g. on a building or area) isn't a street."""
    (rule,) = [r for r in CATEGORY_RULES if r.subcategory == "shopping_street"]
    assert rule.match({"abutters": "retail", "highway": "unclassified"}) == "shopping_street"
    assert rule.match({"abutters": "retail"}) is None
    assert rule.match({"abutters": "commercial", "highway": "primary"}) is None
