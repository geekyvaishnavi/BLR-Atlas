"""SQLAlchemy models for PRODUCT.md §8.

The schema itself is owned by the Alembic migrations in db/migrations; these
models mirror it. Change both together.
"""

from datetime import datetime

from geoalchemy2 import Geography, WKBElement
from sqlalchemy import (
    REAL,
    BigInteger,
    Boolean,
    CheckConstraint,
    Computed,
    DateTime,
    Double,
    ForeignKey,
    Index,
    Integer,
    MetaData,
    SmallInteger,
    Text,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column, relationship

from app.geo import BENGALURU_BBOX

# Must match apps/web/lib/categories.ts.
CATEGORY_IDS = (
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
    "lake",
)

IMPORT_STATUSES = ("running", "succeeded", "failed")

# How a locality's area was drawn (ingestion/README.md §11).
AREA_KINDS = ("boundary", "approximate")

# Predictable constraint/index names, so migrations can refer to them.
NAMING_CONVENTION = {
    "ix": "ix_%(table_name)s_%(column_0_N_name)s",
    "uq": "uq_%(table_name)s_%(column_0_N_name)s",
    "ck": "ck_%(table_name)s_%(constraint_name)s",
    "fk": "fk_%(table_name)s_%(column_0_name)s_%(referred_table_name)s",
    "pk": "pk_%(table_name)s",
}


def _in_list(column: str, values: tuple[str, ...]) -> str:
    return f"{column} IN ({', '.join(repr(v) for v in values)})"


class Base(DeclarativeBase):
    metadata = MetaData(naming_convention=NAMING_CONVENTION)


class Place(Base):
    __tablename__ = "places"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    # Where the record came from, e.g. source="osm", source_id="node/123".
    source: Mapped[str] = mapped_column(Text)
    source_id: Mapped[str] = mapped_column(Text)
    source_url: Mapped[str] = mapped_column(Text)
    licence: Mapped[str] = mapped_column(Text)  # e.g. "ODbL-1.0"
    attribution: Mapped[str] = mapped_column(Text)  # e.g. "© OpenStreetMap contributors"

    name: Mapped[str] = mapped_column(Text)
    category: Mapped[str] = mapped_column(Text)
    subcategory: Mapped[str | None] = mapped_column(Text)
    description: Mapped[str | None] = mapped_column(Text)
    address: Mapped[str | None] = mapped_column(Text)
    locality: Mapped[str | None] = mapped_column(Text)

    latitude: Mapped[float] = mapped_column(Double)
    longitude: Mapped[float] = mapped_column(Double)
    # Derived from latitude/longitude by Postgres, so the two can never disagree.
    location_geometry: Mapped[WKBElement] = mapped_column(
        Geography("POINT", srid=4326, spatial_index=False),
        Computed(
            "(ST_SetSRID(ST_MakePoint(longitude, latitude), 4326))::geography",
            persisted=True,
        ),
    )

    website: Mapped[str | None] = mapped_column(Text)
    phone: Mapped[str | None] = mapped_column(Text)
    opening_hours: Mapped[str | None] = mapped_column(Text)  # raw OSM opening_hours syntax

    # When our copy was last refreshed from the source (set by ingestion).
    last_updated: Mapped[datetime] = mapped_column(DateTime(timezone=True))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    amenities: Mapped[list["PlaceAmenity"]] = relationship(
        back_populates="place", cascade="all, delete-orphan", passive_deletes=True
    )
    images: Mapped[list["PlaceImage"]] = relationship(
        back_populates="place",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="PlaceImage.position",
    )
    summary: Mapped["PlaceSummary | None"] = relationship(
        back_populates="place", cascade="all, delete-orphan", passive_deletes=True
    )

    __table_args__ = (
        UniqueConstraint("source", "source_id"),
        CheckConstraint(_in_list("category", CATEGORY_IDS), name="category_known"),
        CheckConstraint(
            f"latitude BETWEEN {BENGALURU_BBOX.south} AND {BENGALURU_BBOX.north}"
            f" AND longitude BETWEEN {BENGALURU_BBOX.west} AND {BENGALURU_BBOX.east}",
            name="within_bengaluru",
        ),
        Index("ix_places_location_geometry", "location_geometry", postgresql_using="gist"),
        Index("ix_places_category", "category"),
        Index("ix_places_locality", "locality"),
        Index(
            "ix_places_name_trgm",
            "name",
            postgresql_using="gin",
            postgresql_ops={"name": "gin_trgm_ops"},
        ),
        Index(
            "ix_places_locality_trgm",
            "locality",
            postgresql_using="gin",
            postgresql_ops={"locality": "gin_trgm_ops"},
        ),
    )


class PlaceAmenity(Base):
    __tablename__ = "place_amenities"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"))
    amenity: Mapped[str] = mapped_column(Text)  # e.g. "outdoor_seating", "cuisine"
    # Source value as-is, e.g. "yes", "south_indian". Multi-value tags such as
    # OSM cuisine=indian;chinese are stored one row per value.
    value: Mapped[str] = mapped_column(Text)
    source: Mapped[str] = mapped_column(Text)
    # Every row is *sourced* (it comes from `source`). `verified` is True only
    # when we have checked the fact ourselves; all imported data is False
    # (PRODUCT.md §5.4 Wi-Fi "only when verified or sourced"; ingestion/README.md Q7).
    verified: Mapped[bool] = mapped_column(Boolean, server_default="false")

    place: Mapped[Place] = relationship(back_populates="amenities")

    __table_args__ = (
        # Also serves as the index for place_id lookups (leading column).
        UniqueConstraint("place_id", "amenity", "value", "source"),
        Index("ix_place_amenities_amenity_value", "amenity", "value"),
    )


class ImageColumns:
    """A photo and what crediting it needs (ingestion/README.md §12)."""

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    image_url: Mapped[str] = mapped_column(Text)  # the file itself, at display size
    source_url: Mapped[str] = mapped_column(Text)  # its page, e.g. on Wikimedia Commons
    licence: Mapped[str] = mapped_column(Text)  # e.g. "CC BY-SA 4.0"
    licence_url: Mapped[str | None] = mapped_column(Text)  # none for public domain
    attribution: Mapped[str] = mapped_column(Text)  # the author, as the source states it
    source: Mapped[str] = mapped_column(Text)  # e.g. "wikimedia_commons"
    width: Mapped[int | None] = mapped_column(Integer)
    height: Mapped[int | None] = mapped_column(Integer)
    position: Mapped[int] = mapped_column(SmallInteger, server_default="0")  # 0 shows first


class PlaceImage(ImageColumns, Base):
    __tablename__ = "place_images"

    place_id: Mapped[int] = mapped_column(ForeignKey("places.id", ondelete="CASCADE"))
    place: Mapped[Place] = relationship(back_populates="images")

    __table_args__ = (UniqueConstraint("place_id", "image_url"),)


class PlaceSummary(Base):
    """The opening of the place's Wikipedia article (ingestion/README.md §13)."""

    __tablename__ = "place_summaries"

    place_id: Mapped[int] = mapped_column(
        BigInteger, ForeignKey("places.id", ondelete="CASCADE"), primary_key=True
    )
    text: Mapped[str] = mapped_column(Text)
    source_url: Mapped[str] = mapped_column(Text)  # the article
    licence: Mapped[str] = mapped_column(Text)  # "CC BY-SA 4.0"
    licence_url: Mapped[str] = mapped_column(Text)
    attribution: Mapped[str] = mapped_column(Text)  # "Wikipedia contributors"
    source: Mapped[str] = mapped_column(Text)  # "wikipedia"
    place: Mapped[Place] = relationship(back_populates="summary")


class Locality(Base):
    """A neighbourhood from PRODUCT.md §5.6, written by ingestion (README §11).

    A place belongs to a locality when places.locality equals its name.
    """

    __tablename__ = "localities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    name: Mapped[str] = mapped_column(Text, unique=True)
    slug: Mapped[str] = mapped_column(Text, unique=True)
    # The area used: a complete OSM outline, or a circle of radius_m around
    # centre when area_kind is "approximate".
    boundary_geometry: Mapped[WKBElement] = mapped_column(
        Geography("MULTIPOLYGON", srid=4326, spatial_index=False)
    )
    area_kind: Mapped[str] = mapped_column(Text)
    centre: Mapped[WKBElement] = mapped_column(Geography("POINT", srid=4326, spatial_index=False))
    # What the centre is, when it isn't the locality's own OSM point.
    centre_label: Mapped[str | None] = mapped_column(Text)
    radius_m: Mapped[int | None] = mapped_column(Integer)
    # The OSM element the area comes from, e.g. "relation/17168010".
    source: Mapped[str] = mapped_column(Text)
    source_id: Mapped[str] = mapped_column(Text)
    source_url: Mapped[str] = mapped_column(Text)
    licence: Mapped[str] = mapped_column(Text)
    attribution: Mapped[str] = mapped_column(Text)
    last_updated: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    __table_args__ = (
        CheckConstraint(_in_list("area_kind", AREA_KINDS), name="area_kind_known"),
        CheckConstraint(
            "(area_kind = 'approximate') = (radius_m IS NOT NULL)"
            " AND (radius_m IS NULL OR radius_m > 0)",
            name="radius_only_when_approximate",
        ),
        Index("ix_localities_boundary_geometry", "boundary_geometry", postgresql_using="gist"),
    )

    images: Mapped[list["LocalityImage"]] = relationship(
        back_populates="locality",
        cascade="all, delete-orphan",
        passive_deletes=True,
        order_by="LocalityImage.position",
    )


class LocalityImage(ImageColumns, Base):
    """A locality's cover photo. Only from its own OSM place's Wikidata item (README §12)."""

    __tablename__ = "locality_images"

    locality_id: Mapped[int] = mapped_column(ForeignKey("localities.id", ondelete="CASCADE"))
    locality: Mapped[Locality] = relationship(back_populates="images")

    __table_args__ = (UniqueConstraint("locality_id", "image_url"),)


class DataImport(Base):
    __tablename__ = "data_imports"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    source: Mapped[str] = mapped_column(Text)
    imported_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), server_default=func.now()
    )
    finished_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True))
    records_processed: Mapped[int] = mapped_column(Integer, server_default="0")
    records_added: Mapped[int] = mapped_column(Integer, server_default="0")
    records_updated: Mapped[int] = mapped_column(Integer, server_default="0")
    status: Mapped[str] = mapped_column(Text, server_default="running")
    error: Mapped[str | None] = mapped_column(Text)

    __table_args__ = (
        CheckConstraint(_in_list("status", IMPORT_STATUSES), name="status_known"),
        Index("ix_data_imports_source_imported_at", "source", "imported_at"),
    )


TREE_FORMS = ("broadleaved", "needleleaved", "palm")


class Tree(Base):
    """A tree mapped in OSM, drawn on the 3D map (ingestion/README.md §14)."""

    __tablename__ = "trees"

    id: Mapped[int] = mapped_column(BigInteger, primary_key=True)
    source: Mapped[str] = mapped_column(Text)
    source_id: Mapped[str] = mapped_column(Text)
    source_url: Mapped[str] = mapped_column(Text)
    licence: Mapped[str] = mapped_column(Text)
    attribution: Mapped[str] = mapped_column(Text)
    latitude: Mapped[float] = mapped_column(Double)
    longitude: Mapped[float] = mapped_column(Double)
    location_geometry: Mapped[WKBElement] = mapped_column(
        Geography("POINT", srid=4326, spatial_index=False),
        Computed(
            "(ST_SetSRID(ST_MakePoint(longitude, latitude), 4326))::geography",
            persisted=True,
        ),
    )
    # As OSM states them; null when not tagged.
    height_m: Mapped[float | None] = mapped_column(REAL)
    crown_diameter_m: Mapped[float | None] = mapped_column(REAL)
    form: Mapped[str | None] = mapped_column(Text)  # broadleaved, needleleaved or palm
    species: Mapped[str | None] = mapped_column(Text)  # scientific name
    last_updated: Mapped[datetime] = mapped_column(DateTime(timezone=True))

    __table_args__ = (
        UniqueConstraint("source", "source_id"),
        CheckConstraint(
            f"latitude BETWEEN {BENGALURU_BBOX.south} AND {BENGALURU_BBOX.north}"
            f" AND longitude BETWEEN {BENGALURU_BBOX.west} AND {BENGALURU_BBOX.east}",
            name="within_bengaluru",
        ),
        CheckConstraint(_in_list("form", TREE_FORMS), name="form_known"),
        Index("ix_trees_location_geometry", "location_geometry", postgresql_using="gist"),
    )
