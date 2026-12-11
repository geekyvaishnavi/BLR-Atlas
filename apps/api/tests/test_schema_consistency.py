"""Guards against drift between values that must be kept in step by hand.

No database needed: these compare source files, not live schema.
(`uv run alembic check` compares the models with a migrated database.)
"""

import importlib.util
import re
from pathlib import Path

from app.config import REPO_ROOT
from app.geo import BENGALURU_BBOX
from app.models import CATEGORY_IDS

MIGRATION = REPO_ROOT / "db/migrations/versions/0001_initial_schema.py"
WEB_CATEGORIES = REPO_ROOT / "apps/web/lib/categories.ts"


def _load_migration():
    spec = importlib.util.spec_from_file_location("migration_0001", MIGRATION)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


def test_web_categories_match_api() -> None:
    web_ids = tuple(re.findall(r'\{\s*id:\s*"([a-z_]+)"', Path(WEB_CATEGORIES).read_text()))
    assert web_ids == CATEGORY_IDS


def test_initial_migration_matches_models() -> None:
    # Later migrations may change these; then compare against the newest one.
    migration = _load_migration()
    assert migration.CATEGORY_IDS == CATEGORY_IDS
    assert (migration.SOUTH, migration.NORTH, migration.WEST, migration.EAST) == (
        BENGALURU_BBOX.south,
        BENGALURU_BBOX.north,
        BENGALURU_BBOX.west,
        BENGALURU_BBOX.east,
    )


def test_web_category_labels_match_api() -> None:
    from app.catalog import CATEGORY_LABELS

    web = dict(
        re.findall(
            r'\{\s*id:\s*"([a-z_]+)",\s*label:\s*"([^"]+)"', Path(WEB_CATEGORIES).read_text()
        )
    )
    assert web == CATEGORY_LABELS
