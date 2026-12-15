"""Export real loaded places and localities into tests/fixtures/places.json.

Fixtures must be real extracts (CLAUDE.md): this copies rows the ingestion
pipeline loaded from OSM, for the same elements as the ingestion fixture
(ingestion/fixtures/osm_elements.json), plus every locality with its area, so
places keep the locality the loader assigned, and the photos loaded for them.
Run after `python -m ingestion.load` osm, localities and wikimedia:

    cd apps/api && uv run python -m scripts.export_test_fixture
"""

import json

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.config import REPO_ROOT
from app.db import engine
from app.models import Locality, Place, Tree

INGESTION_FIXTURE = REPO_ROOT / "ingestion/fixtures/osm_elements.json"
OUT = REPO_ROOT / "apps/api/tests/fixtures/places.json"

PLACE_COLUMNS = (
    "source",
    "source_id",
    "source_url",
    "licence",
    "attribution",
    "name",
    "category",
    "subcategory",
    "description",
    "address",
    "locality",
    "latitude",
    "longitude",
    "website",
    "phone",
    "opening_hours",
)

IMAGE_COLUMNS = (
    "image_url",
    "source_url",
    "licence",
    "licence_url",
    "attribution",
    "source",
    "width",
    "height",
    "position",
)

LOCALITY_COLUMNS = (
    "slug",
    "name",
    "area_kind",
    "centre_label",
    "radius_m",
    "source",
    "source_id",
    "source_url",
    "licence",
    "attribution",
)


def main() -> None:
    elements = json.loads(INGESTION_FIXTURE.read_text())["elements"]
    source_ids = [f"{e['type']}/{e['id']}" for e in elements]
    with Session(engine) as session:
        places = session.scalars(
            select(Place)
            .where(Place.source == "osm", Place.source_id.in_(source_ids))
            .options(
                selectinload(Place.amenities),
                selectinload(Place.images),
                selectinload(Place.summary),
            )
            .order_by(Place.source_id)
        ).all()
        localities = session.execute(
            select(
                Locality,
                func.ST_AsText(Locality.boundary_geometry).label("area_wkt"),
                func.ST_AsText(Locality.centre).label("centre_wkt"),
            )
            .options(selectinload(Locality.images))
            .order_by(Locality.slug)
        ).all()
    if not places:
        raise SystemExit("No fixture places in the database. Run the ingestion load first.")
    if not localities:
        raise SystemExit("No localities in the database. Run the localities load first.")
    locality_rows = [
        {
            **{c: getattr(row.Locality, c) for c in LOCALITY_COLUMNS},
            "area_wkt": row.area_wkt,
            "centre_wkt": row.centre_wkt,
        }
        for row in localities
    ]
    rows = [
        {
            **{c: getattr(p, c) for c in PLACE_COLUMNS},
            "amenities": sorted(
                ({"amenity": a.amenity, "value": a.value, "source": a.source} for a in p.amenities),
                key=lambda a: (a["amenity"], a["value"]),
            ),
        }
        for p in places
    ]
    images = {
        "places": {p.source_id: [image_row(i) for i in p.images] for p in places if p.images},
        "localities": {
            row.Locality.slug: [image_row(i) for i in row.Locality.images]
            for row in localities
            if row.Locality.images
        },
    }
    summaries = {p.source_id: summary_row(p.summary) for p in places if p.summary}
    with Session(engine) as session:
        trees = [
            {c: getattr(t, c) for c in TREE_COLUMNS}
            for t in session.scalars(
                select(Tree).where(Tree.source_id.in_(TREE_SOURCE_IDS)).order_by(Tree.source_id)
            )
        ]
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {
                "description": (
                    "Real places loaded from OSM by the ingestion pipeline. Images: real"
                    " records loaded from Wikimedia Commons (ingestion/README.md §12)."
                    " Summaries: real records loaded from Wikipedia (§13)."
                    " Trees: real records loaded from OSM natural=tree (§14)."
                ),
                "licence": "ODbL-1.0",
                "attribution": "© OpenStreetMap contributors",
                "places": rows,
                "localities": locality_rows,
                "images": images,
                "summaries": summaries,
                "trees": trees,
            },
            indent=2,
            ensure_ascii=False,
        )
        + "\n"
    )
    print(f"Wrote {len(rows)} places and {len(locality_rows)} localities to {OUT}")


def image_row(image) -> dict:
    return {c: getattr(image, c) for c in IMAGE_COLUMNS}


if __name__ == "__main__":
    main()


SUMMARY_COLUMNS = ("text", "source_url", "licence", "licence_url", "attribution", "source")


def summary_row(summary) -> dict:
    return {c: getattr(summary, c) for c in SUMMARY_COLUMNS}


# A royal palm tagged broadleaved, a tree with a tagged height, and an untagged one.
TREE_SOURCE_IDS = ("node/11854384391", "node/3547303115", "node/387620166")
TREE_COLUMNS = (
    "source",
    "source_id",
    "source_url",
    "licence",
    "attribution",
    "latitude",
    "longitude",
    "height_m",
    "crown_diameter_m",
    "form",
    "species",
)
