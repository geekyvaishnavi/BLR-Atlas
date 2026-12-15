"""Load transformed places into Postgres. Ingestion is the only writer.

    uv run --project ingestion python -m ingestion.load osm
    uv run --project ingestion python -m ingestion.load localities
    uv run --project ingestion python -m ingestion.load wikimedia
    uv run --project ingestion python -m ingestion.load wikipedia
    uv run --project ingestion python -m ingestion.load trees

Upserts on (source, source_id), so re-running adds nothing new. All place and
amenity changes happen in one transaction; a data_imports row records each run
(committed separately, so a failed run is recorded too).

Rules:
- `locality` is never written by the upsert. assign_localities() sets it from
  the localities table after every load (places and localities alike), so a
  place always carries the locality whose area contains it.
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
from ingestion.sources import osm_localities, osm_trees, wikimedia, wikipedia
from ingestion.transform import localities as localities_transform
from ingestion.transform import osm as osm_transform
from ingestion.transform import trees as trees_transform
from ingestion.transform import wikimedia as wikimedia_transform
from ingestion.transform import wikipedia as wikipedia_transform
from ingestion.transform.localities import LocalityRecord
from ingestion.transform.osm import PlaceRecord
from ingestion.transform.trees import TreesResult
from ingestion.transform.wikimedia import ImageRecord, ImagesResult
from ingestion.transform.wikipedia import SummariesResult

# Columns compared to decide whether a place's content changed. Excludes
# locality (assign_localities owns it) and last_updated (bumped on every run).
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


def load_localities(
    conn: psycopg.Connection, localities: Sequence[LocalityRecord], *, loaded_at: datetime
) -> None:
    """Replace the localities table with these records. Does not commit.

    ingestion/localities.py is the full list, so localities missing from it are
    removed. Approximate areas become a circle of radius_m metres (on the
    sphere, via geography) around the centre.
    """
    if len({loc.slug for loc in localities}) != len(localities):
        raise ValueError("duplicate slug in localities")
    with conn.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(%s)", (_LOCK_KEY,))
        cur.execute(
            "DELETE FROM localities WHERE NOT (slug = ANY(%s))",
            ([loc.slug for loc in localities],),
        )
        for loc in localities:
            cur.execute(
                """
                WITH c AS (
                    SELECT ST_SetSRID(ST_MakePoint(%(lon)s, %(lat)s), 4326)::geography AS centre
                )
                INSERT INTO localities (
                    slug, name, source, source_id, source_url, licence, attribution,
                    area_kind, centre, centre_label, radius_m, boundary_geometry, last_updated
                )
                SELECT %(slug)s, %(name)s, %(source)s, %(source_id)s, %(source_url)s,
                       %(licence)s, %(attribution)s, %(area_kind)s, c.centre, %(centre_label)s,
                       %(radius_m)s::integer,
                       CASE WHEN %(wkt)s::text IS NULL
                            THEN ST_Multi(ST_Buffer(
                                     c.centre, %(radius_m)s::integer::float8, 'quad_segs=16'
                                 )::geometry)::geography
                            ELSE ST_Multi(ST_GeomFromText(%(wkt)s::text, 4326))::geography
                       END,
                       %(loaded_at)s
                FROM c
                ON CONFLICT (slug) DO UPDATE SET
                    name = EXCLUDED.name, source = EXCLUDED.source,
                    source_id = EXCLUDED.source_id, source_url = EXCLUDED.source_url,
                    licence = EXCLUDED.licence, attribution = EXCLUDED.attribution,
                    area_kind = EXCLUDED.area_kind, centre = EXCLUDED.centre,
                    centre_label = EXCLUDED.centre_label, radius_m = EXCLUDED.radius_m,
                    boundary_geometry = EXCLUDED.boundary_geometry,
                    last_updated = EXCLUDED.last_updated
                RETURNING ST_IsValid(boundary_geometry::geometry)
                """,
                {
                    "slug": loc.slug,
                    "name": loc.name,
                    "source": loc.source,
                    "source_id": loc.source_id,
                    "source_url": loc.source_url,
                    "licence": loc.licence,
                    "attribution": loc.attribution,
                    "area_kind": loc.area_kind,
                    "lon": loc.centre_longitude,
                    "lat": loc.centre_latitude,
                    "centre_label": loc.centre_label,
                    "radius_m": loc.radius_m,
                    "wkt": loc.boundary_wkt(),
                    "loaded_at": loaded_at,
                },
            )
            (valid,) = cur.fetchone()
            if not valid:
                raise ValueError(f"{loc.slug}: the OSM outline is not a valid polygon")


def assign_localities(conn: psycopg.Connection) -> dict[str, int]:
    """Set places.locality from the localities' areas. Does not commit.

    Circles can overlap, but a place has one locality: among the areas that
    contain it, the one whose centre is nearest. Places outside every area get
    NULL. Returns the place count per locality name.
    """
    with conn.cursor() as cur:
        cur.execute(
            """
            WITH best AS (
                SELECT DISTINCT ON (p.id) p.id, l.name
                FROM places p
                JOIN localities l ON ST_Covers(l.boundary_geometry, p.location_geometry)
                ORDER BY p.id, ST_Distance(l.centre, p.location_geometry), l.slug
            )
            UPDATE places p SET locality = best.name
            FROM places p2 LEFT JOIN best ON best.id = p2.id
            WHERE p.id = p2.id AND p.locality IS DISTINCT FROM best.name
            """
        )
        cur.execute("SELECT locality, count(*) FROM places WHERE locality IS NOT NULL GROUP BY 1")
        return dict(cur.fetchall())


IMAGE_COLUMNS = (
    "image_url",
    "source_url",
    "licence",
    "licence_url",
    "attribution",
    "source",
    "width",
    "height",
    "position",
)


@dataclass(frozen=True)
class ImageStats:
    place_images: int
    locality_images: int
    places_missing: int  # linked in the run but not in the database (load osm first)
    too_far: int = 0  # photos of a linked item far from the place: a wrong link


# A Wikidata item further than this from the place it's linked from is taken
# to be a wrong link (e.g. a same-named place elsewhere). Generous, because an
# item's coordinates may be a big park's centre or a rough estimate.
MAX_LINK_DISTANCE_M = 10_000
# SQL: the staged row's Wikidata item (s.item_*) is within MAX_LINK_DISTANCE_M of place p.
_NEAR_PLACE = """ST_DWithin(
    p.location_geometry,
    ST_SetSRID(ST_MakePoint(s.item_longitude, s.item_latitude), 4326)::geography,
    %(max_m)s
)"""


def load_images(
    conn: psycopg.Connection, images: ImagesResult, *, place_source: str = "osm"
) -> ImageStats:
    """Replace every photo from Wikimedia Commons with this run's. Does not commit.

    Photos carry nothing of ours (no edits, no verification), so the run's set
    simply replaces the old one. Places are matched on source_id among places
    from `place_source` (OSM); localities on slug.
    """
    sources = {
        r.source
        for records in [*images.places.values(), *images.localities.values()]
        for r in records
    }
    if sources - {wikimedia_transform.SOURCE}:
        raise ValueError(f"unexpected image sources {sorted(sources)}")
    source = wikimedia_transform.SOURCE

    def rows(owner: str, records: list[ImageRecord]):
        for r in records:
            yield [owner, *(getattr(r, c) for c in IMAGE_COLUMNS)]

    columns = _sql_list(IMAGE_COLUMNS)
    with conn.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(%s)", (_LOCK_KEY,))
        cur.execute(
            """
            DROP TABLE IF EXISTS pg_temp.stage_images;
            CREATE TEMP TABLE stage_images (
                owner text, image_url text, source_url text, licence text, licence_url text,
                attribution text, source text, width integer, height integer, position smallint,
                kind text, item_longitude float8, item_latitude float8
            ) ON COMMIT DROP;
            """
        )
        copy_sql = (
            f"COPY stage_images (owner, {columns}, kind, item_longitude, item_latitude) FROM STDIN"
        )
        with cur.copy(copy_sql) as copy:
            for kind, by_owner in (("place", images.places), ("locality", images.localities)):
                for owner, records in by_owner.items():
                    for record, row in zip(records, rows(owner, records), strict=True):
                        copy.write_row([*row, kind, record.item_longitude, record.item_latitude])

        cur.execute("DELETE FROM place_images WHERE source = %s", (source,))
        cur.execute("DELETE FROM locality_images WHERE source = %s", (source,))
        cur.execute(
            f"""
            INSERT INTO place_images (place_id, {columns})
            SELECT p.id, {_sql_list(IMAGE_COLUMNS, "s.")}
            FROM stage_images s
            JOIN places p ON p.source = %(place_source)s AND p.source_id = s.owner
            WHERE s.kind = 'place' AND (s.item_longitude IS NULL OR {_NEAR_PLACE})
            ON CONFLICT (place_id, image_url) DO NOTHING
            """,
            {"place_source": place_source, "max_m": MAX_LINK_DISTANCE_M},
        )
        place_images = cur.rowcount
        cur.execute(
            f"""
            SELECT count(*) FROM stage_images s
            JOIN places p ON p.source = %(place_source)s AND p.source_id = s.owner
            WHERE s.kind = 'place' AND s.item_longitude IS NOT NULL AND NOT {_NEAR_PLACE}
            """,
            {"place_source": place_source, "max_m": MAX_LINK_DISTANCE_M},
        )
        (too_far,) = cur.fetchone()
        cur.execute(
            f"""
            INSERT INTO locality_images (locality_id, {columns})
            SELECT l.id, {_sql_list(IMAGE_COLUMNS, "s.")}
            FROM stage_images s JOIN localities l ON l.slug = s.owner
            WHERE s.kind = 'locality'
            ON CONFLICT (locality_id, image_url) DO NOTHING
            """
        )
        locality_images = cur.rowcount
        cur.execute(
            """
            SELECT count(DISTINCT s.owner) FROM stage_images s
            WHERE s.kind = 'place' AND NOT EXISTS (
                SELECT 1 FROM places p WHERE p.source = %(place_source)s AND p.source_id = s.owner
            )
            """,
            {"place_source": place_source},
        )
        (places_missing,) = cur.fetchone()
    return ImageStats(place_images, locality_images, places_missing, too_far)


@dataclass(frozen=True)
class SummaryStats:
    summaries: int
    too_far: int  # the linked item is far from the place: a wrong link
    places_missing: int


def load_summaries(
    conn: psycopg.Connection, summaries: SummariesResult, *, place_source: str = "osm"
) -> SummaryStats:
    """Replace every summary from Wikipedia with this run's. Does not commit."""
    if {r.source for r in summaries.places.values()} - {wikipedia_transform.SOURCE}:
        raise ValueError("unexpected summary sources")
    with conn.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(%s)", (_LOCK_KEY,))
        cur.execute(
            """
            DROP TABLE IF EXISTS pg_temp.stage_summaries;
            CREATE TEMP TABLE stage_summaries (
                owner text, text text, source_url text, licence text, licence_url text,
                attribution text, source text, item_longitude float8, item_latitude float8
            ) ON COMMIT DROP;
            """
        )
        with cur.copy(f"COPY stage_summaries ({_sql_list(SUMMARY_STAGE)}) FROM STDIN") as copy:
            for owner, r in summaries.places.items():
                copy.write_row([owner, *(getattr(r, c) for c in SUMMARY_STAGE[1:])])
        cur.execute("DROP TABLE IF EXISTS pg_temp.stage_matched")
        cur.execute(
            f"""
            CREATE TEMP TABLE stage_matched ON COMMIT DROP AS
            SELECT p.id AS place_id, s.*, s.item_longitude IS NULL OR {_NEAR_PLACE} AS near
            FROM stage_summaries s
            JOIN places p ON p.source = %(place_source)s AND p.source_id = s.owner
            """,
            {"place_source": place_source, "max_m": MAX_LINK_DISTANCE_M},
        )
        cur.execute("DELETE FROM place_summaries WHERE source = %s", (wikipedia_transform.SOURCE,))
        cur.execute(
            """
            INSERT INTO place_summaries
                (place_id, text, source_url, licence, licence_url, attribution, source)
            SELECT place_id, text, source_url, licence, licence_url, attribution, source
            FROM stage_matched WHERE near
            ON CONFLICT (place_id) DO NOTHING
            """
        )
        added = cur.rowcount
        cur.execute("SELECT count(*) FROM stage_matched WHERE NOT near")
        (too_far,) = cur.fetchone()
        cur.execute("SELECT (SELECT count(*) FROM stage_summaries) - count(*) FROM stage_matched")
        (missing,) = cur.fetchone()
    return SummaryStats(added, too_far, missing)


SUMMARY_STAGE = (
    "owner",
    "text",
    "source_url",
    "licence",
    "licence_url",
    "attribution",
    "source",
    "item_longitude",
    "item_latitude",
)


def _recorded_import(source: str, processed: int, load, url: str | None):
    """Run `load(conn)` in a transaction, with a data_imports row recording how it went."""
    with psycopg.connect(url or database_url(), autocommit=True) as conn:
        with conn.transaction():
            (import_id,) = conn.execute(
                "INSERT INTO data_imports (source, imported_at) VALUES (%s, now()) RETURNING id",
                (source,),
            ).fetchone()
        try:
            with conn.transaction():
                stats, added = load(conn)
                conn.execute(
                    """
                    UPDATE data_imports
                    SET status = 'succeeded', finished_at = now(), records_processed = %s,
                        records_added = %s
                    WHERE id = %s
                    """,
                    (processed, added, import_id),
                )
        except Exception as exc:
            with conn.transaction():
                conn.execute(
                    "UPDATE data_imports SET status = 'failed', finished_at = now(), error = %s"
                    " WHERE id = %s",
                    (f"{type(exc).__name__}: {exc}", import_id),
                )
            raise
    return stats


def run_wikipedia_import(url: str | None = None) -> SummaryStats:
    """Transform the latest cached Wikipedia run and load it, recording a data_imports row."""
    run_dir = wikipedia.latest_complete_run()
    result = wikipedia_transform.transform_run(wikipedia_transform.read_run(run_dir))
    skipped = ", ".join(f"{reason} {n}" for reason, n in sorted(result.skipped.items()))
    print(
        f"Run {run_dir.name}: summaries for {len(result.places)} places;"
        f" skipped: {skipped or 'none'}"
    )

    def load(conn):
        stats = load_summaries(conn, result)
        return stats, stats.summaries

    return _recorded_import("wikipedia", len(result.places), load, url)


def run_wikimedia_import(url: str | None = None) -> ImageStats:
    """Transform the latest cached Wikimedia run and load it, recording a data_imports row."""
    run_dir = wikimedia.latest_complete_run()
    result = wikimedia_transform.transform_run(wikimedia_transform.read_run(run_dir))
    skipped = ", ".join(f"{reason} {n}" for reason, n in sorted(result.skipped.items()))
    print(
        f"Run {run_dir.name}: photos for {len(result.places)} places and"
        f" {len(result.localities)} localities; skipped: {skipped or 'none'}"
    )
    processed = sum(len(v) for v in [*result.places.values(), *result.localities.values()])

    def load(conn):
        stats = load_images(conn, result)
        return stats, stats.place_images + stats.locality_images

    return _recorded_import("wikimedia", processed, load, url)


TREE_COLUMNS = (
    "source",
    "source_id",
    "source_url",
    "licence",
    "attribution",
    "latitude",
    "longitude",
    "height_m",
    "crown_diameter_m",
    "form",
    "species",
)


def load_trees(conn: psycopg.Connection, trees: TreesResult, *, loaded_at: datetime) -> int:
    """Replace every tree from this run's source with the run's trees. Does not commit.

    Trees carry nothing of ours, and nothing refers to them, so a run simply
    replaces the last one.
    """
    sources = {t.source for t in trees.trees}
    with conn.cursor() as cur:
        cur.execute("SELECT pg_advisory_xact_lock(%s)", (_LOCK_KEY,))
        for source in sources or {trees_transform.SOURCE}:
            cur.execute("DELETE FROM trees WHERE source = %s", (source,))
        columns = _sql_list(TREE_COLUMNS)
        with cur.copy(f"COPY trees ({columns}, last_updated) FROM STDIN") as copy:
            for tree in trees.trees:
                copy.write_row([*(getattr(tree, c) for c in TREE_COLUMNS), loaded_at])
    return len(trees.trees)


def run_trees_import(url: str | None = None) -> int:
    """Transform the latest cached trees run and load it, recording a data_imports row."""
    run_dir = osm_trees.latest_complete_run()
    result = trees_transform.transform_elements(osm_trees.read_run(run_dir))
    skipped = ", ".join(f"{reason} {n}" for reason, n in sorted(result.skipped.items()))
    print(f"Run {run_dir.name}: {len(result.trees)} trees; skipped: {skipped or 'none'}")

    def load(conn):
        added = load_trees(conn, result, loaded_at=datetime.now(UTC))
        return added, added

    return _recorded_import("osm_trees", len(result.trees), load, url)


def run_localities_import(url: str | None = None) -> dict[str, int]:
    """Load the latest cached localities run and reassign places, in one transaction."""
    run_dir = osm_localities.latest_complete_run()
    records = localities_transform.transform_run(localities_transform.read_run(run_dir))
    print(f"Run {run_dir.name}: {len(records)} localities")
    with psycopg.connect(url or database_url()) as conn:
        load_localities(conn, records, loaded_at=datetime.now(UTC))
        counts = assign_localities(conn)
        conn.commit()
    return counts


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
                assign_localities(conn)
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
    parser.add_argument("source", choices=["osm", "localities", "wikimedia", "wikipedia", "trees"])
    args = parser.parse_args(argv)
    if args.source == "wikimedia":
        try:
            image_stats = run_wikimedia_import()
        except (FileNotFoundError, psycopg.OperationalError) as exc:
            print(f"Load failed: {exc}", file=sys.stderr)
            return 1
        print(
            f"photos: {image_stats.place_images} on places,"
            f" {image_stats.locality_images} on localities"
        )
        if image_stats.too_far:
            print(
                f"skipped {image_stats.too_far}: the linked Wikidata item is over"
                f" {MAX_LINK_DISTANCE_M // 1000} km from the place, so the OSM link looks wrong"
            )
        if image_stats.places_missing:
            print(
                f"note: {image_stats.places_missing} linked places aren't in the database;"
                " run `ingestion.load osm` first."
            )
        return 0
    if args.source == "trees":
        try:
            count = run_trees_import()
        except (FileNotFoundError, psycopg.OperationalError) as exc:
            print(f"Load failed: {exc}", file=sys.stderr)
            return 1
        print(f"trees: {count}")
        return 0
    if args.source == "wikipedia":
        try:
            summary_stats = run_wikipedia_import()
        except (FileNotFoundError, psycopg.OperationalError) as exc:
            print(f"Load failed: {exc}", file=sys.stderr)
            return 1
        print(f"summaries: {summary_stats.summaries} places")
        if summary_stats.too_far:
            print(
                f"skipped {summary_stats.too_far}: the linked Wikidata item is over"
                f" {MAX_LINK_DISTANCE_M // 1000} km from the place, so the OSM link looks wrong"
            )
        if summary_stats.places_missing:
            print(
                f"note: {summary_stats.places_missing} linked places aren't in the database;"
                " run `ingestion.load osm` first."
            )
        return 0
    if args.source == "localities":
        try:
            counts = run_localities_import()
        except (
            FileNotFoundError,
            localities_transform.LocalityDataError,
            psycopg.OperationalError,
        ) as exc:
            print(f"Load failed: {exc}", file=sys.stderr)
            return 1
        for name, n in sorted(counts.items()):
            print(f"  {name}: {n} places")
        print(f"{sum(counts.values())} places assigned to a locality")
        return 0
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
