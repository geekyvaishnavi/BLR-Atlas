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
    # Other keys the element must have (any value), e.g. ("highway",).
    requires: tuple[str, ...] = ()
    # Stored instead of the matched value, when that value says nothing useful.
    subcategory: str | None = None

    def match(self, tags: dict[str, str]) -> str | None:
        """The subcategory if the tags match (by default the matched value), or None."""
        value = tags.get(self.key)
        if value not in self.values:
            return None
        if self.public_only and tags.get("access") in NON_PUBLIC_ACCESS:
            return None
        if any(key not in tags for key in self.requires):
            return None
        return self.subcategory or value


# Listed in precedence order (README §4): when an element matches several
# rules, the first wins. Specific purposes beat generic ones.
CATEGORY_RULES: tuple[Rule, ...] = (
    Rule("museum", "tourism", ("museum", "gallery")),
    Rule("library", "amenity", ("library",)),
    Rule("bookstore", "shop", ("books",)),
    Rule("coworking", "amenity", ("coworking_space",)),
    Rule("coworking", "office", ("coworking",)),
    Rule("cafe", "amenity", ("cafe",)),
    Rule("restaurant", "amenity", ("restaurant", "fast_food", "food_court")),
    Rule("bar", "amenity", ("bar", "pub")),
    Rule("bakery", "shop", ("bakery",)),
    Rule("bakery", "amenity", ("ice_cream",)),
    Rule("cafe", "shop", ("coffee", "tea")),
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
    Rule("hotel", "tourism", ("hotel",)),
    Rule("attraction", "tourism", ("attraction", "viewpoint", "zoo")),
    Rule("attraction", "historic", ("monument", "fort", "castle")),
    Rule("shopping", "shop", ("mall", "department_store")),
    Rule("shopping", "amenity", ("marketplace",)),
    # Streets OSM tags as lined with shops (README Q12). OSM has no "shopping
    # street" tag; abutters=retail is the closest, and we use nothing weaker.
    Rule("shopping", "abutters", ("retail",), requires=("highway",), subcategory="shopping_street"),
    # Every named water=lake/reservoir in Bengaluru is also natural=water (README Q11).
    Rule("lake", "water", ("lake", "reservoir")),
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
    AmenityRule("outdoor_seating", "outdoor_seating", _FOOD | {"bakery", "bar"}),
    AmenityRule("takeaway", "takeaway", _FOOD | {"bakery"}),
    AmenityRule("internet_access", "internet_access", frozenset({"cafe", "coworking", "hotel"})),
    AmenityRule("wheelchair", "wheelchair", None),
    AmenityRule("cuisine", "cuisine", _FOOD, multi_value=True),
    AmenityRule("diet_vegetarian", "diet:vegetarian", _FOOD),
    AmenityRule("diet_vegan", "diet:vegan", frozenset({"restaurant"})),
)
