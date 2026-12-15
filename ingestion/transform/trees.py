"""OSM natural=tree nodes → tree records for the 3D map (README §14).

Pure functions, no network. Only what OSM states is kept; anything missing
or implausible stays null, and the map draws a typical tree for it.

Form (broadleaved, needleleaved or palm): a genus that is wholly palms or
wholly conifers (from `genus`, or the first word of `species`/`taxon`)
decides it; otherwise the `leaf_type` tag. Botany wins because many palms are
tagged leaf_type=broadleaved, though OSM has leaf_type=palm for them (on
2026-12-15, 156 trees of palm genera).
"""

from __future__ import annotations

import re
from collections import Counter
from dataclasses import dataclass, field

from ingestion.config import BENGALURU_BBOX
from ingestion.mapping import ATTRIBUTION, LICENCE, SOURCE

FORMS = ("broadleaved", "needleleaved", "palm")
# Genera of the palm family (Arecaceae) and of conifers planted in Bengaluru.
PALM_GENERA = frozenset(
    {
        "Areca",
        "Bismarckia",
        "Borassus",
        "Caryota",
        "Cocos",
        "Dypsis",
        "Elaeis",
        "Livistona",
        "Phoenix",
        "Ptychosperma",
        "Roystonea",
        "Sabal",
        "Washingtonia",
        "Wodyetia",
    }
)
CONIFER_GENERA = frozenset(
    {"Araucaria", "Cedrus", "Cupressus", "Juniperus", "Pinus", "Platycladus", "Thuja"}
)
MAX_HEIGHT_M = 60  # taller than any tree in the city: a typo, or not metres
MAX_CROWN_M = 40
_METRES = re.compile(r"^\s*(\d+(?:\.\d+)?)\s*(?:m)?\s*$")


class Skip:
    OUTSIDE = "outside_bbox"
    NO_POSITION = "no_position"


@dataclass(frozen=True)
class TreeRecord:
    source_id: str
    latitude: float
    longitude: float
    height_m: float | None
    crown_diameter_m: float | None
    form: str | None
    species: str | None
    source_url: str
    licence: str = LICENCE
    attribution: str = ATTRIBUTION
    source: str = SOURCE


@dataclass
class TreesResult:
    trees: list[TreeRecord] = field(default_factory=list)
    skipped: Counter[str] = field(default_factory=Counter)


def metres(value: str | None, *, low: float, high: float) -> float | None:
    """A length in metres ("18", "2.6 m"), or None if absent, in other units or implausible."""
    match = _METRES.match(value or "")
    if not match:
        return None
    number = float(match.group(1))
    return number if low <= number <= high else None


def _genus(tags: dict[str, str]) -> str | None:
    for key in ("genus", "species", "taxon"):
        words = tags.get(key, "").split()
        if words:
            return words[0].capitalize()
    return None


def form(tags: dict[str, str]) -> str | None:
    genus = _genus(tags)
    if genus in PALM_GENERA:
        return "palm"
    if genus in CONIFER_GENERA:
        return "needleleaved"
    leaf_type = tags.get("leaf_type", "").strip().lower()
    return leaf_type if leaf_type in FORMS else None


def species(tags: dict[str, str]) -> str | None:
    value = (tags.get("species") or tags.get("taxon") or "").strip()
    return value[:100] or None


def transform_elements(elements: list[dict]) -> TreesResult:
    result = TreesResult()
    seen: set[str] = set()
    bbox = BENGALURU_BBOX
    for element in elements:
        if element.get("type") != "node":
            continue
        source_id = f"node/{element['id']}"
        if source_id in seen:
            continue
        seen.add(source_id)
        lat, lon = element.get("lat"), element.get("lon")
        if not isinstance(lat, (int, float)) or not isinstance(lon, (int, float)):
            result.skipped[Skip.NO_POSITION] += 1
            continue
        if not (bbox.south <= lat <= bbox.north and bbox.west <= lon <= bbox.east):
            result.skipped[Skip.OUTSIDE] += 1
            continue
        tags = element.get("tags", {})
        result.trees.append(
            TreeRecord(
                source_id=source_id,
                latitude=float(lat),
                longitude=float(lon),
                height_m=metres(tags.get("height"), low=1, high=MAX_HEIGHT_M),
                crown_diameter_m=metres(tags.get("diameter_crown"), low=0.5, high=MAX_CROWN_M),
                form=form(tags),
                species=species(tags),
                source_url=f"https://www.openstreetmap.org/{source_id}",
            )
        )
    return result
