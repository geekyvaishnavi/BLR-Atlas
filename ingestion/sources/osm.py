"""Fetch raw OpenStreetMap data for Bengaluru from the Overpass API.

One query per category, following the tag mapping in ingestion/README.md §4.
Responses are cached byte-for-byte; turning them into places is the transform's
job (Phase 3c), including the name check and category precedence. An element
can therefore appear in more than one category file here.

Overpass usage policy: requests are sequential, identify the client with a
User-Agent, and back off on 429/5xx. See https://wiki.openstreetmap.org/wiki/Overpass_API
"""

from __future__ import annotations

import json
import os
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from collections.abc import Callable, Iterable
from dataclasses import dataclass
from datetime import UTC, datetime
from pathlib import Path

from ingestion.config import BENGALURU_BBOX, CACHE_DIR, BBox

DEFAULT_ENDPOINT = "https://overpass-api.de/api/interpreter"
USER_AGENT = "BLRAtlas-ingestion/0.1 (open-data map of Bengaluru places)"
QUERY_TIMEOUT_S = 300  # server-side [timeout:]
HTTP_TIMEOUT_S = QUERY_TIMEOUT_S + 60
MAX_ATTEMPTS = 5
PAUSE_BETWEEN_REQUESTS_S = 2.0
RETRYABLE_STATUS = frozenset({429, 502, 503, 504})

# Gardens and swimming pools are mostly private in Bengaluru (README §4).
# In Overpass, ["access"!~...] also matches elements with no access tag.
_PUBLIC = '["access"!~"^(private|no)$"]'

# Overpass tag filters per category, from ingestion/README.md §4. Change the
# README first; this table must match it.
CATEGORY_SELECTORS: dict[str, tuple[str, ...]] = {
    "cafe": ('["amenity"="cafe"]',),
    "restaurant": ('["amenity"~"^(restaurant|fast_food|food_court)$"]',),
    "park": (
        '["leisure"="park"]',
        '["leisure"="garden"]' + _PUBLIC,
    ),
    "bookstore": ('["shop"="books"]',),
    "library": ('["amenity"="library"]',),
    "attraction": (
        '["tourism"~"^(attraction|viewpoint|zoo)$"]',
        '["historic"~"^(monument|fort|castle)$"]',
    ),
    "shopping": (
        '["shop"~"^(mall|department_store)$"]',
        '["amenity"="marketplace"]',
    ),
    "museum": ('["tourism"~"^(museum|gallery)$"]',),
    "entertainment": (
        '["amenity"~"^(cinema|theatre|arts_centre)$"]',
        '["leisure"~"^(bowling_alley|amusement_arcade)$"]',
        '["tourism"="theme_park"]',
    ),
    "sports": (
        '["leisure"~"^(sports_centre|fitness_centre|stadium|golf_course|pitch)$"]',
        '["leisure"="swimming_pool"]' + _PUBLIC,
        '["sport"="climbing"]',
    ),
}


class OverpassError(RuntimeError):
    """The query failed and retrying won't help, or retries ran out."""


class _Retryable(Exception):
    def __init__(self, reason: str, retry_after: float | None = None):
        super().__init__(reason)
        self.retry_after = retry_after


def build_query(selectors: Iterable[str], bbox: BBox = BENGALURU_BBOX) -> str:
    """An Overpass QL query for nodes, ways and relations matching any selector.

    `out center` gives ways and relations a single centre point (README §3).
    """
    bbox_ql = f"{bbox.south},{bbox.west},{bbox.north},{bbox.east}"
    union = "\n".join(f"  nwr{selector};" for selector in selectors)
    return f"[out:json][timeout:{QUERY_TIMEOUT_S}][bbox:{bbox_ql}];\n(\n{union}\n);\nout center;\n"


def _check_response(body: bytes) -> dict:
    """Parse a 200 response. Overpass reports runtime errors (timeouts, memory)
    in a `remark` with a 200 status and partial results, so those are retried."""
    try:
        data = json.loads(body)
    except json.JSONDecodeError as exc:
        raise _Retryable(f"response is not JSON: {exc}") from exc
    remark = data.get("remark", "")
    if "runtime error" in remark.lower():
        raise _Retryable(f"Overpass runtime error: {remark}")
    if not isinstance(data.get("elements"), list):
        raise _Retryable("response has no elements list")
    return data


def _retry_after_seconds(error: urllib.error.HTTPError) -> float | None:
    value = error.headers.get("Retry-After") if error.headers else None
    try:
        return float(value) if value is not None else None
    except ValueError:
        return None


def post_query(
    query: str,
    *,
    endpoint: str,
    urlopen: Callable = urllib.request.urlopen,
    sleep: Callable[[float], None] = time.sleep,
    log: Callable[[str], None] = print,
) -> tuple[bytes, dict]:
    """POST a query, retrying with exponential backoff. Returns raw bytes and parsed JSON."""
    request = urllib.request.Request(
        endpoint,
        data=urllib.parse.urlencode({"data": query}).encode(),
        headers={"User-Agent": USER_AGENT},
        method="POST",
    )
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            try:
                with urlopen(request, timeout=HTTP_TIMEOUT_S) as response:
                    body = response.read()
            except urllib.error.HTTPError as exc:
                if exc.code in RETRYABLE_STATUS:
                    raise _Retryable(f"HTTP {exc.code}", _retry_after_seconds(exc)) from exc
                detail = exc.read()[:500].decode(errors="replace")
                raise OverpassError(f"HTTP {exc.code} (not retried): {detail}") from exc
            except (urllib.error.URLError, TimeoutError) as exc:
                raise _Retryable(f"network error: {exc}") from exc
            return body, _check_response(body)
        except _Retryable as exc:
            if attempt == MAX_ATTEMPTS:
                raise OverpassError(f"giving up after {attempt} attempts: {exc}") from exc
            delay = exc.retry_after or min(15 * 2 ** (attempt - 1), 300)
            log(f"  {exc}; retrying in {delay:.0f}s (attempt {attempt + 1}/{MAX_ATTEMPTS})")
            sleep(delay)
    raise AssertionError("unreachable")


@dataclass(frozen=True)
class CategoryResult:
    category: str
    file: str
    query: str
    element_counts: dict[str, int]


def _write_atomic(path: Path, data: bytes) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def fetch(
    categories: Iterable[str] | None = None,
    *,
    cache_dir: Path = CACHE_DIR,
    endpoint: str | None = None,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
    urlopen: Callable = urllib.request.urlopen,
    sleep: Callable[[float], None] = time.sleep,
    log: Callable[[str], None] = print,
) -> Path:
    """Fetch the given categories (default: all) into a new timestamped run folder.

    Layout: <cache_dir>/osm/<YYYYMMDDTHHMMSSZ>/<category>.json plus manifest.json.
    The manifest is written last, so a run folder without one is incomplete.
    """
    selected = list(categories or CATEGORY_SELECTORS)
    unknown = sorted(set(selected) - set(CATEGORY_SELECTORS))
    if unknown:
        raise ValueError(f"unknown categories: {', '.join(unknown)}")

    endpoint = endpoint or os.environ.get("OVERPASS_URL", DEFAULT_ENDPOINT)
    started = now()
    run_dir = cache_dir / "osm" / started.strftime("%Y%m%dT%H%M%SZ")
    run_dir.mkdir(parents=True, exist_ok=False)
    log(f"Fetching {len(selected)} categories from {endpoint} into {run_dir}")

    results: list[CategoryResult] = []
    osm_base: str | None = None
    for index, category in enumerate(selected):
        if index:
            sleep(PAUSE_BETWEEN_REQUESTS_S)
        query = build_query(CATEGORY_SELECTORS[category])
        log(f"- {category}")
        body, data = post_query(query, endpoint=endpoint, urlopen=urlopen, sleep=sleep, log=log)
        _write_atomic(run_dir / f"{category}.json", body)
        counts = dict(Counter(element["type"] for element in data["elements"]))
        osm_base = osm_base or data.get("osm3s", {}).get("timestamp_osm_base")
        results.append(CategoryResult(category, f"{category}.json", query, counts))
        log(f"  {sum(counts.values())} elements {counts}")

    manifest = {
        "source": "osm",
        "endpoint": endpoint,
        "fetched_at": started.isoformat(),
        "finished_at": now().isoformat(),
        "osm_data_as_of": osm_base,
        "bbox": BENGALURU_BBOX._asdict(),
        "categories": [result.__dict__ for result in results],
    }
    _write_atomic(run_dir / "manifest.json", json.dumps(manifest, indent=2).encode())
    log(f"Done. Manifest: {run_dir / 'manifest.json'}")
    return run_dir
