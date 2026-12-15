"""Download raw source data into ingestion/.cache/.

Usage (from the repo root):
    uv run --project ingestion python -m ingestion.fetch osm
    uv run --project ingestion python -m ingestion.fetch osm --category cafe --category museum
    uv run --project ingestion python -m ingestion.fetch localities
    uv run --project ingestion python -m ingestion.fetch wikimedia   # after osm and localities
    uv run --project ingestion python -m ingestion.fetch wikipedia   # after osm
    uv run --project ingestion python -m ingestion.fetch trees
"""

import argparse
import sys

from ingestion.sources import osm, osm_localities, osm_trees, wikimedia, wikipedia


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m ingestion.fetch", description=__doc__)
    parser.add_argument("source", choices=["osm", "localities", "wikimedia", "wikipedia", "trees"])
    parser.add_argument(
        "--category",
        action="append",
        choices=sorted(osm.CATEGORY_SELECTORS),
        help="Fetch only this category (repeatable). Default: all.",
    )
    args = parser.parse_args(argv)

    if args.category and args.source != "osm":
        parser.error("--category only applies to osm")
    if args.source in ("wikimedia", "wikipedia"):
        try:
            (wikimedia if args.source == "wikimedia" else wikipedia).fetch()
        except (FileNotFoundError, wikimedia.WikimediaError) as exc:
            print(f"Fetch failed: {exc}", file=sys.stderr)
            return 1
        return 0
    if args.source == "trees":
        try:
            osm_trees.fetch()
        except osm.OverpassError as exc:
            print(f"Fetch failed: {exc}", file=sys.stderr)
            return 1
        return 0
    if args.source == "localities":
        try:
            osm_localities.fetch()
        except osm_localities.OsmApiError as exc:
            print(f"Fetch failed: {exc}", file=sys.stderr)
            return 1
        return 0

    try:
        osm.fetch(args.category)
    except osm.OverpassError as exc:
        print(f"Fetch failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
