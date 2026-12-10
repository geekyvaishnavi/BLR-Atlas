"""Initial schema: places, amenities, images, localities, data imports.

Revision ID: 0001
Revises:
Create Date: 2026-12-10
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op
from geoalchemy2 import Geography

revision: str = "0001"
down_revision: str | None = None
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Snapshot values: a migration must not change if app code changes later.
CATEGORY_IDS = (
    "cafe",
    "restaurant",
    "park",
    "bookstore",
    "library",
    "attraction",
    "shopping",
    "museum",
    "entertainment",
    "sports",
)
# Bengaluru Urban district (OSM relation 2020589), rounded outward.
SOUTH, NORTH, WEST, EAST = 12.65, 13.25, 77.30, 77.85


def _in_list(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


def upgrade() -> None:
    op.execute("CREATE EXTENSION IF NOT EXISTS postgis")
    op.execute("CREATE EXTENSION IF NOT EXISTS pg_trgm")

    op.create_table(
        "places",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column("source_id", sa.Text(), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("licence", sa.Text(), nullable=False),
        sa.Column("attribution", sa.Text(), nullable=False),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("category", sa.Text(), nullable=False),
        sa.Column("subcategory", sa.Text()),
        sa.Column("description", sa.Text()),
        sa.Column("address", sa.Text()),
        sa.Column("locality", sa.Text()),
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
        sa.Column("website", sa.Text()),
        sa.Column("phone", sa.Text()),
        sa.Column("opening_hours", sa.Text()),
        sa.Column("last_updated", sa.DateTime(timezone=True), nullable=False),
        sa.Column(
            "created_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.UniqueConstraint("source", "source_id", name="uq_places_source_source_id"),
        sa.CheckConstraint(
            _in_list("category", CATEGORY_IDS), name=op.f("ck_places_category_known")
        ),
        sa.CheckConstraint(
            f"latitude BETWEEN {SOUTH} AND {NORTH} AND longitude BETWEEN {WEST} AND {EAST}",
            name=op.f("ck_places_within_bengaluru"),
        ),
    )
    op.create_index(
        "ix_places_location_geometry", "places", ["location_geometry"], postgresql_using="gist"
    )
    op.create_index("ix_places_category", "places", ["category"])
    op.create_index(
        "ix_places_name_trgm",
        "places",
        ["name"],
        postgresql_using="gin",
        postgresql_ops={"name": "gin_trgm_ops"},
    )
    op.create_index(
        "ix_places_locality_trgm",
        "places",
        ["locality"],
        postgresql_using="gin",
        postgresql_ops={"locality": "gin_trgm_ops"},
    )

    op.create_table(
        "place_amenities",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column(
            "place_id",
            sa.BigInteger(),
            sa.ForeignKey(
                "places.id", ondelete="CASCADE", name="fk_place_amenities_place_id_places"
            ),
            nullable=False,
        ),
        sa.Column("amenity", sa.Text(), nullable=False),
        sa.Column("value", sa.Text(), nullable=False),
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column("verified", sa.Boolean(), server_default=sa.false(), nullable=False),
        sa.UniqueConstraint(
            "place_id", "amenity", "source", name="uq_place_amenities_place_id_amenity_source"
        ),
    )
    op.create_index("ix_place_amenities_amenity_value", "place_amenities", ["amenity", "value"])

    op.create_table(
        "place_images",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column(
            "place_id",
            sa.BigInteger(),
            sa.ForeignKey("places.id", ondelete="CASCADE", name="fk_place_images_place_id_places"),
            nullable=False,
        ),
        sa.Column("image_url", sa.Text(), nullable=False),
        sa.Column("attribution", sa.Text(), nullable=False),
        sa.Column("licence", sa.Text(), nullable=False),
        sa.Column("source", sa.Text(), nullable=False),
        sa.UniqueConstraint("place_id", "image_url", name="uq_place_images_place_id_image_url"),
    )

    op.create_table(
        "localities",
        sa.Column("id", sa.Integer(), sa.Identity(), primary_key=True),
        sa.Column("name", sa.Text(), nullable=False),
        sa.Column("slug", sa.Text(), nullable=False),
        sa.Column("boundary_geometry", Geography("MULTIPOLYGON", srid=4326, spatial_index=False)),
        sa.Column("source", sa.Text(), nullable=False),
        sa.UniqueConstraint("slug", name="uq_localities_slug"),
    )
    op.create_index(
        "ix_localities_boundary_geometry",
        "localities",
        ["boundary_geometry"],
        postgresql_using="gist",
    )

    op.create_table(
        "data_imports",
        sa.Column("id", sa.Integer(), sa.Identity(), primary_key=True),
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column(
            "imported_at",
            sa.DateTime(timezone=True),
            server_default=sa.func.now(),
            nullable=False,
        ),
        sa.Column("finished_at", sa.DateTime(timezone=True)),
        sa.Column("records_processed", sa.Integer(), server_default="0", nullable=False),
        sa.Column("records_added", sa.Integer(), server_default="0", nullable=False),
        sa.Column("records_updated", sa.Integer(), server_default="0", nullable=False),
        sa.Column("status", sa.Text(), server_default="running", nullable=False),
        sa.Column("error", sa.Text()),
        sa.CheckConstraint(
            "status IN ('running', 'succeeded', 'failed')",
            name=op.f("ck_data_imports_status_known"),
        ),
    )
    op.create_index("ix_data_imports_source_imported_at", "data_imports", ["source", "imported_at"])


def downgrade() -> None:
    op.drop_table("data_imports")
    op.drop_table("localities")
    op.drop_table("place_images")
    op.drop_table("place_amenities")
    op.drop_table("places")
    # Extensions are left installed: other database objects may rely on them.
