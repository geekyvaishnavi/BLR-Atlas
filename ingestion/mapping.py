"""OSM tag mapping from ingestion/README.md §4–§5, as data.

The fetcher builds its Overpass queries from CATEGORY_RULES and the transform
matches elements against the same rules, so the two can't drift apart.
Change the README first, then this file.
"""

from __future__ import annotations

from dataclasses import dataclass

SOURCE = "osm"
LICENCE = "ODbL-1.0"
ATTRIBUTION = "© OpenStreetMap contributors"

# Gardens and swimming pools are mostly private in Bengaluru (README §4).
NON_PUBLIC_ACCESS = ("private", "no")


@dataclass(frozen=True)
class Rule:
    category: str
    key: str
    values: tuple[str, ...]
    public_only: bool = False  # exclude access=private/no

    def match(self, tags: dict[str, str]) -> str | None:
        """The matched tag value (used as subcategory), or None."""
        value = tags.get(self.key)
        if value not in self.values:
            return None
        if self.public_only and tags.get("access") in NON_PUBLIC_ACCESS:
            return None
        return value


# Listed in precedence order (README §4): when an element matches several
# rules, the first wins. Specific purposes beat generic ones.
CATEGORY_RULES: tuple[Rule, ...] = (
    Rule("museum", "tourism", ("museum", "gallery")),
    Rule("library", "amenity", ("library",)),
    Rule("bookstore", "shop", ("books",)),
    Rule("cafe", "amenity", ("cafe",)),
    Rule("restaurant", "amenity", ("restaurant", "fast_food", "food_court")),
    Rule("entertainment", "amenity", ("cinema", "theatre", "arts_centre")),
    Rule("entertainment", "leisure", ("bowling_alley", "amusement_arcade")),
    Rule("entertainment", "tourism", ("theme_park",)),
    Rule(
        "sports",
        "leisure",
        ("sports_centre", "fitness_centre", "stadium", "golf_course", "pitch"),
    ),
    Rule("sports", "leisure", ("swimming_pool",), public_only=True),
    Rule("sports", "sport", ("climbing",)),
    Rule("attraction", "tourism", ("attraction", "viewpoint", "zoo")),
    Rule("attraction", "historic", ("monument", "fort", "castle")),
    Rule("shopping", "shop", ("mall", "department_store")),
    Rule("shopping", "amenity", ("marketplace",)),
    Rule("park", "leisure", ("park",)),
    Rule("park", "leisure", ("garden",), public_only=True),
)


def categorise(tags: dict[str, str]) -> tuple[str, str] | None:
    """(category, subcategory) by precedence, or None if no rule matches."""
    for rule in CATEGORY_RULES:
        value = rule.match(tags)
        if value is not None:
            return rule.category, value
    return None


@dataclass(frozen=True)
class AmenityRule:
    amenity: str  # our key in place_amenities
    tag: str  # OSM tag
    categories: frozenset[str] | None  # None = all categories
    multi_value: bool = False  # split on ";" into one row per value (README Q8)


_FOOD = frozenset({"cafe", "restaurant"})

# README §5. Only amenities stated directly by a tag on the element itself.
AMENITY_RULES: tuple[AmenityRule, ...] = (
    AmenityRule("outdoor_seating", "outdoor_seating", _FOOD),
    AmenityRule("takeaway", "takeaway", _FOOD),
    AmenityRule("internet_access", "internet_access", frozenset({"cafe"})),
    AmenityRule("wheelchair", "wheelchair", None),
    AmenityRule("cuisine", "cuisine", _FOOD, multi_value=True),
    AmenityRule("diet_vegetarian", "diet:vegetarian", _FOOD),
    AmenityRule("diet_vegan", "diet:vegan", frozenset({"restaurant"})),
)
