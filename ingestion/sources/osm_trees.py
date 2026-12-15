"""Fetch individual trees mapped in OSM (natural=tree nodes) for the 3D map.

Only trees someone actually mapped, each at its own position: no trees are
added where none are mapped (README §14). Tree rows (natural=tree_row) aren't
fetched: they say trees stand along a line, not where each one is.

Layout: <cache_dir>/trees/<YYYYMMDDTHHMMSSZ>/trees.json plus manifest.json (last).
"""

from __future__ import annotations

import json
import os
import time
import urllib.request
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path

from ingestion.config import BENGALURU_BBOX, CACHE_DIR, BBox
from ingestion.sources.osm import DEFAULT_ENDPOINT, QUERY_TIMEOUT_S, post_query


def build_query(bbox: BBox = BENGALURU_BBOX) -> str:
    bbox_ql = f"{bbox.south},{bbox.west},{bbox.north},{bbox.east}"
    return (
        f'[out:json][timeout:{QUERY_TIMEOUT_S}][bbox:{bbox_ql}];\nnode["natural"="tree"];\nout;\n'
    )


def fetch(
    *,
    cache_dir: Path = CACHE_DIR,
    endpoint: str | None = None,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
    urlopen: Callable = urllib.request.urlopen,
    sleep: Callable[[float], None] = time.sleep,
    log: Callable[[str], None] = print,
) -> Path:
    endpoint = endpoint or os.environ.get("OVERPASS_URL", DEFAULT_ENDPOINT)
    started = now()
    run_dir = cache_dir / "trees" / started.strftime("%Y%m%dT%H%M%SZ")
    run_dir.mkdir(parents=True, exist_ok=False)
    log(f"Fetching trees from {endpoint} into {run_dir}")
    query = build_query()
    body, data = post_query(query, endpoint=endpoint, urlopen=urlopen, sleep=sleep, log=log)
    (run_dir / "trees.json").write_bytes(body)
    manifest = {
        "source": "osm_trees",
        "endpoint": endpoint,
        "fetched_at": started.isoformat(),
        "finished_at": now().isoformat(),
        "osm_data_as_of": data.get("osm3s", {}).get("timestamp_osm_base"),
        "query": query,
        "elements": len(data["elements"]),
    }
    (run_dir / "manifest.json").write_text(json.dumps(manifest, indent=2))
    log(f"  {len(data['elements'])} trees. Manifest: {run_dir / 'manifest.json'}")
    return run_dir


def latest_complete_run(cache_dir: Path = CACHE_DIR) -> Path:
    runs = sorted(p.parent for p in (cache_dir / "trees").glob("*/manifest.json"))
    if not runs:
        raise FileNotFoundError(
            f"No complete trees run in {cache_dir / 'trees'}. "
            "Run: uv run --project ingestion python -m ingestion.fetch trees"
        )
    return runs[-1]


def read_run(run_dir: Path) -> list[dict]:
    return json.loads((run_dir / "trees.json").read_text())["elements"]
