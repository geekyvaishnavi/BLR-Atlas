"""Cached OSM elements → locality records (pure functions, no I/O but reading files).

An approximate locality is a centre point plus a radius; the loader turns that
into a circle in PostGIS. A boundary locality's outline is assembled here from
its relation's `outer` ways. Nothing is guessed: if the OSM data doesn't match
what ingestion/localities.py expects, this raises instead.
"""

from __future__ import annotations

import json
from collections.abc import Iterable, Mapping, Sequence
from dataclasses import dataclass
from pathlib import Path

from ingestion.localities import LOCALITIES, LocalityConfig
from ingestion.sources.osm_localities import node_file, relation_file

OSM_LICENCE = "ODbL-1.0"
OSM_ATTRIBUTION = "© OpenStreetMap contributors"

Ring = tuple[tuple[float, float], ...]  # closed: first point == last point, (lon, lat)


class LocalityDataError(ValueError):
    """The OSM data no longer matches the locality config; review before loading."""


@dataclass(frozen=True)
class LocalityRecord:
    slug: str
    name: str
    source: str
    source_id: str  # the element the *area* comes from
    source_url: str
    licence: str
    attribution: str
    area_kind: str  # "boundary" or "approximate"
    centre_longitude: float
    centre_latitude: float
    centre_label: str | None
    radius_m: int | None  # approximate only
    outer_rings: tuple[Ring, ...] | None  # boundary only

    def boundary_wkt(self) -> str | None:
        if self.outer_rings is None:
            return None
        polygons = ", ".join(
            "((" + ", ".join(f"{lon} {lat}" for lon, lat in ring) + "))"
            for ring in self.outer_rings
        )
        return f"MULTIPOLYGON({polygons})"


def _single(elements: Iterable[Mapping], kind: str, element_id: int) -> Mapping:
    matches = [e for e in elements if e["type"] == kind and e["id"] == element_id]
    if len(matches) != 1:
        raise LocalityDataError(f"{kind}/{element_id} not found in the OSM response")
    return matches[0]


def join_rings(ways: Sequence[Sequence[int]]) -> list[list[int]]:
    """Join ways (lists of node IDs) end to end into closed rings.

    Ways may run in either direction. Raises if any ring can't be closed.
    """
    remaining = [list(w) for w in ways if w]
    rings: list[list[int]] = []
    while remaining:
        ring = remaining.pop(0)
        while ring[0] != ring[-1]:
            for i, way in enumerate(remaining):
                if way[0] == ring[-1]:
                    ring.extend(way[1:])
                elif way[-1] == ring[-1]:
                    ring.extend(reversed(way[:-1]))
                else:
                    continue
                del remaining[i]
                break
            else:
                raise LocalityDataError(f"outline doesn't close (open at node {ring[-1]})")
        if len(ring) < 4:
            raise LocalityDataError("outline ring has fewer than 3 distinct points")
        rings.append(ring)
    return rings


def outer_rings(elements: Sequence[Mapping], relation_id: int) -> tuple[Ring, ...]:
    """The relation's outline as closed (lon, lat) rings, from a /relation/<id>/full response."""
    relation = _single(elements, "relation", relation_id)
    members = relation.get("members", [])
    if any(m["type"] == "way" and m.get("role") == "inner" for m in members):
        # Holes aren't needed by any locality yet; don't silently drop them.
        raise LocalityDataError(f"relation/{relation_id} has inner ways; holes aren't supported")
    way_ids = [m["ref"] for m in members if m["type"] == "way" and m.get("role") == "outer"]
    if not way_ids:
        raise LocalityDataError(f"relation/{relation_id} has no outer ways")
    nodes = {e["id"]: (e["lon"], e["lat"]) for e in elements if e["type"] == "node"}
    ways = [_single(elements, "way", way_id)["nodes"] for way_id in way_ids]
    try:
        return tuple(tuple(nodes[n] for n in ring) for ring in join_rings(ways))
    except KeyError as exc:
        raise LocalityDataError(f"relation/{relation_id}: node {exc} missing") from exc


def to_record(config: LocalityConfig, responses: Mapping[str, Mapping]) -> LocalityRecord:
    """Build one locality from the cached API responses, keyed by cache file name."""
    node = _single(responses[node_file(config.centre_node)]["elements"], "node", config.centre_node)
    found_name = node.get("tags", {}).get("name")
    if found_name != config.osm_name:
        raise LocalityDataError(
            f"{config.slug}: node/{config.centre_node} is now named {found_name!r},"
            f" expected {config.osm_name!r}. Review ingestion/localities.py."
        )

    if config.boundary_relation is not None:
        rings = outer_rings(
            responses[relation_file(config.boundary_relation)]["elements"],
            config.boundary_relation,
        )
        area_kind, source_id = "boundary", f"relation/{config.boundary_relation}"
    else:
        rings = None
        area_kind, source_id = "approximate", f"node/{config.centre_node}"

    return LocalityRecord(
        slug=config.slug,
        name=config.name,
        source="osm",
        source_id=source_id,
        source_url=f"https://www.openstreetmap.org/{source_id}",
        licence=OSM_LICENCE,
        attribution=OSM_ATTRIBUTION,
        area_kind=area_kind,
        centre_longitude=node["lon"],
        centre_latitude=node["lat"],
        centre_label=config.centre_label,
        radius_m=config.radius_m,
        outer_rings=rings,
    )


def read_run(run_dir: Path) -> dict[str, dict]:
    manifest = json.loads((run_dir / "manifest.json").read_text())
    return {name: json.loads((run_dir / name).read_text()) for name in manifest["files"]}


def transform_run(
    responses: Mapping[str, Mapping], localities: Sequence[LocalityConfig] = LOCALITIES
) -> list[LocalityRecord]:
    return [to_record(config, responses) for config in localities]
