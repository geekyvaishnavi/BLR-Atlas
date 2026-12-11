"""Download raw source data into ingestion/.cache/.

Usage (from the repo root):
    uv run --project ingestion python -m ingestion.fetch osm
    uv run --project ingestion python -m ingestion.fetch osm --category cafe --category museum
"""

import argparse
import sys

from ingestion.sources import osm


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m ingestion.fetch", description=__doc__)
    parser.add_argument("source", choices=["osm"])
    parser.add_argument(
        "--category",
        action="append",
        choices=sorted(osm.CATEGORY_SELECTORS),
        help="Fetch only this category (repeatable). Default: all.",
    )
    args = parser.parse_args(argv)

    try:
        osm.fetch(args.category)
    except osm.OverpassError as exc:
        print(f"Fetch failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    sys.exit(main())
