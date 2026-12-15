"""Fetch the English Wikipedia introduction of places OSM links to Wikidata.

Only the link OSM states is followed (README §13): a place's `wikidata` tag,
then that item's own English Wikipedia article (its `enwiki` sitelink).
Nothing is looked up by name. The item's coordinates (P625) are kept so the
transform can tell a wrong link (an item elsewhere) from a right one.

Links are read from the latest complete OSM run. Responses are cached
unchanged; choosing and cleaning the text is the transform's job. Same API
etiquette as the photo fetch (sources/wikimedia.py).

Layout: <cache_dir>/wikipedia/<YYYYMMDDTHHMMSSZ>/
    links.json, wikidata-<n>.json, extracts-<n>.json, manifest.json (last).
"""

from __future__ import annotations

import json
import time
import urllib.request
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path

from ingestion.config import CACHE_DIR
from ingestion.sources.wikimedia import BATCH, PAUSE_BETWEEN_REQUESTS_S, WIKIDATA_API, get
from ingestion.sources.wikimedia import place_links as photo_links
from ingestion.transform import osm as osm_transform

WIKIPEDIA_API = "https://en.wikipedia.org/w/api.php"
SITE = "enwiki"
EXTRACT_BATCH = 20  # the most intro extracts one request returns


def place_links(elements, imported_at: datetime) -> dict[str, str]:
    """OSM source_id → Wikidata item id, for places that are actually loaded."""
    return {
        source_id: links["wikidata"]
        for source_id, links in photo_links(elements, imported_at).items()
        if "wikidata" in links
    }


def sitelink_titles(entities: dict) -> dict[str, str]:
    """Wikidata item id → its English Wikipedia article title."""
    titles = {}
    for qid, entity in entities.items():
        title = entity.get("sitelinks", {}).get(SITE, {}).get("title")
        if isinstance(title, str) and title.strip():
            titles[qid] = title
    return titles


def fetch(
    *,
    cache_dir: Path = CACHE_DIR,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
    urlopen: Callable = urllib.request.urlopen,
    sleep: Callable[[float], None] = time.sleep,
    log: Callable[[str], None] = print,
) -> Path:
    osm_run = osm_transform.latest_complete_run(cache_dir)
    started = now()
    _, elements = osm_transform.read_run(osm_run)
    places = place_links(elements, started)

    run_dir = cache_dir / "wikipedia" / started.strftime("%Y%m%dT%H%M%SZ")
    run_dir.mkdir(parents=True, exist_ok=False)
    log(f"Wikidata links: {len(places)} places (OSM run {osm_run.name}) → {run_dir}")
    _write(
        run_dir / "links.json",
        json.dumps({"osm_run": osm_run.name, "places": places}, indent=2).encode(),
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

    qids = sorted(set(places.values()))
    entities: dict = {}
    for i in range(0, len(qids), BATCH):
        batch = qids[i : i + BATCH]
        log(f"- Wikidata: {len(batch)} items")
        data = call(
            WIKIDATA_API,
            {
                "action": "wbgetentities",
                "ids": "|".join(batch),
                "props": "sitelinks|claims",
                "sitefilter": SITE,
            },
            f"wikidata-{i // BATCH}.json",
        )
        entities.update(data.get("entities", {}))

    titles = sorted(set(sitelink_titles(entities).values()))
    for i in range(0, len(titles), EXTRACT_BATCH):
        batch = titles[i : i + EXTRACT_BATCH]
        log(f"- Wikipedia: {len(batch)} articles")
        call(
            WIKIPEDIA_API,
            {
                "action": "query",
                "titles": "|".join(batch),
                "prop": "extracts|info|pageprops",
                "exintro": 1,
                "explaintext": 1,
                "exlimit": EXTRACT_BATCH,
                "inprop": "url",
                "ppprop": "disambiguation",
                "redirects": 1,
                "formatversion": 2,
            },
            f"extracts-{i // EXTRACT_BATCH}.json",
        )

    manifest = {
        "source": "wikipedia",
        "fetched_at": started.isoformat(),
        "finished_at": now().isoformat(),
        "osm_run": osm_run.name,
        "files": ["links.json", *files],
        "counts": {"places": len(places), "wikidata_items": len(qids), "articles": len(titles)},
    }
    (run_dir / "manifest.json").write_text(json.dumps(manifest, indent=2))
    log(f"Done. Manifest: {run_dir / 'manifest.json'}")
    return run_dir


def _write(path: Path, data: bytes) -> None:
    tmp = path.with_suffix(path.suffix + ".tmp")
    tmp.write_bytes(data)
    tmp.replace(path)


def latest_complete_run(cache_dir: Path = CACHE_DIR) -> Path:
    runs = sorted(p.parent for p in (cache_dir / "wikipedia").glob("*/manifest.json"))
    if not runs:
        raise FileNotFoundError(
            f"No complete Wikipedia run in {cache_dir / 'wikipedia'}. "
            "Run: uv run --project ingestion python -m ingestion.fetch wikipedia"
        )
    return runs[-1]
