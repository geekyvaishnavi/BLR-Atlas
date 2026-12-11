"""Parsing for comma-separated query parameters. Bad input is a 422, not a guess."""

from collections.abc import Collection

from fastapi import HTTPException

from app.geo import BBox


def csv_list(raw: str | None, *, name: str, allowed: Collection[str] | None = None) -> list[str]:
    """`a,b,,c` → ["a", "b", "c"] (order kept, duplicates removed)."""
    if raw is None:
        return []
    items = list(dict.fromkeys(part.strip() for part in raw.split(",") if part.strip()))
    if allowed is not None:
        unknown = [item for item in items if item not in allowed]
        if unknown:
            raise HTTPException(
                422, f"Unknown {name}: {', '.join(unknown)}. Allowed: {', '.join(allowed)}"
            )
    return items


def parse_bbox(raw: str) -> BBox:
    """`west,south,east,north` in degrees."""
    parts = raw.split(",")
    try:
        west, south, east, north = (float(p) for p in parts)
    except ValueError:
        raise HTTPException(422, "bbox must be four numbers: west,south,east,north") from None
    if not (-180 <= west < east <= 180 and -90 <= south < north <= 90):
        raise HTTPException(422, "bbox must satisfy west < east and south < north, in degrees")
    return BBox(west=west, south=south, east=east, north=north)


def parse_point(raw: str) -> tuple[float, float]:
    """`longitude,latitude` in degrees."""
    try:
        lng, lat = (float(p) for p in raw.split(","))
    except ValueError:
        raise HTTPException(422, "near must be two numbers: longitude,latitude") from None
    if not (-180 <= lng <= 180 and -90 <= lat <= 90):
        raise HTTPException(422, "near must be longitude,latitude in degrees")
    return lng, lat
