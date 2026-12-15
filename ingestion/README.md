# Ingestion: OSM tag mapping (Phase 3a)

> **Status: APPROVED 2026-12-11.** All recommended defaults in
> [§6](#6-decisions) were accepted. This mapping is the spec for Phase 3b/3c;
> change it here first if the mapping needs to change.

This document decides how raw OpenStreetMap elements become rows in `places` and
`place_amenities`. The rules are deliberately conservative: anything not stated
by an OSM tag stays `null` and is hidden in the UI.

## 1. Ground rules

1. **Only data stated by OSM tags.** No guessing, no geocoding, no inference
   ("it's a café, so it probably has takeaway" is forbidden).
2. **Skip elements without a usable name.** A map of unnamed points isn't useful
   to explore, and we never make names up.
3. **Keep the source.** Every place gets `source="osm"`,
   `source_id="node/123"` (or `way/…`, `relation/…`),
   `source_url="https://www.openstreetmap.org/node/123"`,
   `licence="ODbL-1.0"`, `attribution="© OpenStreetMap contributors"`.
4. **Inside the bounding box only.** Elements whose point falls outside
   lat 12.65–13.25, lng 77.30–77.85 are skipped and counted (the database would
   reject them anyway).

## 2. Data snapshot used for this proposal

Counts come from one Overpass query over the bounding box above, run against
OSM data as of **2026-12-10 18:17 UTC**. They're nodes + ways + relations
combined. They will drift as OSM is edited; they're here to judge what the data
can support, not as targets.

## 3. Field mapping: OSM element → `places`

| Column | Taken from | Notes |
|---|---|---|
| `name` | `name`; if absent, `name:en` | Never transliterated or translated. Only 149 of 3,490 restaurants have `name:en`, so `name` is the real source. |
| `category` | Matched rule in [§4](#4-category-mapping) | First match in precedence order wins. |
| `subcategory` | The tag value that matched, e.g. `fast_food`, `garden`, `cinema` | Lets the UI say "Fast food" without a second lookup. |
| `description` | `description` | Rare in practice. |
| `address` | `addr:full` if present; else join `addr:housenumber`, `addr:housename`, `addr:street`, `addr:suburb`, `addr:city`, `addr:postcode` (in that order, skipping blanks) | No reverse geocoding. 911 of 3,490 restaurants have `addr:street`; `addr:full` is rare (16). |
| `locality` | **Left `null`** | `addr:suburb` is sparse and inconsistently spelled. Phase 9 assigns localities by spatial join instead. |
| `latitude`, `longitude` | Node: its coordinates. Way/relation: Overpass `out center` | A centre point can fall outside an oddly shaped area; acceptable for a marker. |
| `website` | `website`, else `contact:website` | |
| `phone` | `phone`, else `contact:phone` | Stored as written in OSM. |
| `opening_hours` | `opening_hours` | Stored raw (OSM syntax); parsing is a UI concern. |
| `last_updated` | Time of the import run | Our refresh time, not the OSM edit time. |

## 4. Category mapping

**Precedence** (when an element matches several rules, the first wins):
museum → library → bookstore → coworking → cafe (`amenity=cafe`) → restaurant →
bar → bakery → cafe (`shop=coffee`/`shop=tea`) → entertainment → sports → hotel →
attraction → shopping → lake → park.
Specific purposes beat generic ones, so a museum also tagged
`tourism=attraction` becomes a museum.

| Category | Proposed OSM tags | Bengaluru count | Notes |
|---|---|---|---|
| **cafe** | `amenity=cafe` | 1,229 (1,210 named) | Clean mapping. |
| | `shop=coffee`, `shop=tea` | 33 + 54 loaded (2026-12-12) | Q9. ⚠️ Some `shop=coffee` are coffee-powder retailers, not places to sit. Kept as tagged, subcategory shows "Coffee shop"/"Tea shop". |
| **restaurant** | `amenity=restaurant` | 3,490 (3,416 named) | Clean mapping. |
| | `amenity=fast_food` | 1,852 | ⚠️ Includes darshinis and chains. Q1. |
| | `amenity=food_court` | 63 | |
| **lake** | `water=lake`, `water=reservoir` | 239 + 28 named (2026-12-13) | Q11. Every named one is also `natural=water`. 84 named `natural=water` with no `water=*` type are **not** mapped: they could be lakes, ponds or tanks, and we don't guess from names. |
| **park** | `leisure=park` | 2,269 (**641 named**) | ⚠️ 72% are unnamed (layout parks, apartment green areas) and get skipped by rule 2. |
| | `leisure=garden` with `access` not `private`/`no` | 891 (**25 named + public**) | ⚠️ Most gardens are private. |
| **bookstore** | `shop=books` | 85 | Clean mapping. |
| **library** | `amenity=library` | 117 | Clean mapping. |
| **attraction** | `tourism=attraction` | 67 | ⚠️ A vague tag in OSM. Q4. |
| | `tourism=viewpoint` | 14 | |
| | `historic=monument`, `historic=fort`, `historic=castle` | 19 + 4 + 4 | |
| | `tourism=zoo` | 3 | |
| **shopping** | `shop=mall`, `shop=department_store`, `amenity=marketplace` | 80 + 102 + 68 | ⚠️ Deliberately **not** every shop (11,180 named shops). Q5. |
| | `abutters=retail` on a `highway` way | 3 loaded (4 ways, 1 unnamed), 2026-12-14 | Q12. Subcategory `shopping_street`. Very few: see Q12. |
| **museum** | `tourism=museum` | 33 | Clean mapping. |
| | `tourism=gallery` | 26 | Q6. |
| **entertainment** | `amenity=cinema` | 113 | |
| | `amenity=theatre` | 168 | ⚠️ In India "theatre" often means a cinema hall; some may be mis-tagged cinemas. Kept as tagged. |
| | `amenity=arts_centre` | 27 | |
| | `leisure=bowling_alley`, `leisure=amusement_arcade`, `tourism=theme_park` | 4 + 7 + 10 | |
| **sports** | `leisure=sports_centre` | 498 | |
| | `leisure=fitness_centre` | 263 | |
| | `leisure=stadium`, `leisure=golf_course` | 19 + 11 | |
| | `leisure=pitch` | 1,924 (**218 named**) | Unnamed pitches (mostly school or apartment grounds) skipped by rule 2. |
| | `leisure=swimming_pool` with `access` not `private`/`no` | 1,496 (**62 named**) | Most are apartment pools: unnamed or private. |
| | `sport=climbing` | 6 | |
| **coworking** | `amenity=coworking_space`, `office=coworking` | 128 loaded (71 + 57; 61 carry both tags) | Q10. |
| **bakery** | `shop=bakery` | 595 loaded | Q3. Below cafe and restaurant, so a bakery-café stays a cafe. |
| | `amenity=ice_cream` | 207 loaded | Q3 (revised). |
| **bar** | `amenity=bar`, `amenity=pub` | 195 + 251 loaded | Q2 (revised). Nightclubs still skipped. |
| **hotel** | `tourism=hotel` | 592 loaded | Q10. ⚠️ In Bengaluru "hotel" also means an eatery; an element also tagged `amenity=restaurant` stays a restaurant by precedence. |

**Not mapped:** `amenity=nightclub` (7), `historic=memorial` (146, mostly
small statues and plaques).

**Zero results in Bengaluru:** `leisure=water_park`, `leisure=ice_rink`.

## 5. Amenity mapping: OSM tag → `place_amenities`

Stored as `amenity` = our key, `value` = the OSM value **unchanged**,
`source="osm"`. Coverage is "how many places in that category carry the tag".

| Our amenity | OSM tag | Values seen in OSM | Applies to | Coverage | Proposed filter? |
|---|---|---|---|---|---|
| `outdoor_seating` | `outdoor_seating` | `yes`, `no` | cafe, restaurant, bakery, bar | cafés 196/1,229 (16%), restaurants 417/3,490 (12%) | ✅ Yes |
| `takeaway` | `takeaway` | `yes`, `no`, `only` | cafe, restaurant, bakery | cafés 339 (28%), restaurants 478 (14%) | ✅ Yes |
| `internet_access` | `internet_access` | `wlan`, `yes`, `no`, `terminal`, … | cafe, coworking, hotel | 126 cafés tagged, **43 with `wlan`** | ✅ "Wi-Fi" filter matches `wlan` only. Q7. |
| `wheelchair` | `wheelchair` | `yes`, `limited`, `no` | all | restaurants 387, cafés 125, parks 48, libraries 9, museums 3 | ✅ Yes (cafe, restaurant, park, lake) |
| `cuisine` | `cuisine` | `;`-separated, e.g. `indian;chinese` | restaurant, cafe | restaurants 1,718 (49%), cafés 481 | ✅ Yes. Q8. |
| `diet_vegetarian` | `diet:vegetarian` | `yes`, `only`, `no`, `limited` | restaurant, cafe | restaurants 479 (14%), cafés 39 | ✅ Yes (restaurant) |
| `diet_vegan` | `diet:vegan` | `yes`, `only`, `no` | restaurant | 51 | Stored only; not in PRODUCT.md §5.4 |

### Filters from PRODUCT.md §5.4 that OSM can't support directly

| Filter | Why not | Proposal |
|---|---|---|
| Restaurant **price range** | `price_range` and `price` appear on **0** restaurants in Bengaluru. | **Don't show the filter.** Consistent with "only display filters supported by available data". |
| Park **walking paths** | Not a tag on the park; it would mean finding `highway=footway` ways inside each park polygon. | Out of scope for 3a (not "straight from a tag"). Possible later as a clearly labelled derived amenity. |
| Park **playgrounds** | `leisure=playground` (644) is a separate feature, not a tag on the park. | Same: would need a spatial join. Later, labelled as derived. |
| Park **sports facilities** | `leisure=pitch` inside a park: also a spatial join. | Same. |
| Park **accessibility** | ✅ `wheelchair` on the park itself (48 parks). | Supported, but sparse. |

So for the MVP, the park filters reduce to **accessibility only**.

## 6. Decisions

Approved 2026-12-11: every **(recommended)** option below was accepted.

| # | Decision |
|---|---|
| Q1 | `amenity=fast_food` → **restaurant**, subcategory `fast_food` |
| Q2 | Bars, pubs, nightclubs: **skipped** for MVP. **Revised 2026-12-12:** bars and pubs get their own **bar** category; nightclubs still skipped. |
| Q3 | Ice cream parlours: **skipped**. **Revised 2026-12-12:** a new **bakery** category ("Bakeries and desserts") takes `shop=bakery` and `amenity=ice_cream`. |
| Q4 | `tourism=attraction`: **included** (spot-check in Phase 3) |
| Q5 | Shopping = malls, department stores, marketplaces **only** |
| Q6 | `tourism=gallery` → **museum**, subcategory `gallery` |
| Q7 | OSM tags count as *sourced*; all OSM amenities stored with `verified=false`. Done in 3c: comment fixed in `apps/api/app/models.py`. |
| Q8 | **Split** multi-value `cuisine` into one row per cuisine. Done in 3c: migration `0002_amenity_value_unique`. |
| Q9 | 2026-12-12: `shop=coffee` and `shop=tea` → **cafe**, subcategories `coffee`/`tea` (OSM maps few cafés in Bengaluru; this adds what it has). |
| Q10 | 2026-12-12: new categories **coworking** (`amenity=coworking_space`, `office=coworking`) and **hotel** (`tourism=hotel`). Migration `0003_more_categories`. Wi-Fi filter offered for cafe, coworking, hotel. |
| Q11 | 2026-12-13: new category **lake** from `water=lake` and `water=reservoir` (subcategory shows "Reservoir"; "lake" is hidden as redundant). Above park in precedence. Untyped `natural=water` skipped. Migration `0004_lake_category`. |
| Q12 | 2026-12-14: shopping streets join **shopping** (no new category), subcategory `shopping_street`, only from `abutters=retail` on a `highway` way. OSM has no shopping-street tag, Wikidata classes Brigade Road as just "road", and counting shops per street also picks up arterials (Hosur Road, Outer Ring Road), so nothing weaker is used. Named `landuse=retail` areas aren't used either: by tags alone a street can't be told apart from a mall or supermarket. On 2026-12-14 only Dispensary Road and Jumma Masjid Road qualify (3 named ways: Jumma Masjid Road is 2); Brigade Road, Commercial Street and Sampige Road aren't tagged. Tag a street `abutters=retail` on OSM (where that's true) and the next import picks it up. Each way is a separate place, so a street split into several ways shows several pins. |

The original questions, kept for context:

- **Q1. Fast food under Restaurants?** 1,852 places, many of them Bengaluru's
  darshinis. **(recommended: yes**, with subcategory `fast_food` so the UI can label them**)**
- **Q2. Bars and pubs (458)?** PRODUCT.md has no category for them.
  **(recommended: skip for MVP**; a later category if wanted**)**
- **Q3. Ice cream parlours (212) as cafés?** **(recommended: skip)**; not a
  café in the usual sense.
- **Q4. `tourism=attraction` as-is?** Mappers use it loosely, but there are only 67;
  Phase 3 spot-checks will show whether they're reasonable.
  **(recommended: include)**
- **Q5. Shopping = malls, department stores and markets only**, not all 11k
  named shops? **(recommended: yes)**. All shops would drown every other
  category on the map.
- **Q6. Art galleries (`tourism=gallery`, 26) under Museums?**
  **(recommended: yes**, subcategory `gallery`**)**
- **Q7. Wi-Fi.** PRODUCT.md says Wi-Fi only "when verified or sourced". An OSM
  `internet_access=wlan` tag is *sourced* (a mapper recorded it) but not
  *verified* by us. **(recommended:** treat the OSM tag as sourced; keep
  `verified=false` for all OSM data and reserve `verified=true` for checks we do
  ourselves later**)**. This changes the comment on `PlaceAmenity.verified` in
  `apps/api/app/models.py`, which currently says the opposite; I'd fix it in 3c.
- **Q8. One row per cuisine?** `cuisine=indian;chinese` could be stored as one
  raw row (as the current unique constraint `(place_id, amenity, source)`
  requires) or split into one row per cuisine, which makes the filter a simple
  `WHERE value = 'chinese'`. Splitting needs a small migration to make the
  constraint `(place_id, amenity, value, source)`.
  **(recommended: split, with the migration)**

## 7. Reproducing the counts

The counts came from one Overpass request of the form below (one
`nwr[...]; out count;` line per row in the tables above):

```
[out:json][timeout:300][bbox:12.65,77.30,13.25,77.85];
nwr["amenity"="cafe"]; out count;
nwr["amenity"="cafe"]["name"]; out count;
nwr["amenity"="cafe"]["outdoor_seating"]; out count;
...
```

Phase 3b turns this into the real fetcher, with caching and the Overpass usage
policy (sequential requests, backoff on 429/504).

## 8. Running the fetcher (Phase 3b)

```bash
# From the repo root. Downloads raw OSM data, one Overpass query per category.
uv run --project ingestion python -m ingestion.fetch osm
uv run --project ingestion python -m ingestion.fetch osm --category cafe   # one category

# Checks
cd ingestion && uv run ruff check . && uv run pytest
```

- Output: `ingestion/.cache/osm/<UTC timestamp>/<category>.json` (the raw
  Overpass response, unchanged) and `manifest.json` (queries, element counts,
  OSM data timestamp). The manifest is written last: a run folder without one
  is incomplete. `.cache/` is git-ignored.
- Queries follow §4, including the `access` filter on gardens and pools.
  Name checks and category precedence are the transform's job (3c), so one
  element can appear in several category files.
- Overpass etiquette: requests are sequential with a pause between them, use a
  generic descriptive User-Agent, and retry with exponential backoff (honouring
  `Retry-After`) on 429/502/503/504, network errors, and `runtime error`
  remarks (Overpass returns those with HTTP 200 and partial data).
- Set `OVERPASS_URL` to use another Overpass instance.

## 9. Transform (Phase 3c)

```bash
# Dry run over the latest complete cached run: prints counts, writes nothing.
uv run --project ingestion python -m ingestion.transform osm

# Refresh test fixtures from the latest run (real elements, copied unchanged).
uv run --project ingestion python -m ingestion.tools.extract_fixtures
```

- `ingestion/mapping.py` holds the §4/§5 rules as data. The fetcher builds its
  Overpass queries from it and the transform matches against it, so the two
  can't drift apart.
- `ingestion/transform/osm.py` is pure: raw element → `PlaceRecord` (with
  `AmenityRecord`s) or a `Skip` reason (`no_category`, `no_name`,
  `no_coordinates`, `outside_bbox`). Elements found in several category files
  are kept once; their category comes from precedence, not the file.
- `ingestion/fixtures/osm_elements.json`: 25 real elements chosen for the cases
  they cover (listed in `tools/extract_fixtures.py`). © OpenStreetMap
  contributors, ODbL.

## 10. Load (Phase 3d)

```bash
docker compose up -d db                                  # database must be running
cd apps/api && uv run alembic upgrade head && cd ../..   # schema up to date
uv run --project ingestion python -m ingestion.load osm  # transform latest run + load
```

- Upserts on `(source, source_id)` inside one transaction; a second run with
  the same data adds 0 rows and changes 0. Each run writes a `data_imports`
  row (`running` → `succeeded`/`failed`, with counts or the error).
- `updated` counts places whose content changed; `last_updated` is set to the
  import time for every place in the run (when we last checked it against OSM).
- `locality` is never written by the upsert; after every load it is reassigned
  from the localities' areas (§11).
- Amenities for each loaded place are synced to the run: tags no longer in OSM
  are removed, new ones added, unchanged rows kept (so a future
  `verified=true` set by us survives a reload).
- Places in the database but missing from the run (deleted in OSM, lost their
  name, etc.) are **reported, not deleted**. Deciding how to retire them is
  left for later.
- Tests in `tests/test_load.py` run against the local database inside a
  rolled-back transaction, under `source="pytest"`; they're skipped if the
  database isn't running.

## 11. Localities (Phase 9)

Approved 2026-12-14. Areas for the 10 localities in PRODUCT.md §5.6.

**What exists** (checked 2026-12-14 via Overpass, Nominatim and the OSM API):
- Every locality except MG Road has a named OSM `place=suburb` node.
- Only **HSR Layout** has a complete OSM outline (relation 17168010,
  `place=suburb`, traced from BDA maps). JP Nagar's outline is tagged
  `fixme: Boundary of complete area`. Koramangala, Jayanagar and Banashankari
  only have outlines for some blocks or stages.
- The 2025 GBA **wards** (OSM `admin_level=10`, also on OpenCity, where they
  are marked public domain) are exact, but they're political lines. Only 4
  of the 10 match a ward by name, e.g. Koramangala is in "Sri Lakshmi Devi
  Ward" and Jayanagar in "Tilak Nagara". **Not used.**

**Decision:** a complete OSM outline where one exists (`area_kind =
"boundary"`), otherwise a circle around an OSM point (`area_kind =
"approximate"`). The UI must say an approximate area is approximate. It
shows the radius and the centre, and draws the outline dashed.

| Locality | Area | OSM element |
|---|---|---|
| HSR Layout | outline | relation/17168010 (centre: node/456016994) |
| Indiranagar, Koramangala, Jayanagar, JP Nagar, BTM Layout, Malleshwaram, Banashankari | 1.5 km circle | each one's `place=suburb` node |
| Whitefield | 2.5 km circle (much larger area) | node/377219489 |
| MG Road | 1 km circle around MG Road metro station (a road isn't an area) | node/6400857554 |

- Elements are **pinned by ID** in `ingestion/localities.py`, never looked up
  by name. There's a second "Indiranagar" node in west Bengaluru
  (node/7413376559). If a pinned node's OSM name changes, the transform stops
  so a person can review it.
- Jayanagar's block outlines are **not** joined into one shape: that would be
  a boundary OSM doesn't state.
- Outline relations with `inner` ways (holes) are refused rather than
  simplified. None of ours has any.
- **Assigning places:** a place gets the locality whose area contains it. The
  circles overlap a little (largest overlap: Jayanagar and JP Nagar, 1.1 km²).
  A place in more than one area goes to the nearest centre. Places outside
  every area keep `locality = NULL`.

```bash
uv run --project ingestion python -m ingestion.fetch localities  # OSM API → .cache/localities/<ts>/
uv run --project ingestion python -m ingestion.load localities   # areas + reassign places.locality
```

`load osm` also reassigns localities after loading places, so new places
pick theirs up. `ingestion/fixtures/localities/` is a real fetch run
(2026-12-13), copied unchanged. © OpenStreetMap contributors, ODbL.

## 12. Photos (Wikimedia Commons)

Added 2026-12-15. Photos for places (PRODUCT.md §5.5 "available
photographs") and a cover photo for localities.

**Only links OSM states.** Nothing is searched for by name.
- A place's `wikidata=Q…` tag → that Wikidata item's **image (P18)**, in
  Wikidata's order (deprecated statements skipped).
- A place's `wikimedia_commons=File:…` tag → that file.
- `wikimedia_commons=Category:…` is **not used**: checked 2026-12-15,
  "Category:Mavalli Tiffin Room" held flower-show photos and company logos.
- A locality uses the P18 of its **own** OSM place node only. MG Road's
  centre is a metro station (`centre_label`), so it gets no cover: the photo
  would be of the station.

**Only open, creditable licences.** Commons' own metadata decides:
- Kept: public domain, CC0, CC BY *x.y*, CC BY-SA *x.y*.
- Skipped: everything else, including GFDL-only (it requires shipping the
  licence text), and CC BY/BY-SA files with no stated author (we couldn't
  credit them). A public-domain file with no author is credited
  "Wikimedia Commons".
- Also skipped: non-bitmaps (SVG, PDF), and files under 480 px wide.
- Every photo keeps `source_url` (its Commons page), `licence`,
  `licence_url` and `attribution` (Commons' Artist field, as text). The UI
  always shows them under the photo (`components/Photo.tsx`).

At most 3 photos per place (Wikidata's choice first), 1 per locality. Images
are hotlinked from `upload.wikimedia.org` at 960 px wide, as Commons allows.

**Photos that aren't of the place are left out.**
- A wrong `wikidata` link: the load drops a place's photos from a Wikidata
  item whose coordinates (P625) are more than 10 km from the place
  (`load.MAX_LINK_DISTANCE_M`, shared with §13). On 2026-12-15 this caught
  OSM's "Fossilized Tree", linked to a park in Tamil Nadu. A file OSM names
  directly (`wikimedia_commons=File:…`) doesn't depend on the item and stays.
- A right link to the wrong picture: `ingestion/hidden_photos.py` lists
  Commons files never to show, each with why and when it was checked (e.g.
  Cubbon Park's P18, a hibiscus close-up). Fix the source too where you can.

**Coverage is small.** On 2026-12-15, 42 of ~11,200 loaded places had a
`wikidata` or `wikimedia_commons` tag. 27 got a photo (skipped: 1 GFDL-only,
1 uncredited, 1 hidden, 1 wrong link). Of the localities, only Whitefield's item has
an image. Coverage grows as people add P18 on Wikidata, or the tags on OSM.

```bash
# After `fetch osm` and `fetch localities`: follows the links of the latest runs.
uv run --project ingestion python -m ingestion.fetch wikimedia   # → .cache/wikimedia/<ts>/
uv run --project ingestion python -m ingestion.load wikimedia    # replaces all Commons photos
```

- The fetch records the links it followed (`links.json`), then the raw
  Wikidata and Commons API responses, 50 per request, sequentially, with the
  usual User-Agent and backoff. No `maxlag`: these are a few reads, and
  Wikidata's maxlag includes a query-service delay that often stays above
  5 s.
- The load replaces every `source = 'wikimedia_commons'` row in
  `place_images` and `locality_images` in one transaction, and writes a
  `data_imports` row (`source = 'wikimedia'`). Places are matched on OSM
  `source_id`, so run it after `load osm`.
- `ingestion/fixtures/wikimedia/` is a real fetch run (2026-12-15), copied
  unchanged. Wikidata content is CC0; Commons file metadata is from each
  file's description page.

## 13. Descriptions (Wikipedia)

Added 2026-12-15. A few sentences about well-known places (PRODUCT.md §5.5
"description"), from English Wikipedia.

**Only links OSM states.** A place's `wikidata=Q…` tag → that item's own
English Wikipedia article (its `enwiki` sitelink). Nothing is searched for by
name, and OSM's `wikipedia=` tag isn't needed (the item names the article).

**What's kept.** The opening of the article's introduction: whole paragraphs
up to 600 characters, else the first paragraph cut at a sentence end. The text
is only tidied (gaps left where references or pronunciations were stripped),
never rewritten. Each summary keeps `source_url` (the article), licence
CC BY-SA 4.0 and attribution "Wikipedia contributors"; the UI always shows
them with a link (`components/PlaceSummary.tsx`).

**Wrong links are caught, not shown.** Checked 2026-12-15:
- OSM's "Fossilized Tree" (`way/712309876`) links to the National Fossil Wood
  Park in Tamil Nadu. The load drops a summary when the Wikidata item's
  coordinates (P625) are more than 10 km from the place.
- Lumbini Gardens' article now redirects into "List of tourist attractions in
  Bengaluru". Redirected articles are skipped: the text isn't about the place.
- An item with no coordinates is kept only if its introduction names
  Bengaluru or Bangalore (4 on 2026-12-15, all correct).
- Also skipped: no English article, missing pages, disambiguation pages.

**Coverage.** On 2026-12-15, 40 loaded places had a `wikidata` tag; 37 items
have an English article; 35 summaries were loaded (1 redirect, 1 too far).

```bash
# After `fetch osm`; then `load osm` before the load.
uv run --project ingestion python -m ingestion.fetch wikipedia   # → .cache/wikipedia/<ts>/
uv run --project ingestion python -m ingestion.load wikipedia    # replaces all summaries
```

- The fetch records the links it followed (`links.json`), then the raw
  Wikidata (sitelinks and claims) and Wikipedia (`prop=extracts`, intro, plain
  text) responses, with the same etiquette as the photo fetch.
- The load replaces every `source = 'wikipedia'` row in `place_summaries` in
  one transaction, and writes a `data_imports` row (`source = 'wikipedia'`).
- `ingestion/fixtures/wikipedia/` is a real fetch run (2026-12-15), copied
  unchanged. Wikidata content is CC0; Wikipedia text is CC BY-SA 4.0.

## 14. Trees (OpenStreetMap)

The 3D map draws only the trees mapped in OpenStreetMap
(`node["natural"="tree"]` in the Bengaluru bbox), each at its mapped position.
Areas where no trees are mapped show none: the map does not plant any.

**Fields kept.** Position, `height` and `diameter_crown` when tagged in metres
(height 1–60 m, crown 0.5–40 m; anything else stays null), a form
(`broadleaved`, `needleleaved`, `palm` or null) and a species name.

- A palm or conifer genus in `genus`/`species`/`taxon` wins over `leaf_type`:
  on 2026-12-15, 156 trees of palm genera were tagged `leaf_type=broadleaved`.
- `natural=tree_row` lines are not loaded, because the trees' positions along
  the row are not mapped.
- On the map, a tree with no tagged size gets a typical size for its form.
  This is drawing, like the buildings' colours, not data about that tree.

**Coverage.** On 2026-12-15: 9,020 trees, none skipped. Forms: 221 palm,
104 needleleaved, 487 broadleaved and 8,208 untagged; 423 have a height and
20 a crown width.

```bash
uv run --project ingestion python -m ingestion.fetch trees   # → .cache/trees/<ts>/
uv run --project ingestion python -m ingestion.load trees    # replaces all trees
```

- The load replaces every `source = 'osm'` row in `trees` in one transaction,
  and writes a `data_imports` row (`source = 'osm_trees'`).
- `ingestion/fixtures/osm_trees.json` holds 5 real elements from that fetch,
  copied unchanged. OSM data is ODbL 1.0, © OpenStreetMap contributors.
