"""Dry run: transform the latest cached OSM run and print counts. Writes nothing.

Usage (from the repo root):
    uv run --project ingestion python -m ingestion.transform osm
"""

import argparse
import sys
from collections import Counter
from datetime import UTC, datetime

from ingestion.transform import osm


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m ingestion.transform", description=__doc__)
    parser.add_argument("source", choices=["osm"])
    parser.parse_args(argv)

    try:
        run_dir = osm.latest_complete_run()
    except FileNotFoundError as exc:
        print(exc, file=sys.stderr)
        return 1
    manifest, elements = osm.read_run(run_dir)
    result = osm.transform_elements(elements, imported_at=datetime.now(UTC))

    print(f"Run: {run_dir.name} (OSM data as of {manifest.get('osm_data_as_of')})")
    print(
        f"Elements read: {result.elements_read}  "
        f"repeats across files: {result.duplicates}  "
        f"places: {len(result.places)}"
    )
    skipped = ", ".join(f"{reason} {n}" for reason, n in sorted(result.skipped.items()))
    print("Skipped:", skipped or "none")

    print("\nPlaces per category:")
    by_category = Counter(place.category for place in result.places)
    by_sub = Counter((place.category, place.subcategory) for place in result.places)
    for category, count in by_category.most_common():
        subs = ", ".join(f"{sub} {n}" for (cat, sub), n in by_sub.most_common() if cat == category)
        print(f"  {category:14} {count:5}  ({subs})")

    print("\nAmenity rows:")
    amenity_rows = Counter(a.amenity for place in result.places for a in place.amenities)
    for amenity, count in amenity_rows.most_common():
        print(f"  {amenity:16} {count:5}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
