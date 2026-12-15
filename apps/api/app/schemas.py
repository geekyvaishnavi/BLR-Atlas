"""Response models. Missing data is null, never a placeholder; the UI hides it."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, Field


# --- /places (GeoJSON) ---------------------------------------------------------
class PointGeometry(BaseModel):
    type: Literal["Point"] = "Point"
    coordinates: tuple[float, float] = Field(description="[longitude, latitude]")


class PlaceFeatureProperties(BaseModel):
    id: int
    name: str
    category: str


class PlaceFeature(BaseModel):
    type: Literal["Feature"] = "Feature"
    id: int
    geometry: PointGeometry
    properties: PlaceFeatureProperties


class PlaceFeatureCollection(BaseModel):
    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[PlaceFeature]
    truncated: bool = Field(description="True if more places matched than `limit`.")


# --- /places/{id} ----------------------------------------------------------------
class Amenity(BaseModel):
    amenity: str
    value: str
    source: str
    verified: bool


class Image(BaseModel):
    """A photo with what crediting it needs. Shown with its author and licence, linked."""

    image_url: str
    source_url: str = Field(description="The photo's page, e.g. on Wikimedia Commons.")
    licence: str = Field(description='As the source names it, e.g. "CC BY-SA 4.0".')
    licence_url: str | None = Field(description="None for public domain.")
    attribution: str = Field(description="The author, as the source states it.")
    source: str
    width: int | None
    height: int | None


class Summary(BaseModel):
    """A few sentences about the place from another source, shown with its credit."""

    text: str = Field(description="Plain text; paragraphs separated by newlines.")
    source_url: str = Field(description="The article it comes from.")
    licence: str
    licence_url: str
    attribution: str
    source: str = Field(description='e.g. "wikipedia"')


class HoursInterval(BaseModel):
    day: int = Field(ge=0, le=6, description="0 = Monday")
    opens: int = Field(description="Minutes after midnight.")
    closes: int = Field(
        description="Minutes after midnight; over 1440 when it closes after midnight."
    )


class PlaceDetail(BaseModel):
    id: int
    name: str
    category: str
    category_label: str
    subcategory: str | None
    description: str | None
    address: str | None
    locality: str | None
    latitude: float
    longitude: float
    website: str | None
    phone: str | None
    opening_hours: str | None = Field(description="Raw OSM opening_hours syntax.")
    weekly_hours: list[HoursInterval] | None = Field(
        description="opening_hours as a weekly schedule (Bengaluru time), when its form is"
        " understood; null otherwise, and then nothing is said about being open. An empty"
        " list means closed every day."
    )
    amenities: list[Amenity]
    images: list[Image] = Field(description="Wikidata's chosen image first.")
    summary: Summary | None = Field(
        description="From the Wikipedia article OSM links to (via Wikidata), when there is one."
    )
    source: str
    source_id: str
    source_url: str
    licence: str
    attribution: str
    last_updated: datetime


# --- /search -------------------------------------------------------------------------
class PlaceSuggestion(BaseModel):
    id: int
    name: str
    category: str
    address: str | None
    locality: str | None
    latitude: float
    longitude: float


class LocalitySuggestion(BaseModel):
    slug: str
    name: str


class CategorySuggestion(BaseModel):
    id: str
    label: str


class SearchResults(BaseModel):
    query: str
    places: list[PlaceSuggestion]
    localities: list[LocalitySuggestion]
    categories: list[CategorySuggestion]


# --- /localities ----------------------------------------------------------------------
class CategoryCount(BaseModel):
    category: str
    label: str
    count: int


AreaKind = Literal["boundary", "approximate"]


class LocalitySummary(BaseModel):
    slug: str
    name: str
    area_kind: AreaKind = Field(
        description='"boundary": a complete OSM outline. "approximate": a circle around an OSM'
        " point; the UI must say so."
    )
    place_count: int


class MultiPolygonGeometry(BaseModel):
    type: Literal["MultiPolygon"] = "MultiPolygon"
    coordinates: list[list[list[tuple[float, float]]]] = Field(
        description="GeoJSON MultiPolygon rings of [longitude, latitude]"
    )


class LocalityDetail(BaseModel):
    slug: str
    name: str
    area_kind: AreaKind
    area: MultiPolygonGeometry = Field(description="The area places are matched against.")
    bbox: tuple[float, float, float, float] = Field(description="[west, south, east, north]")
    centre: tuple[float, float] = Field(description="[longitude, latitude] of the OSM point")
    centre_label: str | None = Field(
        description="What the centre is, when it isn't the locality's own OSM point."
    )
    radius_m: int | None = Field(description="Radius of an approximate area, in metres.")
    source: str
    source_id: str
    source_url: str
    licence: str
    attribution: str
    last_updated: datetime
    place_count: int
    category_counts: list[CategoryCount]
    images: list[Image] = Field(
        description="Cover photo, from the Wikidata item of the locality's own OSM place."
    )


# --- /meta ----------------------------------------------------------------------------
class FilterOption(BaseModel):
    key: str
    label: str
    categories: list[str]
    count: int = Field(description="Places in the requested categories that match.")


class CuisineOption(BaseModel):
    value: str
    count: int


class AvailableFilters(BaseModel):
    categories: list[str]
    filters: list[FilterOption]
    cuisines: list[CuisineOption]


class ImportInfo(BaseModel):
    imported_at: datetime
    finished_at: datetime | None


class SourceInfo(BaseModel):
    source: str
    licence: str
    attribution: str
    place_count: int
    last_import: ImportInfo | None


# --- /trees ------------------------------------------------------------------------
class TreeProperties(BaseModel):
    height_m: float | None = Field(description="As tagged in OSM; null if not.")
    crown_diameter_m: float | None = Field(description="As tagged in OSM; null if not.")
    form: Literal["broadleaved", "needleleaved", "palm"] | None


class TreeFeature(BaseModel):
    type: Literal["Feature"] = "Feature"
    id: int
    geometry: PointGeometry
    properties: TreeProperties


class TreeFeatureCollection(BaseModel):
    type: Literal["FeatureCollection"] = "FeatureCollection"
    features: list[TreeFeature]
    truncated: bool = Field(description="True if more trees matched than `limit`.")
    licence: str = "ODbL-1.0"
    attribution: str = "© OpenStreetMap contributors"
