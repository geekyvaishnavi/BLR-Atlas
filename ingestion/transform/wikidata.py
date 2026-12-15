"""Reading Wikidata entities, for the photo and Wikipedia transforms."""

from __future__ import annotations

from collections.abc import Mapping


def coordinates(entity: Mapping) -> tuple[float, float] | None:
    """The item's preferred (else first non-deprecated) P625 as (longitude, latitude)."""
    claims = [c for c in entity.get("claims", {}).get("P625", []) if c.get("rank") != "deprecated"]
    claims.sort(key=lambda c: c.get("rank") != "preferred")
    for claim in claims:
        value = claim.get("mainsnak", {}).get("datavalue", {}).get("value", {})
        lat, lon = value.get("latitude"), value.get("longitude")
        if isinstance(lat, (int, float)) and isinstance(lon, (int, float)):
            return float(lon), float(lat)
    return None
