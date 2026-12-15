"""Trees mapped in OSM, for drawing the 3D map (ingestion/README.md §14)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from geoalchemy2 import Geography
from sqlalchemy import cast, func, select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import Tree
from app.params import parse_bbox
from app.schemas import PointGeometry, TreeFeature, TreeFeatureCollection, TreeProperties

router = APIRouter(prefix="/trees", tags=["trees"])

DEFAULT_LIMIT = 5000
MAX_LIMIT = 20000  # every tree in the city (about 9,000), with room to grow


@router.get("", response_model=TreeFeatureCollection)
def list_trees(
    session: Annotated[Session, Depends(get_session)],
    bbox: Annotated[
        str, Query(description="west,south,east,north", examples=["77.59,12.97,77.61,12.98"])
    ],
    limit: Annotated[int, Query(ge=1, le=MAX_LIMIT)] = DEFAULT_LIMIT,
) -> TreeFeatureCollection:
    """Trees in the box, as points with their height, crown width and form where OSM has them."""
    box = parse_bbox(bbox)
    envelope = func.ST_MakeEnvelope(box.west, box.south, box.east, box.north, 4326)
    rows = session.execute(
        select(
            Tree.id,
            Tree.longitude,
            Tree.latitude,
            Tree.height_m,
            Tree.crown_diameter_m,
            Tree.form,
        )
        .where(func.ST_Intersects(Tree.location_geometry, cast(envelope, Geography)))
        .order_by(Tree.id)
        .limit(limit + 1)
    ).all()
    return TreeFeatureCollection(
        features=[
            TreeFeature(
                id=row.id,
                geometry=PointGeometry(coordinates=(row.longitude, row.latitude)),
                properties=TreeProperties(
                    height_m=row.height_m, crown_diameter_m=row.crown_diameter_m, form=row.form
                ),
            )
            for row in rows[:limit]
        ],
        truncated=len(rows) > limit,
    )
