"""More categories: coworking spaces, bakeries and desserts, bars and pubs, hotels.

PRODUCT.md §5.2 gained four categories (ingestion/README.md §4, Q2, Q3, Q10),
so the places CHECK constraint accepts them.

Revision ID: 0003
Revises: 0002
Create Date: 2026-12-12
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0003"
down_revision: str | None = "0002"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None

# Snapshot values: a migration must not change if app code changes later.
OLD_CATEGORY_IDS = (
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
CATEGORY_IDS = (*OLD_CATEGORY_IDS, "coworking", "bakery", "bar", "hotel")

CONSTRAINT = "ck_places_category_known"


def _in_list(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


def upgrade() -> None:
    op.drop_constraint(op.f(CONSTRAINT), "places", type_="check")
    op.create_check_constraint(op.f(CONSTRAINT), "places", _in_list("category", CATEGORY_IDS))


def downgrade() -> None:
    # Fails while places in the new categories exist; delete those rows first.
    op.drop_constraint(op.f(CONSTRAINT), "places", type_="check")
    op.create_check_constraint(op.f(CONSTRAINT), "places", _in_list("category", OLD_CATEGORY_IDS))
