"""Copy chosen real OSM elements from a cached run into ingestion/fixtures/.

Fixtures must be real extracts, never hand-written (CLAUDE.md). Elements are
copied unchanged. Re-run after a new fetch to refresh them:
    uv run --project ingestion python -m ingestion.tools.extract_fixtures
Tests assert on the copies, so check `pytest` after refreshing.
"""

import json
from pathlib import Path

from ingestion.mapping import ATTRIBUTION, LICENCE
from ingestion.transform.osm import latest_complete_run, read_run, source_id

FIXTURE = Path(__file__).resolve().parents[1] / "fixtures" / "osm_elements.json"

# Each id was picked for the case it covers (see tests/test_osm_transform.py).
ELEMENT_IDS = (
    "node/663568572",  # cafe: internet_access=wlan, outdoor_seating, takeaway
    "node/1386045373",  # cafe: cuisine, opening_hours
    "node/3198533405",  # restaurant: multi-value cuisine, diet:vegetarian, addr parts
    "node/14318364019",  # restaurant: cuisine "indian; chinese" (space after ;)
    "node/844423869",  # restaurant: diet:vegan
    "node/247974102",  # fast_food → restaurant
    "node/628901926",  # food_court → restaurant
    "node/6076100927",  # no name, only name:en
    "node/621235471",  # addr:full
    "node/11277885674",  # contact:website, no website
    "node/6542893133",  # contact:phone, no phone
    "way/28086224",  # unnamed park (way)
    "relation/5665654",  # named park (relation, out center)
    "node/1184210770",  # public garden → park
    "node/4294272999",  # gallery → museum
    "node/574314073",  # historic=monument → attraction
    "node/456039716",  # cinema → entertainment
    "node/3412399008",  # library with wheelchair
    "node/1387516391",  # mall → shopping
    "node/1026441558",  # public swimming pool → sports
    "relation/20071915",  # bookstore carrying food-only amenity tags
    "node/6594341985",  # cafe + bookshop: in two category files
    "node/12468378369",  # restaurant + amusement arcade
    "way/15802464",  # park + tourism=attraction (Lalbagh)
    "node/9759746780",  # gallery + arts_centre
    "node/3808585051",  # coworking_space + office=coworking → coworking
    "node/3024967812",  # office=coworking only → coworking
    "node/2098484831",  # pub with outdoor_seating → bar
    "node/446995814",  # bar → bar
    "node/1368933540",  # bakery with takeaway=only
    "node/1420105706",  # ice cream (+ shop=confectionery) → bakery
    "node/3556033544",  # shop=coffee → cafe
    "node/3342201618",  # shop=tea → cafe
    "node/428457212",  # cafe + shop=bakery: cafe wins
    "node/4294260126",  # fast_food + shop=bakery: restaurant wins
    "node/1306429239",  # hotel with internet_access=wlan
    "way/23000626",  # water=lake (way, out center) → lake
    "way/41662659",  # water=reservoir → lake
    "way/143240401",  # highway + abutters=retail → shopping street (Q12)
    "way/41206188",  # lake + leisure=park: lake wins
)


def main() -> None:
    run_dir = latest_complete_run()
    manifest, elements = read_run(run_dir)
    by_id = {source_id(element): element for element in elements}
    missing = [sid for sid in ELEMENT_IDS if sid not in by_id]
    if missing:
        raise SystemExit(f"Not in run {run_dir.name}: {', '.join(missing)}")

    FIXTURE.parent.mkdir(exist_ok=True)
    payload = {
        "description": "Real OSM elements copied unchanged from an Overpass response.",
        "licence": LICENCE,
        "attribution": ATTRIBUTION,
        "osm_data_as_of": manifest.get("osm_data_as_of"),
        "elements": [by_id[sid] for sid in ELEMENT_IDS],
    }
    FIXTURE.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n")
    print(f"Wrote {len(ELEMENT_IDS)} elements to {FIXTURE}")


if __name__ == "__main__":
    main()
