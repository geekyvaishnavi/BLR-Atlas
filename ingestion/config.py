"""Settings shared by ingestion steps."""

from pathlib import Path
from typing import NamedTuple


class BBox(NamedTuple):
    west: float
    south: float
    east: float
    north: float


# Must equal apps/api/app/geo.py BENGALURU_BBOX (and the places CHECK constraint);
# tests/test_config.py enforces this. Ingestion doesn't import API code.
BENGALURU_BBOX = BBox(west=77.30, south=12.65, east=77.85, north=13.25)

CACHE_DIR = Path(__file__).parent / ".cache"
