"""Map points and place details."""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException, Query
from geoalchemy2 import Geography
from sqlalchemy import and_, cast, exists, func, select, true
from sqlalchemy.orm import Session, selectinload

from app.catalog import CATEGORY_LABELS, CUISINE_AMENITY, FILTERS_BY_KEY
from app.db import get_session
from app.models import CATEGORY_IDS, Locality, Place, PlaceAmenity
from app.params import csv_list, parse_bbox, parse_point
from app.schemas import (
    PlaceDetail,
    PlaceFeature,
    PlaceFeatureCollection,
    PlaceFeatureProperties,
    PointGeometry,
)

router = APIRouter(prefix="/places", tags=["places"])

DEFAULT_LIMIT = 2000
# Enough for the whole city at once (about 11k places, with room to grow), so
# the map never silently drops places when zoomed out.
MAX_LIMIT = 25000
MAX_RADIUS_M = 50_000


def _has_amenity(amenity: str, values: tuple[str, ...] | list[str]):
    return exists().where(
        PlaceAmenity.place_id == Place.id,
        PlaceAmenity.amenity == amenity,
        PlaceAmenity.value.in_(values),
    )


@router.get("", response_model=PlaceFeatureCollection)
def list_places(
    session: Annotated[Session, Depends(get_session)],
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
    limit: Annotated[int, Query(ge=1, le=MAX_LIMIT)] = DEFAULT_LIMIT,
) -> PlaceFeatureCollection:
    """Places as GeoJSON points with minimal properties, for the map."""
    conditions = []
    if bbox is not None:
        box = parse_bbox(bbox)
        envelope = func.ST_MakeEnvelope(box.west, box.south, box.east, box.north, 4326)
        conditions.append(func.ST_Intersects(Place.location_geometry, cast(envelope, Geography)))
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

    rows = session.execute(
        select(Place.id, Place.name, Place.category, Place.longitude, Place.latitude)
        .where(and_(true(), *conditions))
        .order_by(Place.id)
        .limit(limit + 1)
    ).all()
    truncated = len(rows) > limit
    return PlaceFeatureCollection(
        features=[
            PlaceFeature(
                id=row.id,
                geometry=PointGeometry(coordinates=(row.longitude, row.latitude)),
                properties=PlaceFeatureProperties(id=row.id, name=row.name, category=row.category),
            )
            for row in rows[:limit]
        ],
        truncated=truncated,
    )


@router.get("/{place_id}", response_model=PlaceDetail)
def get_place(place_id: int, session: Annotated[Session, Depends(get_session)]) -> PlaceDetail:
    """Everything we know about one place, with its source and attribution."""
    place = session.scalar(
        select(Place)
        .where(Place.id == place_id)
        .options(selectinload(Place.amenities), selectinload(Place.images))
    )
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
        amenities=[
            {"amenity": a.amenity, "value": a.value, "source": a.source, "verified": a.verified}
            for a in sorted(place.amenities, key=lambda a: (a.amenity, a.value))
        ],
        images=[
            {
                "image_url": i.image_url,
                "attribution": i.attribution,
                "licence": i.licence,
                "source": i.source,
            }
            for i in place.images
        ],
        source=place.source,
        source_id=place.source_id,
        source_url=place.source_url,
        licence=place.licence,
        attribution=place.attribution,
        last_updated=place.last_updated,
    )
