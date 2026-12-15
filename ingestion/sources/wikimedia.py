"""Fetch photos linked from OSM: Wikidata's image (P18) and Wikimedia Commons files.

Only links OSM states are followed (README §12): a place's `wikidata` tag
(its item's P18 images) and a `wikimedia_commons=File:…` tag. Nothing is
looked up by name. `wikimedia_commons=Category:…` is not used: categories mix
in unrelated photos and logos. A locality uses only the Wikidata item of its
own OSM place node, never of a stand-in centre (e.g. MG Road's metro station).

Links are read from the latest complete OSM and localities runs. Responses
are cached unchanged; choosing and checking photos is the transform's job.

Wikimedia API etiquette: requests are sequential, batched (50 per request),
identify the client and back off on 429/5xx. They're a few reads, so no
`maxlag`: Wikidata counts its query-service delay in it, which often stays
above 5 s for long stretches, and that throttle is meant for edits.
https://www.mediawiki.org/wiki/API:Etiquette

Layout: <cache_dir>/wikimedia/<YYYYMMDDTHHMMSSZ>/
    links.json, wikidata-<n>.json, imageinfo-<n>.json, manifest.json (last).
"""

from __future__ import annotations

import json
import re
import time
import urllib.error
import urllib.parse
import urllib.request
from collections.abc import Callable, Iterable, Sequence
from datetime import UTC, datetime
from pathlib import Path

from ingestion.config import CACHE_DIR
from ingestion.localities import LOCALITIES
from ingestion.sources import osm_localities
from ingestion.sources.osm import RETRYABLE_STATUS, USER_AGENT
from ingestion.transform import osm as osm_transform
from ingestion.transform.localities import read_run as read_localities_run

WIKIDATA_API = "https://www.wikidata.org/w/api.php"
COMMONS_API = "https://commons.wikimedia.org/w/api.php"
BATCH = 50  # the most ids/titles one API request accepts
THUMB_WIDTH = 960  # px; Commons serves the original when it's smaller
MAX_ATTEMPTS = 4
PAUSE_BETWEEN_REQUESTS_S = 1.0
HTTP_TIMEOUT_S = 60
# Only what crediting and checking a photo needs.
EXTMETADATA = "LicenseShortName|LicenseUrl|Artist|AttributionRequired"

WIKIDATA_ID = re.compile(r"^Q[1-9][0-9]*$")


class WikimediaError(RuntimeError):
    """A request failed and retrying won't help, or retries ran out."""


def commons_file(value: str | None) -> str | None:
    """`File:Name.jpg` from a wikimedia_commons tag, else None (categories, junk)."""
    value = (value or "").strip()
    if not value.startswith("File:") or len(value) <= len("File:"):
        return None
    return "File:" + value[len("File:") :].replace("_", " ").strip()


def wikidata_id(value: str | None) -> str | None:
    value = (value or "").strip()
    return value if WIKIDATA_ID.match(value) else None


def place_links(elements: Iterable[dict], imported_at: datetime) -> dict[str, dict[str, str]]:
    """Photo links of the elements that become places, by source_id.

    Uses the OSM transform, so only places that are actually loaded count.
    """
    elements = list(elements)
    tags_by_id: dict[str, dict[str, str]] = {}
    for element in elements:  # first copy wins, as in the transform
        tags_by_id.setdefault(osm_transform.source_id(element), element.get("tags", {}))
    result = osm_transform.transform_elements(elements, imported_at=imported_at)
    links: dict[str, dict[str, str]] = {}
    for place in result.places:
        tags = tags_by_id[place.source_id]
        found = {
            key: value
            for key, value in (
                ("wikidata", wikidata_id(tags.get("wikidata"))),
                ("wikimedia_commons", commons_file(tags.get("wikimedia_commons"))),
            )
            if value
        }
        if found:
            links[place.source_id] = found
    return links


def locality_links(responses: dict[str, dict]) -> dict[str, dict[str, str]]:
    """The Wikidata item of each locality's own OSM place node, by slug."""
    links: dict[str, dict[str, str]] = {}
    for config in LOCALITIES:
        if config.centre_label is not None:
            continue  # the centre stands in for the locality; its photo isn't of the locality
        name = osm_localities.node_file(config.centre_node)
        node = next(
            e
            for e in responses[name]["elements"]
            if e["type"] == "node" and e["id"] == config.centre_node
        )
        qid = wikidata_id(node.get("tags", {}).get("wikidata"))
        if qid:
            links[config.slug] = {"wikidata": qid}
    return links


def get(
    url: str,
    params: dict[str, str | int],
    *,
    urlopen: Callable = urllib.request.urlopen,
    sleep: Callable[[float], None] = time.sleep,
    log: Callable[[str], None] = print,
) -> bytes:
    query = urllib.parse.urlencode({**params, "format": "json"})
    request = urllib.request.Request(f"{url}?{query}", headers={"User-Agent": USER_AGENT})
    for attempt in range(1, MAX_ATTEMPTS + 1):
        retry_after: float | None = None
        try:
            with urlopen(request, timeout=HTTP_TIMEOUT_S) as response:
                body = response.read()
            data = json.loads(body)
            error = data.get("error") if isinstance(data, dict) else None
            if error:
                raise WikimediaError(f"{url}: API error {error.get('code')}: {error.get('info')}")
            return body
        except urllib.error.HTTPError as exc:
            if exc.code not in RETRYABLE_STATUS:
                raise WikimediaError(f"{url}: HTTP {exc.code} (not retried)") from exc
            reason = f"HTTP {exc.code}"
            header = exc.headers.get("Retry-After") if exc.headers else None
            retry_after = float(header) if header and header.isdigit() else None
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            reason = f"{type(exc).__name__}: {exc}"
        if attempt == MAX_ATTEMPTS:
            raise WikimediaError(f"{url}: giving up after {attempt} attempts ({reason})")
        delay = retry_after or 5 * 2 ** (attempt - 1)
        log(f"  {reason}; retrying in {delay:.0f}s")
        sleep(delay)
    raise AssertionError("unreachable")


def _batches(items: Sequence[str]) -> list[list[str]]:
    return [list(items[i : i + BATCH]) for i in range(0, len(items), BATCH)]


def p18_files(entities: dict) -> dict[str, list[str]]:
    """Wikidata item id → its P18 image file titles, in Wikidata's order."""
    files: dict[str, list[str]] = {}
    for qid, entity in entities.items():
        titles = []
        for claim in entity.get("claims", {}).get("P18", []):
            if claim.get("rank") == "deprecated":
                continue
            value = claim.get("mainsnak", {}).get("datavalue", {}).get("value")
            if isinstance(value, str) and value.strip():
                titles.append("File:" + value.strip().replace("_", " "))
        files[qid] = titles
    return files


def fetch(
    *,
    cache_dir: Path = CACHE_DIR,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
    urlopen: Callable = urllib.request.urlopen,
    sleep: Callable[[float], None] = time.sleep,
    log: Callable[[str], None] = print,
) -> Path:
    osm_run = osm_transform.latest_complete_run(cache_dir)
    localities_run = osm_localities.latest_complete_run(cache_dir)
    started = now()
    _, elements = osm_transform.read_run(osm_run)
    places = place_links(elements, started)
    localities = locality_links(read_localities_run(localities_run))

    run_dir = cache_dir / "wikimedia" / started.strftime("%Y%m%dT%H%M%SZ")
    run_dir.mkdir(parents=True, exist_ok=False)
    log(
        f"Photo links: {len(places)} places (OSM run {osm_run.name}),"
        f" {len(localities)} localities (run {localities_run.name}) → {run_dir}"
    )
    links = {"osm_run": osm_run.name, "localities_run": localities_run.name}
    _write(
        run_dir / "links.json",
        json.dumps(
            {**links, "places": places, "localities": localities}, indent=2, ensure_ascii=False
        ).encode(),
    )

    files: list[str] = []
    requests_made = 0

    def call(url: str, params: dict[str, str | int], name: str) -> dict:
        nonlocal requests_made
        if requests_made:
            sleep(PAUSE_BETWEEN_REQUESTS_S)
        requests_made += 1
        body = get(url, params, urlopen=urlopen, sleep=sleep, log=log)
        _write(run_dir / name, body)
        files.append(name)
        return json.loads(body)

    qids = sorted(
        {v["wikidata"] for v in [*places.values(), *localities.values()] if "wikidata" in v}
    )
    entities: dict = {}
    for i, batch in enumerate(_batches(qids)):
        log(f"- Wikidata: {len(batch)} items")
        data = call(
            WIKIDATA_API,
            {"action": "wbgetentities", "ids": "|".join(batch), "props": "claims"},
            f"wikidata-{i}.json",
        )
        entities.update(data.get("entities", {}))

    titles = {t for files_ in p18_files(entities).values() for t in files_}
    titles |= {v["wikimedia_commons"] for v in places.values() if "wikimedia_commons" in v}
    for i, batch in enumerate(_batches(sorted(titles))):
        log(f"- Commons: {len(batch)} files")
        call(
            COMMONS_API,
            {
                "action": "query",
                "titles": "|".join(batch),
                "prop": "imageinfo",
                "iiprop": "url|extmetadata|mime|size",
                "iiurlwidth": THUMB_WIDTH,
                "iiextmetadatafilter": EXTMETADATA,
                "formatversion": 2,
            },
            f"imageinfo-{i}.json",
        )

    manifest = {
        "source": "wikimedia",
        "fetched_at": started.isoformat(),
        "finished_at": now().isoformat(),
        **links,
        "files": ["links.json", *files],
        "counts": {
            "places": len(places),
            "localities": len(localities),
            "wikidata_items": len(qids),
            "commons_files": len(titles),
        },
    }
    (run_dir / "manifest.json").write_text(json.dumps(manifest, indent=2))
    log(f"Done. Manifest: {run_dir / 'manifest.json'}")
    return run_dir


def _write(path: Path, data: bytes) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def latest_complete_run(cache_dir: Path = CACHE_DIR) -> Path:
    runs = sorted(p.parent for p in (cache_dir / "wikimedia").glob("*/manifest.json"))
    if not runs:
        raise FileNotFoundError(
            f"No complete Wikimedia run in {cache_dir / 'wikimedia'}. "
            "Run: uv run --project ingestion python -m ingestion.fetch wikimedia"
        )
    return runs[-1]
