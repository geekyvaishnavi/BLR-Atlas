"""Trees: fetch, transform and load (README §14).

fixtures/osm_trees.json holds 5 real elements of the 2026-12-15 run, copied
unchanged. HTTP in the fetch test is faked.
"""

import json
from datetime import UTC, datetime
from pathlib import Path

import pytest

from ingestion.load import load_trees
from ingestion.sources import osm_trees
from ingestion.tests.test_wikimedia import FakeOpener, conn  # noqa: F401 (fixture)
from ingestion.transform import trees as transform

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "osm_trees.json"
T0 = datetime(2026, 12, 15, 12, 0, tzinfo=UTC)

ROYAL_PALM = "node/11854384391"  # genus=Roystonea, but leaf_type=broadleaved
PALM_TAG = "node/11924692866"  # leaf_type=palm, nothing else
PINE = "node/10739574752"  # genus=Pinus
NILE_TULIP = "node/3547303115"  # height=12, diameter_crown=3
PLAIN = "node/387620166"  # natural=tree only


@pytest.fixture(scope="module")
def elements():
    return json.loads(FIXTURE.read_text())["elements"]


@pytest.fixture(scope="module")
def trees(elements):
    return {t.source_id: t for t in transform.transform_elements(elements).trees}


def test_every_tree_is_kept_with_its_position_and_source(trees, elements):
    assert len(trees) == len(elements) == 5
    tree = trees[PLAIN]
    assert tree.source_url == "https://www.openstreetmap.org/node/387620166"
    assert (tree.licence, tree.attribution) == ("ODbL-1.0", "© OpenStreetMap contributors")


def test_tagged_sizes_are_kept_and_missing_ones_stay_null(trees):
    assert (trees[NILE_TULIP].height_m, trees[NILE_TULIP].crown_diameter_m) == (12, 3)
    assert (trees[PLAIN].height_m, trees[PLAIN].crown_diameter_m, trees[PLAIN].form) == (
        None,
        None,
        None,
    )


def test_palm_genus_wins_over_a_broadleaved_tag(trees):
    assert trees[ROYAL_PALM].form == "palm"
    assert trees[ROYAL_PALM].species == "Roystonea regia"


def test_form_from_leaf_type_or_conifer_genus(trees):
    assert trees[PALM_TAG].form == "palm"
    assert trees[PINE].form == "needleleaved"


@pytest.mark.parametrize(
    ("value", "expected"),
    [
        ("18", 18),
        ("5m", 5),
        ("2.6 m", 2.6),
        ("60", 60),
        ("61", None),
        ("0.5", None),
        ("30 ft", None),
        ("", None),
        (None, None),
    ],
)
def test_height_must_be_plausible_metres(value, expected):
    assert transform.metres(value, low=1, high=transform.MAX_HEIGHT_M) == expected


def test_outside_bengaluru_is_skipped(elements):
    far = dict(elements[0], id=1, lat=28.6, lon=77.2)
    result = transform.transform_elements([far])
    assert result.trees == [] and result.skipped == {transform.Skip.OUTSIDE: 1}


def test_fetch_writes_trees_and_manifest(tmp_path, elements):
    body = {"osm3s": {"timestamp_osm_base": "2026-12-15T11:18:00Z"}, "elements": elements}
    opener = FakeOpener(body)
    run_dir = osm_trees.fetch(
        cache_dir=tmp_path,
        endpoint="https://overpass.test/api",
        now=lambda: T0,
        urlopen=opener,
        sleep=lambda _: None,
        log=lambda _: None,
    )
    assert osm_trees.read_run(run_dir) == elements
    manifest = json.loads((run_dir / "manifest.json").read_text())
    assert manifest["elements"] == 5 and 'node["natural"="tree"]' in manifest["query"]
    assert osm_trees.latest_complete_run(tmp_path) == run_dir


@pytest.mark.db
def test_load_replaces_the_trees(conn, elements):  # noqa: F811
    result = transform.transform_elements(elements)
    assert load_trees(conn, result, loaded_at=T0) == 5
    assert load_trees(conn, result, loaded_at=T0) == 5  # a reload replaces, never adds
    rows = conn.execute(
        "SELECT source_id, height_m, form FROM trees WHERE source_id = %s", (NILE_TULIP,)
    ).fetchall()
    assert rows == [(NILE_TULIP, 12.0, None)]
    assert conn.execute("SELECT count(*) FROM trees").fetchone()[0] == 5
