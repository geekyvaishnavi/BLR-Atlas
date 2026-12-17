"""What the data supports: available filters, sources and licences."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.catalog import AMENITY_FILTERS, CUISINE_AMENITY, CUISINE_CATEGORIES
from app.db import get_session
from app.models import CATEGORY_IDS, DataImport, Place, PlaceAmenity
from app.params import csv_list
from app.schemas import AvailableFilters, CuisineOption, FilterOption, ImportInfo, SourceInfo

router = APIRouter(prefix="/meta", tags=["meta"])


def _count_places(session: Session, checks: list[tuple[list[str], str, tuple[str, ...]]]):
    """Places matching each (categories, amenity, values), all in one query.

    One round-trip instead of one per filter: the hosted database is far
    enough away that each trip costs noticeable time.
    """
    if not checks:
        return []
    counts = [
        func.count(func.distinct(Place.id)).filter(
            Place.category.in_(categories),
            PlaceAmenity.amenity == amenity,
            PlaceAmenity.value.in_(values),
        )
        for categories, amenity, values in checks
    ]
    return list(
        session.execute(
            select(*counts).select_from(Place).join(PlaceAmenity, PlaceAmenity.place_id == Place.id)
        ).one()
    )


@router.get("/filters", response_model=AvailableFilters)
def available_filters(
    session: Annotated[Session, Depends(get_session)],
    categories: Annotated[
        str | None, Query(description="Comma-separated category ids; default: all")
    ] = None,
    cuisine_limit: Annotated[int, Query(ge=0, le=200)] = 30,
) -> AvailableFilters:
    """Filters that apply to these categories and match at least one place.

    PRODUCT.md §5.4: only display filters supported by available data.
    """
    selected = csv_list(categories, name="categories", allowed=CATEGORY_IDS) or list(CATEGORY_IDS)

    offered = []
    for f in AMENITY_FILTERS:
        applicable = [c for c in selected if c in f.categories]
        if applicable:
            offered.append((f, applicable))
    counts = _count_places(session, [(a, f.amenity, f.values) for f, a in offered])

    filters = []
    for (f, applicable), count in zip(offered, counts, strict=True):
        if count:
            filters.append(
                FilterOption(key=f.key, label=f.label, categories=applicable, count=count)
            )

    cuisines: list[CuisineOption] = []
    cuisine_categories = [c for c in selected if c in CUISINE_CATEGORIES]
    if cuisine_categories and cuisine_limit:
        rows = session.execute(
            select(PlaceAmenity.value, func.count(func.distinct(Place.id)).label("n"))
            .join(Place, Place.id == PlaceAmenity.place_id)
            .where(
                Place.category.in_(cuisine_categories),
                PlaceAmenity.amenity == CUISINE_AMENITY,
            )
            .group_by(PlaceAmenity.value)
            .order_by(func.count(func.distinct(Place.id)).desc(), PlaceAmenity.value)
            .limit(cuisine_limit)
        )
        cuisines = [CuisineOption(value=v, count=n) for v, n in rows]

    return AvailableFilters(categories=selected, filters=filters, cuisines=cuisines)


@router.get("/sources", response_model=list[SourceInfo])
def sources(session: Annotated[Session, Depends(get_session)]) -> list[SourceInfo]:
    """Each data source in use, its licence and attribution, and its last successful import."""
    rows = session.execute(
        select(Place.source, Place.licence, Place.attribution, func.count())
        .group_by(Place.source, Place.licence, Place.attribution)
        .order_by(Place.source)
    ).all()
    result = []
    for source, licence, attribution, count in rows:
        last = session.execute(
            select(DataImport.imported_at, DataImport.finished_at)
            .where(DataImport.source == source, DataImport.status == "succeeded")
            .order_by(DataImport.imported_at.desc())
            .limit(1)
        ).first()
        result.append(
            SourceInfo(
                source=source,
                licence=licence,
                attribution=attribution,
                place_count=count,
                last_import=ImportInfo(imported_at=last[0], finished_at=last[1]) if last else None,
            )
        )
    return result
