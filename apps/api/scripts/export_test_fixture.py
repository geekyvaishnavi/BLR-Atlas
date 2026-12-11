"""Export real loaded places into tests/fixtures/places.json for the API tests.

Fixtures must be real extracts (CLAUDE.md): this copies rows the ingestion
pipeline loaded from OSM, for the same elements as the ingestion fixture
(ingestion/fixtures/osm_elements.json). Run after `python -m ingestion.load osm`:

    cd apps/api && uv run python -m scripts.export_test_fixture
"""

import json

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.config import REPO_ROOT
from app.db import engine
from app.models import Place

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


def main() -> None:
    elements = json.loads(INGESTION_FIXTURE.read_text())["elements"]
    source_ids = [f"{e['type']}/{e['id']}" for e in elements]
    with Session(engine) as session:
        places = session.scalars(
            select(Place)
            .where(Place.source == "osm", Place.source_id.in_(source_ids))
            .options(selectinload(Place.amenities))
            .order_by(Place.source_id)
        ).all()
    if not places:
        raise SystemExit("No fixture places in the database. Run the ingestion load first.")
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
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(
        json.dumps(
            {
                "description": "Real places loaded from OSM by the ingestion pipeline.",
                "licence": "ODbL-1.0",
                "attribution": "© OpenStreetMap contributors",
                "places": rows,
            },
            indent=2,
            ensure_ascii=False,
        )
        + "\n"
    )
    print(f"Wrote {len(rows)} places to {OUT}")


if __name__ == "__main__":
    main()
