"""Fetcher tests. HTTP is faked; responses carry no place data."""

import io
import json
import urllib.error
from datetime import UTC, datetime

import pytest

from ingestion.config import BBox
from ingestion.sources import osm

# The 15 category ids from PRODUCT.md §5.2 (also the places CHECK constraint).
CATEGORY_IDS = {
    "cafe",
    "restaurant",
    "park",
    "bookstore",
    "library",
    "attraction",
    "shopping",
    "museum",
    "entertainment",
    "sports",
    "coworking",
    "bakery",
    "bar",
    "hotel",
    "lake",
}


def _ok(elements=(), remark=None) -> io.BytesIO:
    payload = {"osm3s": {"timestamp_osm_base": "2026-12-11T10:00:00Z"}, "elements": list(elements)}
    if remark:
        payload["remark"] = remark
    return io.BytesIO(json.dumps(payload).encode())


def _http_error(code: int, retry_after: str | None = None) -> urllib.error.HTTPError:
    headers = {"Retry-After": retry_after} if retry_after else {}
    return urllib.error.HTTPError("https://x", code, "err", headers, io.BytesIO(b"bad query"))


class FakeOpener:
    """Returns (or raises) the scripted outcomes in order and records requests."""

    def __init__(self, *outcomes):
        self.outcomes = list(outcomes)
        self.requests = []

    def __call__(self, request, timeout):
        self.requests.append(request)
        outcome = self.outcomes.pop(0)
        if isinstance(outcome, Exception):
            raise outcome
        return outcome


def test_selectors_cover_exactly_the_product_categories():
    assert set(osm.CATEGORY_SELECTORS) == CATEGORY_IDS


def test_shopping_streets_query_requires_a_highway():
    assert '["abutters"="retail"]["highway"]' in osm.CATEGORY_SELECTORS["shopping"]


def test_build_query_shape():
    query = osm.build_query(
        ['["amenity"="cafe"]', '["leisure"="garden"]["access"!~"^(private|no)$"]'],
        BBox(west=77.3, south=12.65, east=77.85, north=13.25),
    )
    assert query.startswith("[out:json][timeout:300][bbox:12.65,77.3,13.25,77.85];")
    assert '  nwr["amenity"="cafe"];' in query
    assert '  nwr["leisure"="garden"]["access"!~"^(private|no)$"];' in query
    assert query.rstrip().endswith("out center;")


def test_post_query_sends_user_agent_and_form_body():
    opener = FakeOpener(_ok())
    osm.post_query("QUERY", endpoint="https://x", urlopen=opener, sleep=lambda s: None)
    (request,) = opener.requests
    assert request.get_header("User-agent") == osm.USER_AGENT
    assert request.data == b"data=QUERY"


def test_post_query_retries_429_and_504_with_backoff():
    sleeps = []
    opener = FakeOpener(_http_error(429, retry_after="7"), _http_error(504), _ok())
    osm.post_query("Q", endpoint="https://x", urlopen=opener, sleep=sleeps.append, log=print)
    assert sleeps == [7.0, 30]  # Retry-After honoured, then exponential backoff
    assert len(opener.requests) == 3


def test_post_query_retries_runtime_error_remark():
    remark = 'runtime error: Query timed out in "query" at line 3 after 300 seconds.'
    opener = FakeOpener(_ok(remark=remark), _ok())
    osm.post_query("Q", endpoint="https://x", urlopen=opener, sleep=lambda s: None, log=print)
    assert len(opener.requests) == 2


def test_post_query_does_not_retry_bad_request():
    opener = FakeOpener(_http_error(400))
    with pytest.raises(osm.OverpassError, match="HTTP 400"):
        osm.post_query("Q", endpoint="https://x", urlopen=opener, sleep=lambda s: None)
    assert len(opener.requests) == 1


def test_post_query_gives_up_after_max_attempts():
    opener = FakeOpener(*[_http_error(504) for _ in range(osm.MAX_ATTEMPTS)])
    with pytest.raises(osm.OverpassError, match="giving up"):
        osm.post_query("Q", endpoint="https://x", urlopen=opener, sleep=lambda s: None, log=print)
    assert len(opener.requests) == osm.MAX_ATTEMPTS


def test_fetch_writes_raw_files_and_manifest(tmp_path):
    opener = FakeOpener(_ok(), _ok())
    sleeps = []
    run_dir = osm.fetch(
        ["cafe", "museum"],
        cache_dir=tmp_path,
        endpoint="https://x",
        now=lambda: datetime(2026, 12, 11, 10, 30, tzinfo=UTC),
        urlopen=opener,
        sleep=sleeps.append,
        log=lambda m: None,
    )
    assert run_dir == tmp_path / "osm" / "20261211T103000Z"
    assert sorted(p.name for p in run_dir.iterdir()) == [
        "cafe.json",
        "manifest.json",
        "museum.json",
    ]
    assert sleeps == [osm.PAUSE_BETWEEN_REQUESTS_S]  # sequential, paused between requests

    manifest = json.loads((run_dir / "manifest.json").read_text())
    assert manifest["source"] == "osm"
    assert manifest["osm_data_as_of"] == "2026-12-11T10:00:00Z"
    assert [c["category"] for c in manifest["categories"]] == ["cafe", "museum"]


def test_fetch_rejects_unknown_category(tmp_path):
    with pytest.raises(ValueError, match="pub"):
        osm.fetch(["pub"], cache_dir=tmp_path)
