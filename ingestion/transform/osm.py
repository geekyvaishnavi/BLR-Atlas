"""Raw OSM elements → place records with amenities (ingestion/README.md §3–§6).

Pure functions: no network, no database. Nothing is guessed: a field the OSM
tags don't state stays None, and the UI hides it.
"""

from __future__ import annotations

import json
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass, field
from datetime import datetime
from enum import StrEnum
from pathlib import Path

from ingestion.config import BENGALURU_BBOX, CACHE_DIR, BBox
from ingestion.mapping import AMENITY_RULES, ATTRIBUTION, LICENCE, SOURCE, categorise

# README §3: addr:full wins; otherwise these parts, in this order.
ADDRESS_PARTS = (
    "addr:housenumber",
    "addr:housename",
    "addr:street",
    "addr:suburb",
    "addr:city",
    "addr:postcode",
)


@dataclass(frozen=True)
class AmenityRecord:
    amenity: str
    value: str
    source: str = SOURCE
    verified: bool = False  # README Q7: OSM data is sourced, not verified by us


@dataclass(frozen=True)
class PlaceRecord:
    source: str
    source_id: str
    source_url: str
    licence: str
    attribution: str
    name: str
    category: str
    subcategory: str | None
    description: str | None
    address: str | None
    locality: str | None  # always None here; Phase 9 assigns it spatially
    latitude: float
    longitude: float
    website: str | None
    phone: str | None
    opening_hours: str | None
    last_updated: datetime
    amenities: tuple[AmenityRecord, ...] = ()


class Skip(StrEnum):
    NO_CATEGORY = "no_category"
    NO_NAME = "no_name"
    NO_COORDINATES = "no_coordinates"
    OUTSIDE_BBOX = "outside_bbox"


def _text(tags: dict[str, str], *keys: str) -> str | None:
    """The first non-blank value among keys, stripped; else None."""
    for key in keys:
        value = (tags.get(key) or "").strip()
        if value:
            return value
    return None


def _address(tags: dict[str, str]) -> str | None:
    full = _text(tags, "addr:full")
    if full:
        return full
    parts = [part for key in ADDRESS_PARTS if (part := _text(tags, key))]
    return ", ".join(parts) or None


def _coordinates(element: dict) -> tuple[float, float] | None:
    """Node: its own position. Way/relation: Overpass `out center`."""
    point = element if element.get("type") == "node" else element.get("center", {})
    lat, lon = point.get("lat"), point.get("lon")
    if lat is None or lon is None:
        return None
    return float(lat), float(lon)


def _inside(lat: float, lon: float, bbox: BBox) -> bool:
    return bbox.south <= lat <= bbox.north and bbox.west <= lon <= bbox.east


def amenities_for(tags: dict[str, str], category: str) -> tuple[AmenityRecord, ...]:
    """Amenities stated by the element's own tags, for its category (README §5).

    Values are kept as OSM wrote them (only whitespace trimmed); multi-value
    tags are split on ";" into one record per distinct value (README Q8).
    """
    records: list[AmenityRecord] = []
    for rule in AMENITY_RULES:
        if rule.categories is not None and category not in rule.categories:
            continue
        raw = _text(tags, rule.tag)
        if raw is None:
            continue
        values = [v.strip() for v in raw.split(";")] if rule.multi_value else [raw]
        for value in dict.fromkeys(v for v in values if v):
            records.append(AmenityRecord(rule.amenity, value))
    return tuple(records)


def source_id(element: dict) -> str:
    return f"{element['type']}/{element['id']}"


def transform_element(
    element: dict, *, imported_at: datetime, bbox: BBox = BENGALURU_BBOX
) -> PlaceRecord | Skip:
    """One raw Overpass element → a PlaceRecord, or the reason it was skipped."""
    tags: dict[str, str] = element.get("tags", {})

    matched = categorise(tags)
    if matched is None:
        return Skip.NO_CATEGORY
    category, subcategory = matched

    name = _text(tags, "name", "name:en")
    if name is None:
        return Skip.NO_NAME

    coordinates = _coordinates(element)
    if coordinates is None:
        return Skip.NO_COORDINATES
    lat, lon = coordinates
    if not _inside(lat, lon, bbox):
        return Skip.OUTSIDE_BBOX

    sid = source_id(element)
    return PlaceRecord(
        source=SOURCE,
        source_id=sid,
        source_url=f"https://www.openstreetmap.org/{sid}",
        licence=LICENCE,
        attribution=ATTRIBUTION,
        name=name,
        category=category,
        subcategory=subcategory,
        description=_text(tags, "description"),
        address=_address(tags),
        locality=None,
        latitude=lat,
        longitude=lon,
        website=_text(tags, "website", "contact:website"),
        phone=_text(tags, "phone", "contact:phone"),
        opening_hours=_text(tags, "opening_hours"),
        last_updated=imported_at,
        amenities=amenities_for(tags, category),
    )


@dataclass
class TransformResult:
    places: list[PlaceRecord] = field(default_factory=list)
    skipped: Counter[Skip] = field(default_factory=Counter)
    elements_read: int = 0  # including repeats across category files
    duplicates: int = 0  # elements already seen in an earlier category file


def transform_elements(
    elements: Iterable[dict], *, imported_at: datetime, bbox: BBox = BENGALURU_BBOX
) -> TransformResult:
    """Transform elements, keeping the first copy of each (type, id).

    The same element can be in several category files; its category comes from
    the precedence rules, not from which file it was found in.
    """
    result = TransformResult()
    seen: set[str] = set()
    for element in elements:
        result.elements_read += 1
        sid = source_id(element)
        if sid in seen:
            result.duplicates += 1
            continue
        seen.add(sid)
        outcome = transform_element(element, imported_at=imported_at, bbox=bbox)
        if isinstance(outcome, Skip):
            result.skipped[outcome] += 1
        else:
            result.places.append(outcome)
    return result


def latest_complete_run(cache_dir: Path = CACHE_DIR) -> Path:
    """The newest ingestion/.cache/osm/<timestamp>/ folder that has a manifest."""
    runs = sorted(p.parent for p in (cache_dir / "osm").glob("*/manifest.json"))
    if not runs:
        raise FileNotFoundError(
            f"No complete OSM run in {cache_dir / 'osm'}. "
            "Run: uv run --project ingestion python -m ingestion.fetch osm"
        )
    return runs[-1]


def read_run(run_dir: Path) -> tuple[dict, list[dict]]:
    """The run's manifest and all elements from its category files, in manifest order."""
    manifest = json.loads((run_dir / "manifest.json").read_text())
    elements: list[dict] = []
    for entry in manifest["categories"]:
        elements.extend(json.loads((run_dir / entry["file"]).read_text())["elements"])
    return manifest, elements
