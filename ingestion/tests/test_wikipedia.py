"""Wikipedia summaries: fetch, transform and load (README §13).

The transform runs on ingestion/fixtures/wikipedia/: a real fetch run
(2026-12-15) copied unchanged. Rule variants copy one real record and change
one field. HTTP in the fetch test is faked.
"""

import copy
import json
import shutil
from dataclasses import replace
from datetime import UTC, datetime
from pathlib import Path

import pytest

from ingestion.load import MAX_LINK_DISTANCE_M, load_places, load_summaries
from ingestion.sources import wikipedia
from ingestion.tests.test_wikimedia import FakeOpener, conn  # noqa: F401 (fixture)
from ingestion.transform import wikipedia as transform

FIXTURES = Path(__file__).resolve().parents[1] / "fixtures"
RUN = FIXTURES / "wikipedia"
T0 = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)

LALBAGH = "way/15802464"  # wikidata=Q200711 → "Lal Bagh"
LUMBINI = "way/232780058"  # wikidata=Q6703129 → "Lumbini Gardens", now a redirect to a list
FOSSIL_TREE = "way/712309876"  # wikidata=Q6972778, a park in Tamil Nadu: a wrong OSM link
VIDYARTHI_BHAVAN = "node/4447135317"  # its item has no coordinates


@pytest.fixture(scope="module")
def responses():
    return transform.read_run(RUN)


@pytest.fixture(scope="module")
def result(responses):
    return transform.transform_run(responses)


def test_summary_is_the_articles_opening_with_credit(result):
    lalbagh = result.places[LALBAGH]
    assert lalbagh.text.startswith(
        "Lalbagh Botanical Garden, or simply Lalbagh (lit.\u2009'red garden'), is a botanical"
    )
    assert lalbagh.source_url == "https://en.wikipedia.org/wiki/Lal_Bagh"
    assert (lalbagh.licence, lalbagh.attribution) == ("CC BY-SA 4.0", "Wikipedia contributors")
    assert (lalbagh.item_latitude, lalbagh.item_longitude) == (12.95, 77.59)


def test_every_summary_is_short_and_ends_a_sentence(result):
    for record in result.places.values():
        assert 0 < len(record.text) <= transform.MAX_CHARS
        assert " ." not in record.text and "()" not in record.text


def test_skips_are_counted(result):
    assert LUMBINI not in result.places
    assert result.skipped == {transform.Skip.NO_ARTICLE: 3, transform.Skip.REDIRECTED: 1}


def test_item_without_coordinates_is_kept_when_text_names_the_city(result):
    assert result.places[VIDYARTHI_BHAVAN].item_latitude is None


def test_item_without_coordinates_is_skipped_when_text_doesnt_name_the_city(responses):
    changed = copy.deepcopy(responses)
    for page in changed["extracts-1.json"]["query"]["pages"]:
        if page["title"] == "Vidyarthi Bhavan":
            page["extract"] = page["extract"].replace("Bangalore", "the city")
    result = transform.transform_run(changed)
    assert VIDYARTHI_BHAVAN not in result.places
    assert result.skipped[transform.Skip.NOT_IN_CITY] == 1


def test_disambiguation_page_is_skipped(responses):
    changed = copy.deepcopy(responses)
    for name in ("extracts-0.json", "extracts-1.json"):
        for page in changed[name]["query"]["pages"]:
            if page["title"] == "Lal Bagh":
                page["pageprops"] = {"disambiguation": ""}
    assert LALBAGH not in transform.transform_run(changed).places


@pytest.mark.parametrize(
    ("raw", "tidied"),
    [
        (
            "built in 1760, during the Sultanate of Mysore .",
            "built in 1760, during the Sultanate of Mysore.",
        ),
        ("Bugle Rock ( ) is a rock", "Bugle Rock is a rock"),
        ("Halasuru (; Kannada: x)", "Halasuru (Kannada: x)"),
    ],
)
def test_tidy_fixes_gaps_left_by_removed_markup(raw, tidied):
    assert transform.tidy(raw) == tidied


def test_shorten_cuts_at_a_sentence_end_not_an_initial():
    text = "K. R. Market is a market. It is big. " + "x" * 600
    assert transform.shorten(text, limit=60) == "K. R. Market is a market. It is big."


def test_shorten_keeps_whole_paragraphs_that_fit():
    assert transform.shorten("One.\nTwo.\n" + "y" * 700, limit=100) == "One.\nTwo."


def test_fetch_follows_wikidata_to_articles(tmp_path, responses):
    osm_run = tmp_path / "osm" / "20261211T120000Z"
    osm_run.mkdir(parents=True)
    shutil.copy(FIXTURES / "osm_elements.json", osm_run / "fixture.json")
    (osm_run / "manifest.json").write_text(json.dumps({"categories": [{"file": "fixture.json"}]}))

    opener = FakeOpener(
        responses["wikidata-0.json"], responses["extracts-0.json"], responses["extracts-1.json"]
    )
    run_dir = wikipedia.fetch(
        cache_dir=tmp_path, now=lambda: T0, urlopen=opener, sleep=lambda _: None, log=lambda _: None
    )
    wikidata_url = opener.urls[0]
    assert "Q200711" in wikidata_url and "Q5745519" in wikidata_url and "sitelinks" in wikidata_url
    assert all(url.startswith(wikipedia.WIKIPEDIA_API) for url in opener.urls[1:])
    links = json.loads((run_dir / "links.json").read_text())
    assert links["places"] == {LALBAGH: "Q200711", "way/41662659": "Q5745519"}
    manifest = json.loads((run_dir / "manifest.json").read_text())
    assert manifest["files"][0] == "links.json"
    assert wikipedia.latest_complete_run(tmp_path) == run_dir


@pytest.mark.db
def test_load_attaches_summaries_and_drops_far_away_items(conn, result):  # noqa: F811
    from ingestion.tests.test_load import fixture_places

    load_places(conn, fixture_places())  # under source="pytest"; has Lalbagh and Hesaraghatta
    stats = load_summaries(conn, result, place_source="pytest")
    assert (stats.summaries, stats.too_far) == (2, 0)
    assert stats.places_missing == len(result.places) - 2

    # The same Lalbagh record, but with the Tamil Nadu park's (real) coordinates.
    fossil = result.places[FOSSIL_TREE]
    wrong = transform.SummariesResult(
        places={
            LALBAGH: replace(
                result.places[LALBAGH],
                item_longitude=fossil.item_longitude,
                item_latitude=fossil.item_latitude,
            )
        }
    )
    stats = load_summaries(conn, wrong, place_source="pytest")
    assert (stats.summaries, stats.too_far) == (0, 1)
    count = conn.execute(
        "SELECT count(*) FROM place_summaries s JOIN places p ON p.id = s.place_id"
        " WHERE p.source = 'pytest'"
    ).fetchone()[0]
    assert count == 0  # the reload replaced the earlier summaries
    assert MAX_LINK_DISTANCE_M < 300_000
