"""Fetch the OSM elements behind each locality (ingestion/localities.py).

Uses the main OSM API (a handful of reads by ID) rather than Overpass: it
returns one exact element per request and doesn't queue. Requests are
sequential with a pause, identify the client, and back off on 429/5xx
(https://operations.osmfoundation.org/policies/api/).

Layout: <cache_dir>/localities/<YYYYMMDDTHHMMSSZ>/
    node-<id>.json, relation-<id>-full.json, manifest.json (written last).
"""

from __future__ import annotations

import json
import time
import urllib.error
import urllib.request
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path

from ingestion.config import CACHE_DIR
from ingestion.localities import LOCALITIES, LocalityConfig
from ingestion.sources.osm import RETRYABLE_STATUS, USER_AGENT

API_BASE = "https://api.openstreetmap.org/api/0.6"
MAX_ATTEMPTS = 4
PAUSE_BETWEEN_REQUESTS_S = 1.0
HTTP_TIMEOUT_S = 60


class OsmApiError(RuntimeError):
    """A request failed and retrying won't help, or retries ran out."""


def node_file(node_id: int) -> str:
    return f"node-{node_id}.json"


def relation_file(relation_id: int) -> str:
    return f"relation-{relation_id}-full.json"


def requests_for(locality: LocalityConfig) -> list[tuple[str, str]]:
    """(cache file name, API path) pairs this locality needs."""
    wanted = [(node_file(locality.centre_node), f"/node/{locality.centre_node}.json")]
    if locality.boundary_relation is not None:
        wanted.append(
            (
                relation_file(locality.boundary_relation),
                f"/relation/{locality.boundary_relation}/full.json",
            )
        )
    return wanted


def get(
    path: str,
    *,
    urlopen: Callable = urllib.request.urlopen,
    sleep: Callable[[float], None] = time.sleep,
    log: Callable[[str], None] = print,
) -> bytes:
    request = urllib.request.Request(API_BASE + path, headers={"User-Agent": USER_AGENT})
    for attempt in range(1, MAX_ATTEMPTS + 1):
        try:
            with urlopen(request, timeout=HTTP_TIMEOUT_S) as response:
                body = response.read()
            json.loads(body)  # must be JSON
            return body
        except urllib.error.HTTPError as exc:
            if exc.code not in RETRYABLE_STATUS:
                raise OsmApiError(f"{path}: HTTP {exc.code} (not retried)") from exc
            reason = f"HTTP {exc.code}"
        except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
            reason = f"{type(exc).__name__}: {exc}"
        if attempt == MAX_ATTEMPTS:
            raise OsmApiError(f"{path}: giving up after {attempt} attempts ({reason})")
        delay = 5 * 2 ** (attempt - 1)
        log(f"  {path}: {reason}; retrying in {delay}s")
        sleep(delay)
    raise AssertionError("unreachable")


def fetch(
    *,
    cache_dir: Path = CACHE_DIR,
    now: Callable[[], datetime] = lambda: datetime.now(UTC),
    urlopen: Callable = urllib.request.urlopen,
    sleep: Callable[[float], None] = time.sleep,
    log: Callable[[str], None] = print,
) -> Path:
    started = now()
    run_dir = cache_dir / "localities" / started.strftime("%Y%m%dT%H%M%SZ")
    run_dir.mkdir(parents=True, exist_ok=False)
    log(f"Fetching {len(LOCALITIES)} localities from {API_BASE} into {run_dir}")

    files: dict[str, str] = {}
    for locality in LOCALITIES:
        for name, path in requests_for(locality):
            if name in files:
                continue
            if files:
                sleep(PAUSE_BETWEEN_REQUESTS_S)
            log(f"- {locality.slug}: {path}")
            body = get(path, urlopen=urlopen, sleep=sleep, log=log)
            tmp = run_dir / (name + ".tmp")
            tmp.write_bytes(body)
            tmp.replace(run_dir / name)
            files[name] = path

    manifest = {
        "source": "osm",
        "endpoint": API_BASE,
        "fetched_at": started.isoformat(),
        "finished_at": now().isoformat(),
        "files": files,
    }
    (run_dir / "manifest.json").write_text(json.dumps(manifest, indent=2))
    log(f"Done. Manifest: {run_dir / 'manifest.json'}")
    return run_dir


def latest_complete_run(cache_dir: Path = CACHE_DIR) -> Path:
    runs = sorted(p.parent for p in (cache_dir / "localities").glob("*/manifest.json"))
    if not runs:
        raise FileNotFoundError(
            f"No complete localities run in {cache_dir / 'localities'}. "
            "Run: uv run --project ingestion python -m ingestion.fetch localities"
        )
    return runs[-1]
