"""The localities from PRODUCT.md §5.6 and where each one's area comes from.

Approved approach (ingestion/README.md §11): a locality uses its OSM outline
when OSM has a complete one, otherwise an *approximate* circle around an OSM
point. This file holds our choices only (which OSM element, which radius);
every coordinate and outline is fetched from OSM.

Elements are pinned by ID, not looked up by name: OSM has a second
"Indiranagar" node in west Bengaluru (node/7413376559), and names change.
`osm_name` is the name the element had when it was chosen; the transform
refuses to run if it no longer matches, so a re-tagged element gets reviewed.
"""

from __future__ import annotations

from dataclasses import dataclass


@dataclass(frozen=True)
class LocalityConfig:
    slug: str
    name: str  # display name, as in PRODUCT.md §5.6
    centre_node: int  # OSM node used as the centre
    osm_name: str  # that node's OSM `name` when it was chosen
    radius_m: int | None = None  # approximate circle; None when boundary_relation is set
    boundary_relation: int | None = None  # complete OSM outline
    # What the centre is, when it isn't simply the locality's own OSM point.
    centre_label: str | None = None

    def __post_init__(self) -> None:
        if (self.radius_m is None) == (self.boundary_relation is None):
            raise ValueError(f"{self.slug}: set exactly one of radius_m and boundary_relation")


DEFAULT_RADIUS_M = 1500

LOCALITIES: tuple[LocalityConfig, ...] = (
    LocalityConfig("indiranagar", "Indiranagar", 448991617, "Indiranagar", DEFAULT_RADIUS_M),
    LocalityConfig("koramangala", "Koramangala", 429918282, "Koramangala", DEFAULT_RADIUS_M),
    # Complete outline (place=suburb relation, traced from BDA layout maps).
    LocalityConfig("hsr-layout", "HSR Layout", 456016994, "HSR Layout", boundary_relation=17168010),
    # Much larger than the inner-city localities.
    LocalityConfig("whitefield", "Whitefield", 377219489, "Whitefield", 2500),
    LocalityConfig("jayanagar", "Jayanagar", 429853334, "Jayanagar", DEFAULT_RADIUS_M),
    LocalityConfig("jp-nagar", "JP Nagar", 429853335, "JP Nagar", DEFAULT_RADIUS_M),
    LocalityConfig("btm-layout", "BTM Layout", 447032046, "BTM Layout", DEFAULT_RADIUS_M),
    # MG Road is a road, not an area: a smaller circle around its metro station.
    LocalityConfig(
        "mg-road",
        "MG Road",
        6400857554,
        "Mahatma Gandhi Road",
        1000,
        centre_label="MG Road metro station",
    ),
    LocalityConfig("malleshwaram", "Malleshwaram", 427595936, "Malleswaram", DEFAULT_RADIUS_M),
    LocalityConfig("banashankari", "Banashankari", 12816045429, "Banashankari", DEFAULT_RADIUS_M),
)
