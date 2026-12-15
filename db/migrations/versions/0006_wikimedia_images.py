"""Photos from Wikimedia Commons, for places and localities (ingestion/README.md §12).

place_images gains what crediting a Commons photo needs: the file's page
(source_url) and its licence's URL. width/height let the UI reserve space
before the photo loads; position keeps Wikidata's chosen image first.
locality_images holds a locality's cover photo, with the same columns.

Revision ID: 0006
Revises: 0005
Create Date: 2026-12-15
"""

from collections.abc import Sequence

import sqlalchemy as sa
from alembic import op

revision: str = "0006"
down_revision: str | None = "0005"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


def _image_columns() -> list[sa.Column]:
    return [
        sa.Column("image_url", sa.Text(), nullable=False),
        sa.Column("source_url", sa.Text(), nullable=False),
        sa.Column("licence", sa.Text(), nullable=False),
        sa.Column("licence_url", sa.Text()),
        sa.Column("attribution", sa.Text(), nullable=False),
        sa.Column("source", sa.Text(), nullable=False),
        sa.Column("width", sa.Integer()),
        sa.Column("height", sa.Integer()),
        sa.Column("position", sa.SmallInteger(), server_default="0", nullable=False),
    ]


def upgrade() -> None:
    # Nothing has written place_images until now; refuse to invent a source_url.
    op.execute(
        "DO $$ BEGIN IF EXISTS (SELECT 1 FROM place_images) THEN"
        " RAISE EXCEPTION 'place_images must be empty before 0006'; END IF; END $$"
    )
    op.add_column("place_images", sa.Column("source_url", sa.Text(), nullable=False))
    op.add_column("place_images", sa.Column("licence_url", sa.Text()))
    op.add_column("place_images", sa.Column("width", sa.Integer()))
    op.add_column("place_images", sa.Column("height", sa.Integer()))
    op.add_column(
        "place_images",
        sa.Column("position", sa.SmallInteger(), server_default="0", nullable=False),
    )

    op.create_table(
        "locality_images",
        sa.Column("id", sa.BigInteger(), sa.Identity(), primary_key=True),
        sa.Column(
            "locality_id",
            sa.Integer(),
            sa.ForeignKey(
                "localities.id",
                ondelete="CASCADE",
                name="fk_locality_images_locality_id_localities",
            ),
            nullable=False,
        ),
        *_image_columns(),
        sa.UniqueConstraint(
            "locality_id", "image_url", name="uq_locality_images_locality_id_image_url"
        ),
    )


def downgrade() -> None:
    op.drop_table("locality_images")
    for column in ("position", "height", "width", "licence_url", "source_url"):
        op.drop_column("place_images", column)
