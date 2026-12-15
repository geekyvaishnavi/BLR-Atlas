"""Photos never to show, though their links and licences are fine.

For a photo that is plainly not of the place: a close-up linked as the
place's image, a different place with the same name, and so on. Check the
photo, add its Commons title with why and when, then re-run
`ingestion.load wikimedia`. Prefer fixing the source (Wikidata's P18, OSM's
tags) as well, so everyone benefits; this list is for until that happens.

A link from OSM to the wrong Wikidata item altogether (an item far from the
place) needs no entry: the load drops those photos (load.MAX_LINK_DISTANCE_M).
"""

HIDDEN_PHOTOS: dict[str, str] = {
    "File:Cubbon Park flower show 2026, Bengaluru (104).jpg": (
        "Cubbon Park's Wikidata image (P18) is a close-up of a hibiscus flower from"
        " the flower show, not the park. Checked 2026-12-15."
    ),
}
