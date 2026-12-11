"""One place_amenities row per value: unique on (place_id, amenity, value, source).

Multi-value tags such as OSM cuisine=indian;chinese are split into one row per
value (ingestion/README.md Q8), so the value joins the unique key.

Revision ID: 0002
Revises: 0001
Create Date: 2026-12-11
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0002"
down_revision: str | None = "0001"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

OLD = "uq_place_amenities_place_id_amenity_source"
NEW = "uq_place_amenities_place_id_amenity_value_source"


def upgrade() -> None:
    op.drop_constraint(OLD, "place_amenities", type_="unique")
    op.create_unique_constraint(NEW, "place_amenities", ["place_id", "amenity", "value", "source"])


def downgrade() -> None:
    # Fails if a place has several values for one amenity; delete those rows first.
    op.drop_constraint(NEW, "place_amenities", type_="unique")
    op.create_unique_constraint(OLD, "place_amenities", ["place_id", "amenity", "source"])
