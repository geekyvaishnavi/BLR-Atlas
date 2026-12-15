"""Photo links, fetch, transform and load (README §12).

The transform runs on ingestion/fixtures/wikimedia/: a real fetch run
(2026-12-15) copied unchanged. Variants of one real Commons page (copied, then
one field changed) test the skip rules. HTTP in the fetch tests is faked.
"""

import copy
import io
import json
import shutil
import urllib.error
from datetime import UTC, datetime
from pathlib import Path

import psycopg
import pytest

from ingestion.config import database_url
from ingestion.hidden_photos import HIDDEN_PHOTOS
from ingestion.load import load_images, load_localities, load_places
from ingestion.localities import LOCALITIES
from ingestion.sources import wikimedia
from ingestion.transform import wikimedia as transform
from ingestion.transform.localities import read_run as read_localities_run
from ingestion.transform.localities import transform_run as transform_localities

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"
RUN = FIXTURES / "wikimedia"
T0 = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)

HESARAGHATTA = "way/41662659"  # OSM wikidata=Q5745519, whose P18 is BangaloreLake.jpg
BANGALORE_LAKE = "File:BangaloreLake.jpg"
VIDHANA_SOUDHA = "File:Vidhana Soudha 2012.jpg"  # GFDL 1.2 only
GARUDA_MALL = "File:Bangalore garuda mall.jpg"  # CC BY-SA 2.5, no author stated
CUBBON_PARK = "way/22895320"
HIBISCUS = "File:Cubbon Park flower show 2026, Bengaluru (104).jpg"
FOSSIL_TREE = "way/712309876"  # OSM links Q6972778, a park in Tamil Nadu


@pytest.fixture(scope="module")
def responses():
    return transform.read_run(RUN)


@pytest.fixture(scope="module")
def result(responses):
    return transform.transform_run(responses)


def page(responses, title):
    return next(p for p in responses["imageinfo-0.json"]["query"]["pages"] if p["title"] == title)


# --- links ----------------------------------------------------------------------------
@pytest.mark.parametrize(
    ("tag", "expected"),
    [
        ("File:Ulsoor_Lake.jpg", "File:Ulsoor Lake.jpg"),
        ("Category:Mavalli Tiffin Room", None),  # categories mix in unrelated photos
        ("File:", None),
        ("https://example.org/x.jpg", None),
        (None, None),
    ],
)
def test_commons_file_only_accepts_files(tag, expected):
    assert wikimedia.commons_file(tag) == expected


@pytest.mark.parametrize(("tag", "expected"), [("Q5745519", "Q5745519"), ("q1", None), ("", None)])
def test_wikidata_id_is_validated(tag, expected):
    assert wikimedia.wikidata_id(tag) == expected


def test_place_links_come_from_osm_tags_of_loaded_places():
    elements = json.loads((FIXTURES / "osm_elements.json").read_text())["elements"]
    links = wikimedia.place_links(elements, T0)
    assert links[HESARAGHATTA] == {"wikidata": "Q5745519"}
    assert links["way/15802464"] == {"wikidata": "Q200711"}  # Lalbagh
    assert len(links) == 2  # nothing guessed for the other fixture places


def test_locality_links_skip_stand_in_centres():
    links = wikimedia.locality_links(read_localities_run(FIXTURES / "localities"))
    assert links["whitefield"] == {"wikidata": "Q5321082"}
    # MG Road's centre is a metro station: its photo would be of the station.
    assert "mg-road" not in links
    assert all(next(c for c in LOCALITIES if c.slug == s).centre_label is None for s in links)


# --- transform ------------------------------------------------------------------------
def test_wikidata_image_becomes_a_credited_record(result):
    (image,) = result.places[HESARAGHATTA]
    assert image.source_url == "https://commons.wikimedia.org/wiki/File:BangaloreLake.jpg"
    assert image.licence == "CC BY 2.0"
    assert image.licence_url == "https://creativecommons.org/licenses/by/2.0"
    assert image.attribution == "The original uploader was Nikkul at English Wikipedia."
    assert image.source == "wikimedia_commons"
    assert image.position == 0
    assert "utm_" not in image.image_url and image.image_url.startswith("https://")


def test_every_record_is_open_and_credited(result):
    records = [r for rs in [*result.places.values(), *result.localities.values()] for r in rs]
    assert len(records) == 29
    for r in records:
        assert r.source_url.startswith("https://commons.wikimedia.org/wiki/File:")
        assert r.licence.startswith(("CC BY", "Public domain", "CC0")), r.licence
        assert r.attribution and "<" not in r.attribution
        assert r.width and r.height


def test_unusable_files_are_skipped_and_counted(result):
    assert result.skipped == {
        transform.Skip.LICENCE_NOT_OPEN: 1,
        transform.Skip.NO_AUTHOR: 1,
        transform.Skip.HIDDEN: 1,
    }
    urls = {r.source_url for rs in result.places.values() for r in rs}
    assert not any("Vidhana_Soudha_2012" in u or "garuda_mall" in u for u in urls)


def test_hidden_photo_is_left_out(result):
    # Cubbon Park's P18 is a hibiscus close-up (hidden_photos.py); it has no other photo.
    assert CUBBON_PARK not in result.places
    assert HIBISCUS in HIDDEN_PHOTOS


def test_item_photos_carry_the_items_coordinates(result):
    (fossil,) = result.places[FOSSIL_TREE]
    # Wikidata places Q6972778 in Tamil Nadu: the load drops it as too far.
    assert (fossil.item_longitude, fossil.item_latitude) == (79.6516, 12.0261)


def test_files_osm_names_directly_carry_no_item(result):
    direct = [
        r
        for source_id, link in json.loads((RUN / "links.json").read_text())["places"].items()
        if "wikimedia_commons" in link and "wikidata" not in link
        for r in result.places.get(source_id, [])
    ]
    assert direct and all(r.item_longitude is None for r in direct)


def test_locality_gets_one_cover_photo(result):
    assert list(result.localities) == ["whitefield"]
    (cover,) = result.localities["whitefield"]
    assert cover.source_url.endswith("File:Shantinikethan.jpg")


@pytest.mark.parametrize(
    ("change", "skip"),
    [
        (lambda p: p.update(missing=True), transform.Skip.NOT_ON_COMMONS),
        (lambda p: p["imageinfo"][0].update(mime="image/svg+xml"), transform.Skip.NOT_A_PHOTO),
        (lambda p: p["imageinfo"][0].update(width=300), transform.Skip.TOO_SMALL),
        (
            lambda p: p["imageinfo"][0]["extmetadata"]["LicenseShortName"].update(
                value="CC BY-NC 2.0"
            ),
            transform.Skip.LICENCE_NOT_OPEN,
        ),
        (lambda p: p["imageinfo"][0]["extmetadata"].pop("Artist"), transform.Skip.NO_AUTHOR),
    ],
)
def test_image_record_skip_rules(responses, change, skip):
    variant = copy.deepcopy(page(responses, BANGALORE_LAKE))
    change(variant)
    assert transform.image_record(variant, 0) == skip


def test_public_domain_without_author_credits_commons(responses):
    variant = copy.deepcopy(page(responses, "File:BLR palace main entrance.jpg"))
    assert variant["imageinfo"][0]["extmetadata"]["LicenseShortName"]["value"] == "Public domain"
    variant["imageinfo"][0]["extmetadata"].pop("Artist")
    record = transform.image_record(variant, 0)
    assert record.attribution == "Wikimedia Commons"
    assert record.licence_url is None


def test_same_file_from_wikidata_and_tag_is_kept_once(responses):
    doubled = copy.deepcopy(responses)
    doubled["links.json"]["places"][HESARAGHATTA]["wikimedia_commons"] = BANGALORE_LAKE
    assert len(transform.transform_run(doubled).places[HESARAGHATTA]) == 1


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


def test_fetch_follows_links_and_writes_manifest_last(tmp_path, responses):
    # A cache holding the OSM fixture and the localities fixture as their latest runs.
    osm_run = tmp_path / "osm" / "20261211T120000Z"
    osm_run.mkdir(parents=True)
    shutil.copy(FIXTURES / "osm_elements.json", osm_run / "fixture.json")
    (osm_run / "manifest.json").write_text(json.dumps({"categories": [{"file": "fixture.json"}]}))
    shutil.copytree(FIXTURES / "localities", tmp_path / "localities" / "20261213T193202Z")

    opener = FakeOpener(responses["wikidata-0.json"], responses["imageinfo-0.json"])
    run_dir = wikimedia.fetch(
        cache_dir=tmp_path, now=lambda: T0, urlopen=opener, sleep=lambda _: None, log=lambda _: None
    )
    wikidata_url, commons_url = opener.urls
    assert wikidata_url.startswith(wikimedia.WIKIDATA_API) and "Q5745519" in wikidata_url
    assert commons_url.startswith(wikimedia.COMMONS_API) and "BangaloreLake.jpg" in commons_url
    manifest = json.loads((run_dir / "manifest.json").read_text())
    assert manifest["files"] == ["links.json", "wikidata-0.json", "imageinfo-0.json"]
    assert manifest["counts"]["places"] == 2
    assert wikimedia.latest_complete_run(tmp_path) == run_dir


def test_get_retries_server_errors():
    error = urllib.error.HTTPError("https://x", 503, "busy", {}, io.BytesIO(b""))
    delays = []
    body = wikimedia.get(
        wikimedia.COMMONS_API, {}, urlopen=FakeOpener(error, {}), sleep=delays.append, log=print
    )
    assert json.loads(body) == {} and delays == [5]


def test_get_reports_api_errors():
    opener = FakeOpener({"error": {"code": "badvalue", "info": "nope"}})
    with pytest.raises(wikimedia.WikimediaError, match="badvalue"):
        wikimedia.get(wikimedia.COMMONS_API, {}, urlopen=opener, sleep=lambda _: None)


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
def test_load_attaches_photos_and_replaces_on_reload(conn, result):
    from ingestion.tests.test_load import fixture_places

    load_places(conn, fixture_places())  # under source="pytest"
    load_localities(
        conn, transform_localities(read_localities_run(FIXTURES / "localities")), loaded_at=T0
    )
    stats = load_images(conn, result, place_source="pytest")
    # The two fixture places with a wikidata tag: Hesaraghatta Lake and Lalbagh.
    assert stats.place_images == 2
    assert stats.locality_images == 1
    assert stats.places_missing == len(result.places) - 2

    row = conn.execute(
        "SELECT i.licence, i.attribution, i.source_url FROM place_images i"
        " JOIN places p ON p.id = i.place_id WHERE p.source = 'pytest' AND p.source_id = %s",
        (HESARAGHATTA,),
    ).fetchall()
    assert row == [
        (
            "CC BY 2.0",
            "The original uploader was Nikkul at English Wikipedia.",
            "https://commons.wikimedia.org/wiki/File:BangaloreLake.jpg",
        )
    ]
    assert stats.too_far == 0
    again = load_images(conn, result, place_source="pytest")
    assert again.place_images == 2
    total = "SELECT count(*) FROM place_images i JOIN places p ON p.id = i.place_id"
    assert conn.execute(total + " WHERE p.source = 'pytest'").fetchone()[0] == 2


@pytest.mark.db
def test_load_drops_photos_of_a_far_away_item(conn, result):
    from dataclasses import replace

    from ingestion.tests.test_load import fixture_places

    load_places(conn, fixture_places())
    # Hesaraghatta's real photo record, but with the Tamil Nadu item's (real) coordinates.
    (fossil,) = result.places[FOSSIL_TREE]
    (lake,) = result.places[HESARAGHATTA]
    wrong = transform.ImagesResult(
        places={
            HESARAGHATTA: [
                replace(
                    lake, item_longitude=fossil.item_longitude, item_latitude=fossil.item_latitude
                )
            ]
        }
    )
    stats = load_images(conn, wrong, place_source="pytest")
    assert (stats.place_images, stats.too_far) == (0, 1)
