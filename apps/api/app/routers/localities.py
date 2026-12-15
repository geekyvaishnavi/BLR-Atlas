"""Neighbourhoods (PRODUCT.md §5.6). Areas are written by ingestion (README §11).

A place belongs to a locality when places.locality equals the locality's name.
"""

import json
from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from geoalchemy2 import Geometry
from sqlalchemy import cast, func, select
from sqlalchemy.orm import Session, selectinload

from app.catalog import CATEGORY_LABELS
from app.db import get_session
from app.images import image_out
from app.models import Locality, Place
from app.schemas import CategoryCount, LocalityDetail, LocalitySummary, MultiPolygonGeometry

router = APIRouter(prefix="/localities", tags=["localities"])

# ~1 m at Bengaluru's latitude: plenty for drawing an outline.
GEOJSON_DECIMALS = 5


@router.get("", response_model=list[LocalitySummary])
def list_localities(session: Annotated[Session, Depends(get_session)]) -> list[LocalitySummary]:
    place_count = (
        select(func.count()).where(Place.locality == Locality.name).correlate(Locality)
    ).scalar_subquery()
    rows = session.execute(
        select(
            Locality.slug,
            Locality.name,
            Locality.area_kind,
            place_count.label("place_count"),
        ).order_by(Locality.name)
    )
    return [LocalitySummary(**row._mapping) for row in rows]


@router.get("/{slug}", response_model=LocalityDetail)
def get_locality(slug: str, session: Annotated[Session, Depends(get_session)]) -> LocalityDetail:
    area = cast(Locality.boundary_geometry, Geometry)
    centre = cast(Locality.centre, Geometry)
    row = session.execute(
        select(
            Locality,
            func.ST_AsGeoJSON(area, GEOJSON_DECIMALS).label("area"),
            func.ST_XMin(area).label("west"),
            func.ST_YMin(area).label("south"),
            func.ST_XMax(area).label("east"),
            func.ST_YMax(area).label("north"),
            func.ST_X(centre).label("lon"),
            func.ST_Y(centre).label("lat"),
        )
        .where(Locality.slug == slug)
        .options(selectinload(Locality.images))
    ).one_or_none()
    if row is None:
        raise HTTPException(404, "Locality not found")
    locality: Locality = row.Locality

    counts = session.execute(
        select(Place.category, func.count())
        .where(Place.locality == locality.name)
        .group_by(Place.category)
        .order_by(func.count().desc(), Place.category)
    ).all()
    return LocalityDetail(
        slug=locality.slug,
        name=locality.name,
        area_kind=locality.area_kind,
        area=MultiPolygonGeometry(**json.loads(row.area)),
        bbox=(row.west, row.south, row.east, row.north),
        centre=(row.lon, row.lat),
        centre_label=locality.centre_label,
        radius_m=locality.radius_m,
        source=locality.source,
        source_id=locality.source_id,
        source_url=locality.source_url,
        licence=locality.licence,
        attribution=locality.attribution,
        last_updated=locality.last_updated,
        place_count=sum(n for _, n in counts),
        category_counts=[
            CategoryCount(category=c, label=CATEGORY_LABELS[c], count=n) for c, n in counts
        ],
        images=[image_out(i) for i in locality.images],
    )
