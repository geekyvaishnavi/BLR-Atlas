"""Categories and amenity filters the API exposes.

Labels must match apps/web/lib/categories.ts (tests/test_schema_consistency.py).
Filters follow ingestion/README.md §5: each matches stored amenity values
exactly as OSM writes them, and applies only to the categories listed there.
"""

from dataclasses import dataclass

from app.models import CATEGORY_IDS

CATEGORY_LABELS: dict[str, str] = {
    "cafe": "Cafes",
    "restaurant": "Restaurants",
    "park": "Parks",
    "bookstore": "Bookstores",
    "library": "Libraries",
    "attraction": "Tourist attractions",
    "shopping": "Shopping",
    "museum": "Museums",
    "entertainment": "Entertainment",
    "sports": "Sports and activities",
    "coworking": "Coworking spaces",
    "bakery": "Bakeries and desserts",
    "bar": "Bars and pubs",
    "hotel": "Hotels and stays",
    "lake": "Lakes",
}
assert tuple(CATEGORY_LABELS) == CATEGORY_IDS


@dataclass(frozen=True)
class AmenityFilter:
    key: str  # used in ?amenities=
    label: str
    amenity: str  # place_amenities.amenity
    values: tuple[str, ...]  # place_amenities.value that count as "has it"
    categories: tuple[str, ...]  # where the filter is offered


AMENITY_FILTERS: tuple[AmenityFilter, ...] = (
    AmenityFilter(
        "outdoor_seating",
        "Outdoor seating",
        "outdoor_seating",
        ("yes",),
        ("cafe", "restaurant", "bakery", "bar"),
    ),
    # takeaway=only means the place does takeaway (and nothing else).
    AmenityFilter(
        "takeaway", "Takeaway", "takeaway", ("yes", "only"), ("cafe", "restaurant", "bakery")
    ),
    # README Q7: OSM internet_access=wlan is sourced Wi-Fi; other values aren't Wi-Fi.
    AmenityFilter(
        "wifi", "Wi-Fi", "internet_access", ("wlan",), ("cafe", "coworking", "hotel")
    ),
    # Only "yes": OSM "limited" means partly accessible, which isn't the same claim.
    AmenityFilter(
        "wheelchair",
        "Wheelchair accessible",
        "wheelchair",
        ("yes",),
        ("cafe", "restaurant", "park", "lake"),
    ),
    AmenityFilter(
        "vegetarian", "Vegetarian options", "diet_vegetarian", ("yes", "only"), ("restaurant",)
    ),
)
FILTERS_BY_KEY = {f.key: f for f in AMENITY_FILTERS}

# Cuisine is a multi-value facet rather than an on/off filter.
CUISINE_AMENITY = "cuisine"
CUISINE_CATEGORIES = ("cafe", "restaurant")
