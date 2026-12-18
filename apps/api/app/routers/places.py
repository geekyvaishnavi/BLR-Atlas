"""Map points and place details."""

import time
from datetime import datetime
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query, Request
from fastapi.responses import Response
from geoalchemy2 import Geography
from pydantic_core import to_json
from sqlalchemy import and_, cast, exists, func, select, true
from sqlalchemy.orm import Session, joinedload

from app.catalog import CATEGORY_LABELS, CUISINE_AMENITY, FILTERS_BY_KEY
from app.db import get_session
from app.images import image_out
from app.models import CATEGORY_IDS, Locality, Place, PlaceAmenity, PlaceSummary
from app.opening_hours import is_open, now, parse
from app.params import csv_list, parse_bbox, parse_point
from app.responses import JSON, Body, point
from app.schemas import HoursInterval, PlaceDetail, PlaceFeatureCollection, Summary

router = APIRouter(prefix="/places", tags=["places"])

DEFAULT_LIMIT = 2000
# Enough for the whole city at once (about 11k places, with room to grow), so
# the map never silently drops places when zoomed out.
MAX_LIMIT = 25000
MAX_RADIUS_M = 50_000

# Finished /places responses, by their parameters. The data only changes when
# it's re-imported, and building the whole city's points takes seconds on a
# small server, so a repeat request is answered from here. "Open now" changes
# with the clock and is never cached. A re-import shows up within CACHE_SECONDS.
CACHE_SECONDS = 600
_CACHE_MAX_ENTRIES = 256
_cache: dict[tuple, tuple[float, Body]] = {}
CACHE_HEADERS = {"Cache-Control": f"public, max-age={CACHE_SECONDS}"}


def _cached(key: tuple) -> Body | None:
    hit = _cache.get(key)
    if hit is None or time.monotonic() - hit[0] > CACHE_SECONDS:
        return None
    return hit[1]


def _store(key: tuple, body: Body) -> None:
    if len(_cache) >= _CACHE_MAX_ENTRIES:
        _cache.clear()
    _cache[key] = (time.monotonic(), body)


def _has_amenity(amenity: str, values: tuple[str, ...] | list[str]):
    return exists().where(
        PlaceAmenity.place_id == Place.id,
        PlaceAmenity.amenity == amenity,
        PlaceAmenity.value.in_(values),
    )


@router.get("", response_model=PlaceFeatureCollection)
def list_places(
    request: Request,
    session: Annotated[Session, Depends(get_session)],
    at: Annotated[datetime, Depends(now)],
    bbox: Annotated[
        str | None, Query(description="west,south,east,north", examples=["77.55,12.9,77.65,13.0"])
    ] = None,
    categories: Annotated[str | None, Query(description="Comma-separated category ids")] = None,
    locality: Annotated[str | None, Query(description="Locality slug")] = None,
    amenities: Annotated[
        str | None,
        Query(description="Comma-separated filter keys from /meta/filters; all must match"),
    ] = None,
    cuisine: Annotated[
        str | None, Query(description="Comma-separated cuisine values; any may match")
    ] = None,
    near: Annotated[
        str | None,
        Query(description="longitude,latitude; with `radius`, only places within it"),
    ] = None,
    radius: Annotated[
        float | None, Query(gt=0, le=MAX_RADIUS_M, description="Metres from `near`")
    ] = None,
    open_now: Annotated[
        bool,
        Query(
            description="Only places open now, by their OSM opening_hours (Bengaluru time). "
            "Places without opening hours, or with hours we can't read, are left out."
        ),
    ] = False,
    limit: Annotated[int, Query(ge=1, le=MAX_LIMIT)] = DEFAULT_LIMIT,
) -> Response:
    """Places as GeoJSON points with minimal properties, for the map."""
    key = (bbox, categories, locality, amenities, cuisine, near, radius, limit)
    if not open_now and (cached := _cached(key)) is not None:
        return cached.response(request, CACHE_HEADERS)
    conditions = []
    if bbox is not None:
        # Plain comparisons on the columns location_geometry is computed from:
        # the same places as ST_Intersects on the geography, many times faster.
        box = parse_bbox(bbox)
        conditions.append(Place.longitude.between(box.west, box.east))
        conditions.append(Place.latitude.between(box.south, box.north))
    if category_ids := csv_list(categories, name="categories", allowed=CATEGORY_IDS):
        conditions.append(Place.category.in_(category_ids))
    if locality is not None:
        name = session.scalar(select(Locality.name).where(Locality.slug == locality))
        if name is None:
            raise HTTPException(404, f"Unknown locality: {locality}")
        conditions.append(Place.locality == name)
    for key in csv_list(amenities, name="amenities", allowed=FILTERS_BY_KEY):
        f = FILTERS_BY_KEY[key]
        conditions.append(_has_amenity(f.amenity, f.values))
    if (near is None) != (radius is None):
        raise HTTPException(422, "near and radius must be given together")
    if near is not None and radius is not None:
        lng, lat = parse_point(near)
        centre = cast(func.ST_SetSRID(func.ST_MakePoint(lng, lat), 4326), Geography)
        conditions.append(func.ST_DWithin(Place.location_geometry, centre, radius))
    if cuisines := csv_list(cuisine, name="cuisine"):
        conditions.append(_has_amenity(CUISINE_AMENITY, cuisines))

    query = select(
        Place.id, Place.name, Place.category, Place.longitude, Place.latitude, Place.opening_hours
    ).where(and_(true(), *conditions))
    if open_now:
        # Decided in Python (the same parser as the details). Few places have
        # hours (about 1 in 9), so this reads them all, then applies the limit.
        candidates = session.execute(
            query.where(Place.opening_hours.is_not(None)).order_by(Place.id)
        ).all()
        rows = [
            r for r in candidates if (s := parse(r.opening_hours)) is not None and is_open(s, at)
        ][: limit + 1]
    else:
        rows = session.execute(query.order_by(Place.id).limit(limit + 1)).all()
    # A PlaceFeatureCollection, built as plain data (app/responses.py).
    raw = to_json(
        {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "id": row.id,
                    "geometry": point(row.longitude, row.latitude),
                    "properties": {"id": row.id, "name": row.name, "category": row.category},
                }
                for row in rows[:limit]
            ],
            "truncated": len(rows) > limit,
        }
    )
    if open_now:
        return Response(raw, media_type=JSON)
    body = Body(raw)
    _store(key, body)
    return body.response(request, CACHE_HEADERS)


@router.get("/{place_id}", response_model=PlaceDetail)
def get_place(place_id: int, session: Annotated[Session, Depends(get_session)]) -> PlaceDetail:
    """Everything we know about one place, with its source and attribution."""
    # One query with joins rather than one per relation: each round-trip to the
    # hosted database costs noticeable time. A place has only a few amenities
    # and photos, so the joined rows stay small.
    place = session.scalars(
        select(Place)
        .where(Place.id == place_id)
        .options(
            joinedload(Place.amenities),
            joinedload(Place.images),
            joinedload(Place.summary),
        )
    ).unique().one_or_none()
    if place is None:
        raise HTTPException(404, "Place not found")
    return PlaceDetail(
        id=place.id,
        name=place.name,
        category=place.category,
        category_label=CATEGORY_LABELS[place.category],
        subcategory=place.subcategory,
        description=place.description,
        address=place.address,
        locality=place.locality,
        latitude=place.latitude,
        longitude=place.longitude,
        website=place.website,
        phone=place.phone,
        opening_hours=place.opening_hours,
        weekly_hours=_weekly_hours(place.opening_hours),
        amenities=[
            {"amenity": a.amenity, "value": a.value, "source": a.source, "verified": a.verified}
            for a in sorted(place.amenities, key=lambda a: (a.amenity, a.value))
        ],
        images=[image_out(i) for i in place.images],
        summary=_summary(place.summary),
        source=place.source,
        source_id=place.source_id,
        source_url=place.source_url,
        licence=place.licence,
        attribution=place.attribution,
        last_updated=place.last_updated,
    )


def _weekly_hours(opening_hours: str | None) -> list[HoursInterval] | None:
    schedule = parse(opening_hours)
    if schedule is None:
        return None
    return [HoursInterval(day=i.day, opens=i.opens, closes=i.closes) for i in schedule]


def _summary(row: PlaceSummary | None) -> Summary | None:
    if row is None:
        return None
    return Summary(
        text=row.text,
        source_url=row.source_url,
        licence=row.licence,
        licence_url=row.licence_url,
        attribution=row.attribution,
        source=row.source,
    )
