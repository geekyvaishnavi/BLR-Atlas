"""Lakes category: named OSM water=lake and water=reservoir.

PRODUCT.md §5.2 gained Lakes (ingestion/README.md §4, Q11), so the places
CHECK constraint accepts it.

Revision ID: 0004
Revises: 0003
Create Date: 2026-12-13
"""

from collections.abc import Sequence

from alembic import op

revision: str = "0004"
down_revision: str | None = "0003"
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
    "coworking",
    "bakery",
    "bar",
    "hotel",
)
CATEGORY_IDS = (*OLD_CATEGORY_IDS, "lake")

CONSTRAINT = "ck_places_category_known"


def _in_list(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


def upgrade() -> None:
    op.drop_constraint(op.f(CONSTRAINT), "places", type_="check")
    op.create_check_constraint(op.f(CONSTRAINT), "places", _in_list("category", CATEGORY_IDS))


def downgrade() -> None:
    # Fails while lake places exist; delete those rows first.
    op.drop_constraint(op.f(CONSTRAINT), "places", type_="check")
    op.create_check_constraint(op.f(CONSTRAINT), "places", _in_list("category", OLD_CATEGORY_IDS))
