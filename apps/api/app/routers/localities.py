"""Neighbourhoods. Boundaries and place.locality are filled in Phase 9.

A place belongs to a locality when places.locality equals the locality's name.
"""

from typing import Annotated

from fastapi import APIRouter, Depends, HTTPException
from geoalchemy2 import Geometry
from sqlalchemy import cast, func, select
from sqlalchemy.orm import Session

from app.catalog import CATEGORY_LABELS
from app.db import get_session
from app.models import Locality, Place
from app.schemas import CategoryCount, LocalityDetail, LocalitySummary

router = APIRouter(prefix="/localities", tags=["localities"])


@router.get("", response_model=list[LocalitySummary])
def list_localities(session: Annotated[Session, Depends(get_session)]) -> list[LocalitySummary]:
    place_count = (
        select(func.count()).where(Place.locality == Locality.name).correlate(Locality)
    ).scalar_subquery()
    rows = session.execute(
        select(
            Locality.slug,
            Locality.name,
            Locality.boundary_geometry.is_not(None).label("has_boundary"),
            place_count.label("place_count"),
        ).order_by(Locality.name)
    )
    return [LocalitySummary(**row._mapping) for row in rows]


@router.get("/{slug}", response_model=LocalityDetail)
def get_locality(slug: str, session: Annotated[Session, Depends(get_session)]) -> LocalityDetail:
    locality = session.scalar(select(Locality).where(Locality.slug == slug))
    if locality is None:
        raise HTTPException(404, "Locality not found")

    bbox = None
    if locality.boundary_geometry is not None:
        geom = cast(Locality.boundary_geometry, Geometry)
        row = session.execute(
            select(
                func.ST_XMin(geom), func.ST_YMin(geom), func.ST_XMax(geom), func.ST_YMax(geom)
            ).where(Locality.id == locality.id)
        ).one()
        bbox = tuple(row)

    counts = session.execute(
        select(Place.category, func.count())
        .where(Place.locality == locality.name)
        .group_by(Place.category)
        .order_by(func.count().desc(), Place.category)
    ).all()
    return LocalityDetail(
        slug=locality.slug,
        name=locality.name,
        source=locality.source,
        bbox=bbox,
        place_count=sum(n for _, n in counts),
        category_counts=[
            CategoryCount(category=c, label=CATEGORY_LABELS[c], count=n) for c, n in counts
        ],
    )
