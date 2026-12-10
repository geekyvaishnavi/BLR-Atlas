# BLR Atlas — Vibecoding Plan with Claude Code

How to build the MVP in `product.md` with Claude Code, one small, checkable step at a time.

---

## 0. Ground rules

1. **One phase per session.** Run `/clear` between phases. Claude reads `CLAUDE.md` and `product.md` again each time, so you don't need to carry the old conversation forward.
2. **Plan, then build.** For any phase bigger than a small fix, press `Shift+Tab` to switch to plan mode and ask Claude to plan first. Read the plan, correct it, then approve it.
3. **Commit after every working step.** Git is your undo button. If Claude goes off track, run `git checkout .` and ask again with a better prompt. Don't argue with broken code.
4. **Verify everything yourself.** Open the app, click around and look at the data. Claude saying "it works" doesn't count as checking.
5. **Narrow prompts.** Say what to build, what done looks like and what to leave alone.
6. **Real data only.** Fixtures come from real OSM exports. If Claude ever writes "Sample Cafe, 123 Main St", reject it. Your `CLAUDE.md` already says so.
7. **Keep `CLAUDE.md` up to date.** Whenever you correct Claude twice about the same thing, add a rule for it.

### Session loop (repeat for each step)

```
/clear
→ Shift+Tab (plan mode) → paste phase prompt
→ review plan, push back, approve
→ let Claude implement
→ Claude runs lint + typecheck + tests
→ YOU run the app and check the "Done when" list
→ git commit -m "phase X: ..."
```

---

## 1. Target architecture

```
explore-bangaluru/
├── CLAUDE.md
├── product.md
├── plan.md
├── docker-compose.yml          # local PostGIS
├── .env.example
├── apps/
│   ├── web/                    # Next.js + TS + Tailwind + MapLibre
│   │   ├── app/
│   │   ├── components/         # Map, SearchBar, CategoryChips, FilterPanel, PlaceDetail, BottomSheet
│   │   ├── lib/                # api client, types, category config
│   │   └── ...
│   └── api/                    # FastAPI (read-only API)
│       ├── app/
│       │   ├── main.py
│       │   ├── routers/        # places, search, localities, meta
│       │   ├── models.py / schemas.py
│       │   └── db.py
│       └── tests/
├── ingestion/                  # Python scripts, separate from the API
│   ├── sources/osm.py          # Overpass fetch
│   ├── transform/              # OSM tags → places + amenities
│   ├── load.py                 # upsert into Postgres
│   ├── fixtures/               # small real OSM extracts for tests
│   └── tests/
└── db/
    └── migrations/             # Alembic
```

**Key decisions (and why):**
- **Monorepo.** Claude can see the frontend and backend contract together.
- **Ingestion separate from the API** (product.md §13.6). The API only reads, and ingestion is the only thing that writes.
- **Docker PostGIS locally.** The same database engine as production, without installing it on your Mac.
- **Alembic migrations.** Schema changes are explicit and reviewable.
- **`pg_trgm`** for partial-match search. It's built into Postgres, so you avoid adding Elasticsearch.
- **MapLibre's built-in GeoJSON clustering** for the MVP, with no extra clustering library. Move to vector tiles only if there are too many points.
- **Basemap:** a free, keyless vector style (e.g. OpenFreeMap) to start. Always show its attribution next to "© OpenStreetMap contributors".

---

## 2. Phases

Each phase has a goal, a prompt to paste and a "Done when" list.

### Phase 0: Repo and tooling (about 30 min)

Do this part yourself, not through Claude:
```bash
git init
echo "node_modules/\n.venv/\n.env\n__pycache__/\n.next/" > .gitignore
git add . && git commit -m "docs: product spec and claude instructions"
```
Rename `product.md` to `PRODUCT.md` (macOS ignores case, but Linux CI doesn't, and CLAUDE.md refers to `PRODUCT.md`):
```bash
git mv product.md PRODUCT.tmp && git mv PRODUCT.tmp PRODUCT.md
```

**Prompt:**
> Read PRODUCT.md and CLAUDE.md. Set up the monorepo skeleton described in plan.md §1. Do not build features yet.
> - `apps/web`: Next.js (App Router), TypeScript strict, Tailwind, ESLint. Home page says "BLR Atlas".
> - `apps/api`: FastAPI with a `/health` endpoint, managed with `uv` (or a venv + requirements), plus ruff and pytest.
> - `docker-compose.yml` with a `postgis/postgis` service and a volume. `.env.example` holds DATABASE_URL.
> - Root README with commands to run each part.
> - Add scripts so `npm run lint`, `npm run typecheck` (web) and `ruff check`, `pytest` (api) all work.
> Then run all of them and show me the output.

**Done when:** `docker compose up -d` starts Postgres, `localhost:3000` shows the title, `localhost:8000/health` returns ok, and lint, typecheck and tests all pass.

Afterwards, add a "Commands" section to CLAUDE.md listing the exact lint, typecheck, test and run commands, so Claude always runs the right ones.

---

### Phase 1: Map shell, frontend only (1 session)

Get the map working before any data exists. Seeing results early keeps momentum.

**Prompt:**
> Build the map-first layout from PRODUCT.md §9 in apps/web, with no data yet.
> - `<MapView>` client component using maplibre-gl, centred on Bengaluru, with zoom/pan and attribution visible.
> - Desktop: header, search bar placeholder, category chip row, left filter sidebar (collapsible), right detail panel (hidden by default).
> - Mobile (<768px): full-screen map, floating search, horizontally scrolling category chips, bottom sheet component (empty).
> - The category list lives in one config file `lib/categories.ts` (id, label, icon, colour) using the 10 categories from PRODUCT.md §5.2.
> - Keep components small and reusable. No state library; use React state + URL search params.
> Explain how you load MapLibre without SSR issues.

**Done when:** the map renders at desktop and mobile widths (check in Chrome devtools), there are no hydration warnings in the console and the attribution is visible.

---

### Phase 2: Database schema (1 session)

**Prompt:**
> Implement the database from PRODUCT.md §8 with Alembic migrations in db/migrations, using SQLAlchemy models in apps/api.
> - Enable `postgis` and `pg_trgm` extensions.
> - `places.location_geometry` as `geography(Point, 4326)` with a GIST index.
> - Unique constraint on `(source, source_id)` in places so re-imports upsert instead of duplicating.
> - Unique `(place_id, amenity, source)` in place_amenities.
> - Add an `attribution` and `licence` column to places (per-source attribution must be preserved).
> - Trigram GIN index on `places.name` and `places.locality`.
> - CHECK constraint that lat/lng fall inside a Bengaluru bounding box (propose one; I'll confirm it).
> Show me the migration before running it.

**Done when:** the migration applies cleanly to an empty database and `\d places` in psql shows the indexes and constraints. Check the bounding box yourself on a map.

---

### Phase 3: OSM ingestion (2–3 sessions, the most important phase)

Split it into sub-steps and commit after each one.

**3a. Tag mapping, before any code:**
> Propose (do not write code yet) a mapping table from OSM tags to our 10 categories and to amenities (outdoor_seating, takeaway, internet_access, wheelchair, cuisine, diet:vegetarian, leisure=playground, etc.). Put it in `ingestion/README.md`. Only include amenities that come straight from OSM tags. Flag any category that doesn't map cleanly to OSM.

Review it. This mapping determines everything the filters can show later.

**3b. Fetch:**
> Write `ingestion/sources/osm.py`: one Overpass query per category over the Bengaluru bbox, nodes + ways (use `out center` for ways). Cache raw responses to `ingestion/.cache/` with a timestamp. Respect Overpass usage policy: sequential requests, a descriptive generic User-Agent, retry with backoff on 429/504. CLI: `python -m ingestion.fetch osm`.

**3c. Transform (pure functions, tested):**
> Write the transform: raw OSM element → Place + amenities, following the mapping in ingestion/README.md. Keep `source="osm"`, `source_id="node/123"` style IDs and `source_url` to openstreetmap.org. Never fill a missing field with a guess. Leave it null. Skip elements without a name. Save a small real extract (~20 elements) from the cache as `ingestion/fixtures/` and write pytest tests against it.

**3d. Load:**
> Write `load.py`: upsert on (source, source_id), write a `data_imports` row with counts and status, and wrap it in a transaction. Running it twice must give the same row count.

**Done when:** a full import runs, running it a second time adds 0 rows, and you spot-check 10 random places on openstreetmap.org to confirm the data matches. Run `SELECT category, count(*) FROM places GROUP BY 1` and check that the numbers look reasonable.

---

### Phase 4: Read API (1–2 sessions)

**Prompt:**
> Build read-only FastAPI endpoints with Pydantic schemas and pytest tests (against a test DB with fixture data):
> - `GET /places?bbox=w,s,e,n&categories=cafe,park&locality=slug&amenities=outdoor_seating&limit=` → GeoJSON FeatureCollection with minimal properties (id, name, category).
> - `GET /places/{id}` → full detail, including amenities, images, source, attribution, last_updated.
> - `GET /search?q=` → partial-match suggestions across place names, localities and categories, ranked by trigram similarity, max 10.
> - `GET /localities` and `GET /localities/{slug}` (with category counts).
> - `GET /meta/filters?categories=` → which amenity filters actually have data (PRODUCT.md: "only display filters supported by available data").
> - `GET /meta/sources` → sources, licences and last import time.
> CORS for localhost:3000. Generate a TypeScript type file for the web app from the OpenAPI schema.

**Done when:** `/docs` shows every endpoint, the tests pass and `curl` with a bbox returns real places.

---

### Phase 5: Markers and clustering (1 session)

> Connect MapView to `/places`. Fetch on `moveend` (debounced) for the current bbox and selected categories. Use a GeoJSON source with `cluster: true`. Show cluster circles with counts and category-coloured points from lib/categories.ts. Clicking a cluster zooms in; clicking a point selects the place (store `?place=id` in the URL). Show a loading indicator and handle empty and error states.

**Done when:** panning loads new points, clusters split when you zoom in, and the browser back button deselects the place.

---

### Phase 6: Place details (1 session)

> Build `<PlaceDetail>`, which shows in the right panel on desktop and in the bottom sheet on mobile. Show only fields that exist: name, category, address, coordinates, amenities, opening hours, website/phone, photos. Always show: data source with link, licence/attribution, last updated date, and a "Directions" link (OpenStreetMap or Google Maps URL from lat/lng). No placeholder text for missing fields. Hide the section instead.

**Done when:** you've opened a place with rich data and one with almost none, and neither shows invented or "N/A" filler.

---

### Phase 7: Search (1 session)

> Build `<SearchBar>` with debounced suggestions from `/search`, grouped by Places / Localities / Categories, with keyboard navigation (↑ ↓ Enter Esc) and accessible combobox ARIA. Selecting a place flies the map to it and opens details. Selecting a locality fits its bounds. Selecting a category toggles that chip.

**Done when:** "kora" suggests Koramangala, "third wave" finds the matching cafés (if they're in OSM), and everything works with only the keyboard.

---

### Phase 8: Categories and filters (1 session)

> Make category chips multi-select, synced to the URL. Build `<FilterPanel>`: locality select, distance-from-map-centre slider, and category-specific amenity toggles, showing only those returned by `/meta/filters` for the current categories. All filter state lives in URL params so links are shareable.

**Done when:** you refresh the page and keep the same view and filters, and no filter appears that returns 0 results across the whole dataset.

---

### Phase 9: Neighbourhoods (1–2 sessions)

⚠️ **Data risk:** OSM often has no polygon boundaries for neighbourhoods like "Indiranagar". Ask Claude to investigate before building:

> Investigate (don't build yet) where we can get boundaries for the 10 localities in PRODUCT.md §5.6: OSM admin/place boundaries, OpenCity ward boundaries, or OSM `place=suburb` nodes with a radius. Report what exists for each locality and the licence. Recommend an approach and how to label approximate areas honestly in the UI.

Then:
> Ingest localities using the approved approach, assign `places.locality` by spatial join, and build `/localities/[slug]` pages: map zoomed to the area, category distribution (simple bar chart) and a list of places.

**Done when:** each of the 10 localities has a page, and any approximate boundaries are labelled as approximate.

---

### Phase 10: Attribution and polish (1 session)

> Add an `/about` page with data sources, licences (ODbL for OSM, plus any others used), import dates from `/meta/sources`, and the "© OpenStreetMap contributors" notice. Audit the app for: responsive layout at 375/768/1280px, focus states, colour contrast, loading skeletons, subtle transitions, Lighthouse performance. Fix what you find and list what you changed.

---

### Phase 11: Deploy (1 session)

> Prepare deployment: Vercel for apps/web (env var for API URL), Render for apps/api (Dockerfile or render.yaml), managed Postgres with PostGIS (compare Neon / Supabase / Render options; check PostGIS + pg_trgm support). Write a DEPLOY.md runbook including how to run migrations and ingestion against prod. Do not deploy anything. I will run the steps myself.

Do the deploy yourself, following DEPLOY.md.

---

## 3. Prompting tips

| Do | Don't |
|---|---|
| "Read PRODUCT.md §5.4 and implement only the cafe filters." | "Add filters." |
| "Done when: X, Y, Z." | Leave the finish line vague |
| "Propose first, don't code yet." for anything involving data or the schema | Let Claude invent an OSM tag mapping silently |
| "Don't touch files outside apps/web/components/Search*." | Allow unrelated rewrites |
| Paste the exact error or a screenshot | Write "it's broken" |
| "Explain the tradeoff and recommend one." | Ask for an open-ended list of options |
| `git diff` before every commit | Commit blindly |

**Useful Claude Code features:**
- **Plan mode** (`Shift+Tab`): use it for every phase.
- **`/clear`** between phases. **`/compact`** if one phase runs long.
- **`@file`** to point Claude at exact files, e.g. `@apps/web/components/MapView.tsx`.
- **`/code-review`** before committing a large phase.
- **Screenshots:** drag a screenshot into the terminal to show UI bugs.
- **`#` memory shortcut:** type `# always use uv for python` to append a rule to CLAUDE.md.
- **`! command`** to run a shell command yourself and show Claude the output.

**When Claude gets stuck (same bug after 2 tries):**
1. Stop it, then `git checkout .`
2. `/clear`
3. Write a new prompt that includes what you learned, e.g. "MapLibre fails because X. Fix it by Y."

---

## 4. Rules to add to CLAUDE.md as you go

Add these as Phase 0 finishes:

```markdown
## Commands
- Web: `cd apps/web && npm run lint && npm run typecheck`
- API: `cd apps/api && ruff check . && pytest`
- DB: `docker compose up -d db`; migrations: `alembic upgrade head`

## Data rules
- Fixtures must be real extracts from source data, never hand-written places.
- Missing fields stay null; UI hides them. Never show "N/A" or guessed values.
- Every place keeps source, source_id, source_url, licence, attribution.

## Scope
- Work only on the phase/task requested. Don't implement PRODUCT.md §11 features.
```

---

## 5. Milestone checklist

- [ ] P0: Repo, tooling, Docker PostGIS
- [ ] P1: Responsive map shell
- [ ] P2: Schema and migrations
- [ ] P3: OSM ingestion (tested, idempotent)
- [ ] P4: Read API (tested)
- [ ] P5: Markers and clustering
- [ ] P6: Place details
- [ ] P7: Search
- [ ] P8: Categories and filters
- [ ] P9: Neighbourhoods
- [ ] P10: Attribution and polish
- [ ] P11: Deployed

**Realistic pace:** 1–2 phases per evening, so the MVP takes about 2 weeks part-time. Phase 3 (data) and Phase 9 (localities) will take longest. Don't skimp on them, because the whole product depends on the data.

**After the MVP:** add Wikidata/Wikimedia Commons enrichment for museums and landmarks (with photo licences), then features from PRODUCT.md §11, one at a time, each with its own planning session.
