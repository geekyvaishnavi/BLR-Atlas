"""Locality areas: OSM outline or approximate circle, with source and licence.

Phase 9 (ingestion/README.md §11): each locality's area is either a complete
OSM outline ("boundary") or a circle around an OSM point ("approximate").
boundary_geometry always holds the area used, so spatial queries treat both
the same; area_kind, centre and radius_m let the UI say how it was drawn.

Revision ID: 0005
Revises: 0004
Create Date: 2026-12-14
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geography

revision: str = "0005"
down_revision: str | None = "0004"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

AREA_KINDS = ("boundary", "approximate")
NEW_TEXT_COLUMNS = ("source_id", "source_url", "licence", "attribution", "area_kind")


def upgrade() -> None:
    # The table has been empty until now; refuse to invent values for old rows.
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM localities) THEN"
        " RAISE EXCEPTION 'localities must be empty before 0005'; END IF; END $$"
    )
    for column in NEW_TEXT_COLUMNS:
        op.add_column("localities", sa.Column(column, sa.Text(), nullable=False))
    op.add_column(
        "localities",
        sa.Column("centre", Geography("POINT", srid=4326, spatial_index=False), nullable=False),
    )
    op.add_column("localities", sa.Column("centre_label", sa.Text()))
    op.add_column("localities", sa.Column("radius_m", sa.Integer()))
    op.add_column(
        "localities", sa.Column("last_updated", sa.DateTime(timezone=True), nullable=False)
    )
    op.alter_column("localities", "boundary_geometry", nullable=False)
    op.create_unique_constraint("uq_localities_name", "localities", ["name"])
    op.create_check_constraint(
        op.f("ck_localities_area_kind_known"),
        "localities",
        f"area_kind IN ({', '.join(repr(k) for k in AREA_KINDS)})",
    )
    op.create_check_constraint(
        op.f("ck_localities_radius_only_when_approximate"),
        "localities",
        "(area_kind = 'approximate') = (radius_m IS NOT NULL)"
        " AND (radius_m IS NULL OR radius_m > 0)",
    )
    op.create_index("ix_places_locality", "places", ["locality"])


def downgrade() -> None:
    op.drop_index("ix_places_locality", "places")
    op.drop_constraint(op.f("ck_localities_radius_only_when_approximate"), "localities")
    op.drop_constraint(op.f("ck_localities_area_kind_known"), "localities")
    op.drop_constraint("uq_localities_name", "localities")
    op.alter_column("localities", "boundary_geometry", nullable=True)
    for column in ("last_updated", "radius_m", "centre_label", "centre", *NEW_TEXT_COLUMNS):
        op.drop_column("localities", column)
