"""Geographic constants shared by the API and ingestion."""

from typing import NamedTuple


class BBox(NamedTuple):
    west: float
    south: float
    east: float
    north: float


# Bengaluru Urban district's extent from OSM (relation 2020589:
# S 12.658, N 13.235, W 77.326, E 77.837), rounded outward. Also enforced by a
# CHECK constraint on places; change both together, via a migration.
BENGALURU_BBOX = BBox(west=77.30, south=12.65, east=77.85, north=13.25)
