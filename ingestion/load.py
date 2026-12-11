"""Load transformed places into Postgres. Ingestion is the only writer.

    uv run --project ingestion python -m ingestion.load osm

Upserts on (source, source_id), so re-running adds nothing new. All place and
amenity changes happen in one transaction; a data_imports row records each run
(committed separately, so a failed run is recorded too).

Rules:
- `locality` is never written here (Phase 9 assigns it), so a reload can't
  wipe it.
- `last_updated` is set to the import time for every place in the run: it's
  when we last confirmed the record against the source.
- For each imported place, its amenities from this source are replaced by the
  run's set. Existing rows are kept as they are, so a future `verified=true`
  set by us isn't overwritten.
- Places that are in the database but not in this run (deleted in OSM, lost
  their name, etc.) are counted and reported, never deleted automatically.
"""

from __future__ import annotations

import argparse
import sys
from collections.abc import Sequence
from dataclasses import dataclass
from datetime import UTC, datetime

import psycopg

from ingestion.config import database_url
from ingestion.transform import osm as osm_transform
from ingestion.transform.osm import PlaceRecord

# Columns compared to decide whether a place's content changed. Excludes
# locality (Phase 9 owns it) and last_updated (bumped on every run).
CONTENT_COLUMNS = (
    "source_url",
    "licence",
    "attribution",
    "name",
    "category",
    "subcategory",
    "description",
    "address",
    "latitude",
    "longitude",
    "website",
    "phone",
    "opening_hours",
)
STAGE_COLUMNS = ("source", "source_id", *CONTENT_COLUMNS, "last_updated")

# Serialises imports: two loads at once would race on the same rows.
_LOCK_KEY = 0x424C5241  # "BLRA"


@dataclass(frozen=True)
class LoadStats:
    processed: int
    added: int
    updated: int  # content changed
    unchanged: int
    amenities_added: int
    amenities_removed: int
    not_in_run: int  # same source, in the DB, absent from this run


def _sql_list(columns: Sequence[str], prefix: str = "") -> str:
    return ", ".join(f"{prefix}{c}" for c in columns)


def load_places(conn: psycopg.Connection, places: Sequence[PlaceRecord]) -> LoadStats:
    """Upsert places and their amenities. Does not commit: the caller owns the transaction."""
    sources = {p.source for p in places}
    if len(sources) > 1:
        raise ValueError(f"one source per load, got {sorted(sources)}")
    if len({p.source_id for p in places}) != len(places):
        raise ValueError("duplicate source_id in places")
    source = sources.pop() if sources else None

    with conn.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(%s)", (_LOCK_KEY,))
        cur.execute(
            """
            DROP TABLE IF EXISTS pg_temp.stage_places, pg_temp.stage_amenities;
            CREATE TEMP TABLE stage_places (
                source text, source_id text, source_url text, licence text,
                attribution text, name text, category text, subcategory text,
                description text, address text, latitude double precision,
                longitude double precision, website text, phone text,
                opening_hours text, last_updated timestamptz
            ) ON COMMIT DROP;
            CREATE TEMP TABLE stage_amenities (
                source_id text, amenity text, value text, source text, verified boolean
            ) ON COMMIT DROP;
            """
        )
        with cur.copy(f"COPY stage_places ({_sql_list(STAGE_COLUMNS)}) FROM STDIN") as copy:
            for p in places:
                copy.write_row([getattr(p, c) for c in STAGE_COLUMNS])
        with cur.copy(
            "COPY stage_amenities (source_id, amenity, value, source, verified) FROM STDIN"
        ) as copy:
            for p in places:
                for a in p.amenities:
                    copy.write_row([p.source_id, a.amenity, a.value, a.source, a.verified])

        match = "p.source = s.source AND p.source_id = s.source_id"
        cur.execute(
            f"""
            UPDATE places p
            SET ({_sql_list(CONTENT_COLUMNS)}, last_updated)
              = ({_sql_list(CONTENT_COLUMNS, "s.")}, s.last_updated)
            FROM stage_places s
            WHERE {match}
              AND ({_sql_list(CONTENT_COLUMNS, "p.")})
                  IS DISTINCT FROM ({_sql_list(CONTENT_COLUMNS, "s.")})
            """
        )
        updated = cur.rowcount
        cur.execute(
            f"""
            UPDATE places p SET last_updated = s.last_updated
            FROM stage_places s
            WHERE {match} AND p.last_updated IS DISTINCT FROM s.last_updated
            """
        )
        cur.execute(
            f"""
            INSERT INTO places ({_sql_list(STAGE_COLUMNS)})
            SELECT {_sql_list(STAGE_COLUMNS)} FROM stage_places
            ON CONFLICT (source, source_id) DO NOTHING
            """
        )
        added = cur.rowcount

        # Amenities: drop this source's rows that the run no longer states,
        # then add the new ones. Rows that are still stated are left alone.
        cur.execute(
            """
            DELETE FROM place_amenities pa
            USING places p
            WHERE pa.place_id = p.id
              AND p.source = %(source)s
              AND pa.source = %(source)s
              AND p.source_id IN (SELECT source_id FROM stage_places)
              AND NOT EXISTS (
                  SELECT 1 FROM stage_amenities sa
                  WHERE sa.source_id = p.source_id
                    AND sa.amenity = pa.amenity
                    AND sa.value = pa.value
                    AND sa.source = pa.source
              )
            """,
            {"source": source},
        )
        amenities_removed = cur.rowcount
        cur.execute(
            """
            INSERT INTO place_amenities (place_id, amenity, value, source, verified)
            SELECT p.id, sa.amenity, sa.value, sa.source, sa.verified
            FROM stage_amenities sa
            JOIN places p ON p.source = %(source)s AND p.source_id = sa.source_id
            ON CONFLICT (place_id, amenity, value, source) DO NOTHING
            """,
            {"source": source},
        )
        amenities_added = cur.rowcount

        cur.execute(
            """
            SELECT count(*) FROM places p
            WHERE p.source = %(source)s
              AND NOT EXISTS (SELECT 1 FROM stage_places s WHERE s.source_id = p.source_id)
            """,
            {"source": source},
        )
        (not_in_run,) = cur.fetchone()

    return LoadStats(
        processed=len(places),
        added=added,
        updated=updated,
        unchanged=len(places) - added - updated,
        amenities_added=amenities_added,
        amenities_removed=amenities_removed,
        not_in_run=not_in_run,
    )


def run_import(source: str, url: str | None = None) -> LoadStats:
    """Transform the latest cached run and load it, recording a data_imports row."""
    if source != "osm":
        raise ValueError(f"unknown source {source!r}")
    run_dir = osm_transform.latest_complete_run()
    manifest, elements = osm_transform.read_run(run_dir)
    imported_at = datetime.now(UTC)
    result = osm_transform.transform_elements(elements, imported_at=imported_at)
    print(f"Run {run_dir.name} (OSM data as of {manifest.get('osm_data_as_of')}): ", end="")
    skipped = ", ".join(f"{reason} {n}" for reason, n in sorted(result.skipped.items()))
    print(f"{len(result.places)} places, skipped: {skipped or 'none'}")

    with psycopg.connect(url or database_url(), autocommit=True) as conn:
        with conn.transaction():
            (import_id,) = conn.execute(
                "INSERT INTO data_imports (source, imported_at) VALUES (%s, %s) RETURNING id",
                (source, imported_at),
            ).fetchone()
        try:
            with conn.transaction():
                stats = load_places(conn, result.places)
                conn.execute(
                    """
                    UPDATE data_imports
                    SET status = 'succeeded', finished_at = now(), records_processed = %s,
                        records_added = %s, records_updated = %s
                    WHERE id = %s
                    """,
                    (stats.processed, stats.added, stats.updated, import_id),
                )
        except Exception as exc:
            with conn.transaction():
                conn.execute(
                    "UPDATE data_imports SET status = 'failed', finished_at = now(), error = %s"
                    " WHERE id = %s",
                    (f"{type(exc).__name__}: {exc}", import_id),
                )
            raise
    print(f"data_imports id {import_id}: succeeded")
    return stats


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(prog="python -m ingestion.load", description=__doc__)
    parser.add_argument("source", choices=["osm"])
    args = parser.parse_args(argv)
    try:
        stats = run_import(args.source)
    except (FileNotFoundError, RuntimeError, psycopg.OperationalError) as exc:
        print(f"Load failed: {exc}", file=sys.stderr)
        return 1
    print(
        f"places: {stats.processed} processed, {stats.added} added, {stats.updated} updated,"
        f" {stats.unchanged} unchanged"
    )
    print(f"amenities: {stats.amenities_added} added, {stats.amenities_removed} removed")
    if stats.not_in_run:
        print(
            f"note: {stats.not_in_run} {args.source} places in the database are not in this run"
            " (deleted or changed in the source). They were left in place."
        )
    return 0


if __name__ == "__main__":
    sys.exit(main())
