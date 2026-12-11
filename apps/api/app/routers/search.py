"""Partial-match suggestions across places, localities and categories."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from sqlalchemy import case, func, or_, select
from sqlalchemy.orm import Session

from app.catalog import CATEGORY_LABELS
from app.db import get_session
from app.models import Locality, Place
from app.schemas import (
    CategorySuggestion,
    LocalitySuggestion,
    PlaceSuggestion,
    SearchResults,
)

router = APIRouter(tags=["search"])

MAX_RESULTS = 10
MAX_CATEGORIES = 3
MAX_LOCALITIES = 3


def _like_escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")


def _text_match(column, q: str):
    """(where-clause, rank expressions) for partial and fuzzy matching on a text column.

    Substring matches (ILIKE, so "third wave" finds "Third Wave Coffee") plus
    trigram word similarity for typos. Both use the pg_trgm GIN indexes.
    Prefix matches rank first, then similarity.
    """
    escaped = _like_escape(q)
    contains = column.ilike(f"%{escaped}%", escape="\\")
    fuzzy = column.op("%>")(q)  # word_similarity(q, column) >= threshold
    prefix = case((column.ilike(f"{escaped}%", escape="\\"), 1), else_=0)
    score = func.word_similarity(q, column)
    return or_(contains, fuzzy), (prefix.desc(), score.desc(), column)


def _categories(q: str) -> list[CategorySuggestion]:
    needle = q.casefold()
    return [
        CategorySuggestion(id=cid, label=label)
        for cid, label in CATEGORY_LABELS.items()
        if needle in label.casefold() or needle in cid
    ][:MAX_CATEGORIES]


@router.get("/search", response_model=SearchResults)
def search(
    session: Annotated[Session, Depends(get_session)],
    q: Annotated[str, Query(min_length=2, max_length=100)],
) -> SearchResults:
    """Up to 10 suggestions in total, grouped: categories, localities, then places."""
    q = " ".join(q.split())
    categories = _categories(q)

    where, order = _text_match(Locality.name, q)
    localities = [
        LocalitySuggestion(slug=row.slug, name=row.name)
        for row in session.execute(
            select(Locality.slug, Locality.name).where(where).order_by(*order).limit(MAX_LOCALITIES)
        )
    ]

    remaining = MAX_RESULTS - len(categories) - len(localities)
    where, order = _text_match(Place.name, q)
    places = [
        PlaceSuggestion(
            id=row.id,
            name=row.name,
            category=row.category,
            address=row.address,
            locality=row.locality,
            latitude=row.latitude,
            longitude=row.longitude,
        )
        for row in session.execute(
            select(
                Place.id,
                Place.name,
                Place.category,
                Place.address,
                Place.locality,
                Place.latitude,
                Place.longitude,
            )
            .where(where)
            .order_by(*order, Place.id)
            .limit(remaining)
        )
    ]
    return SearchResults(query=q, places=places, localities=localities, categories=categories)
