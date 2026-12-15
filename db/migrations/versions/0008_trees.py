"""Trees mapped in OSM, for the 3D map (ingestion/README.md §14).

One row per natural=tree node: its position, and its height, crown width,
form and species where OSM states them (null otherwise). Written only by
`ingestion.load trees`.

Revision ID: 0008
Revises: 0007
Create Date: 2026-12-15
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geography

revision: str = "0008"
down_revision: str | None = "0007"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Same as 0001 (apps/api/app/geo.py BENGALURU_BBOX).
WEST, SOUTH, EAST, NORTH = 77.30, 12.65, 77.85, 13.25


def upgrade() -> None:
    op.create_table(
        "trees",
        sa.Column("id", sa.BigInteger(), primary_key=True),
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column("source_id", sa.Text(), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("licence", sa.Text(), nullable=False),
        sa.Column("attribution", sa.Text(), nullable=False),
        sa.Column("latitude", sa.Double(), nullable=False),
        sa.Column("longitude", sa.Double(), nullable=False),
        sa.Column(
            "location_geometry",
            Geography("POINT", srid=4326, spatial_index=False),
            sa.Computed(
                "(ST_SetSRID(ST_MakePoint(longitude, latitude), 4326))::geography",
                persisted=True,
            ),
            nullable=False,
        ),
        sa.Column("height_m", sa.REAL()),
        sa.Column("crown_diameter_m", sa.REAL()),
        sa.Column("form", sa.Text()),
        sa.Column("species", sa.Text()),
        sa.Column("last_updated", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("source", "source_id", name="uq_trees_source_source_id"),
        sa.CheckConstraint(
            f"latitude BETWEEN {SOUTH} AND {NORTH} AND longitude BETWEEN {WEST} AND {EAST}",
            name=op.f("ck_trees_within_bengaluru"),
        ),
        sa.CheckConstraint(
            "form IN ('broadleaved', 'needleleaved', 'palm')", name=op.f("ck_trees_form_known")
        ),
    )
    op.create_index(
        "ix_trees_location_geometry", "trees", ["location_geometry"], postgresql_using="gist"
    )


def downgrade() -> None:
    op.drop_table("trees")
