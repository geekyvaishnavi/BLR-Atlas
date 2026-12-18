"""Trees mapped in OSM, for drawing the 3D map (ingestion/README.md §14)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query
from fastapi.responses import Response
from pydantic_core import to_json
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.db import get_session
from app.models import Tree
from app.params import parse_bbox
from app.responses import JSON, point
from app.schemas import TreeFeatureCollection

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
) -> Response:
    """Trees in the box, as points with their height, crown width and form where OSM has them."""
    box = parse_bbox(bbox)
    # Plain comparisons on the columns location_geometry is computed from:
    # the same trees as ST_Intersects on the geography, many times faster.
    rows = session.execute(
        select(
            Tree.id,
            Tree.longitude,
            Tree.latitude,
            Tree.height_m,
            Tree.crown_diameter_m,
            Tree.form,
        )
        .where(
            Tree.longitude.between(box.west, box.east),
            Tree.latitude.between(box.south, box.north),
        )
        .order_by(Tree.id)
        .limit(limit + 1)
    ).all()
    defaults = TreeFeatureCollection.model_fields
    # A TreeFeatureCollection, built as plain data (app/responses.py).
    body = to_json(
        {
            "type": "FeatureCollection",
            "features": [
                {
                    "type": "Feature",
                    "id": row.id,
                    "geometry": point(row.longitude, row.latitude),
                    "properties": {
                        "height_m": row.height_m,
                        "crown_diameter_m": row.crown_diameter_m,
                        "form": row.form,
                    },
                }
                for row in rows[:limit]
            ],
            "truncated": len(rows) > limit,
            "licence": defaults["licence"].default,
            "attribution": defaults["attribution"].default,
        }
    )
    return Response(body, media_type=JSON)
