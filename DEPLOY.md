# Deploying BLR Atlas

A runbook to follow by hand. Nothing here deploys automatically until you
connect the repo to the hosts in steps 3 and 4.

| Part | Host | What's in the repo |
|---|---|---|
| Database (PostgreSQL + PostGIS + pg_trgm) | Neon (recommended, see below) | `db/migrations` (Alembic) |
| Read API (`apps/api`) | Render, Docker web service | `apps/api/Dockerfile`, `render.yaml`, `.dockerignore` |
| Web (`apps/web`) | Vercel | nothing extra; Vercel detects Next.js |
| Ingestion | **your laptop**, pointed at the prod database | `ingestion/` |

Ingestion never runs on a host: it's the only writer, it's run by hand, and it
reads raw downloads from `ingestion/.cache/`, which stays on your machine.

## Choosing the database

The schema needs two extensions: `postgis` and `pg_trgm` (migration `0001`).

| Option | PostGIS + pg_trgm | Free tier catch |
|---|---|---|
| **Neon** | Both on its supported-extensions list | None that matters here, as far as their docs say. Check the current free-plan limits when you sign up. |
| Supabase | `pg_trgm` is pre-installed; confirm PostGIS on their extensions page before choosing | Free projects are **paused** after a week of low activity |
| Render Postgres | `postgis` is on Render's supported list | Free databases **expire after 30 days** (1 GB, one per account) |

**Recommendation: Neon.** It keeps the API (Render) and the database separate,
and the free tier doesn't pause or expire. The dataset is small (about 11k
places), so size limits aren't a concern.

## 0. Before you start

- All checks pass (see README "Checks") and `main` is pushed to GitHub.
- The latest data is loaded and correct locally. Production gets the same
  cached runs from `ingestion/.cache/`.
- Never commit production connection strings. The commands below read
  `DATABASE_URL` from your shell, which takes priority over `.env`.
  To set it without it landing in shell history:

  ```bash
  read -s "DATABASE_URL?Prod DATABASE_URL: " && export DATABASE_URL   # zsh
  ```

  Close the terminal (or `unset DATABASE_URL`) when you're done, so later
  local commands don't hit production.

## 1. Create the database (Neon)

1. Create a project in the region closest to your Render region (e.g. Singapore
   for both, for users in India).
2. Copy the **direct** connection string, not the pooled one (no `-pooler` in
   the host). Use it everywhere: migrations, ingestion and the API. The API is
   a single process, so it doesn't need a pooler.
3. Keep the `?sslmode=require` that Neon puts on the string.

The `postgresql://…` form works as is: the API switches it to the psycopg
driver itself.

## 2. Schema and data (from your laptop)

With `DATABASE_URL` exported as above:

```bash
# Schema: creates postgis + pg_trgm, tables, indexes, constraints
cd apps/api && uv run alembic upgrade head && uv run alembic current   # expect: 0005 (head) or later
cd ../..

# Data, in this order: localities first, so places get their locality on load
uv run --project ingestion python -m ingestion.load localities
uv run --project ingestion python -m ingestion.load osm
uv run --project ingestion python -m ingestion.load wikimedia   # photos; needs the places loaded
uv run --project ingestion python -m ingestion.load wikipedia   # descriptions; needs the places loaded
uv run --project ingestion python -m ingestion.load trees       # trees for the 3D map; needs migration 0008
```

Check it:

```bash
psql "$DATABASE_URL" -c "SELECT category, count(*) FROM places GROUP BY 1 ORDER BY 2 DESC;"
psql "$DATABASE_URL" -c "SELECT source, status, finished_at FROM data_imports ORDER BY id DESC LIMIT 3;"
```

The counts should match your local database (same command without the prod
`DATABASE_URL`).

## 3. API on Render

1. Render dashboard → **New → Blueprint** → pick the repo. Render reads
   `render.yaml` and creates the `blr-atlas-api` web service (Docker, free plan).
2. When asked for environment variables:
   - `DATABASE_URL`: the Neon direct connection string.
   - `CORS_ORIGINS`: leave as `http://localhost:3000` for now. You'll set it in step 5.
3. Wait for the deploy, then check:

   ```bash
   curl https://<your-service>.onrender.com/health        # {"status":"ok"}
   curl https://<your-service>.onrender.com/meta/sources  # osm, place_count, last_import
   ```

Notes:
- The image is built from the repo root (`dockerContext: .`) because the
  migrations live in `db/`. To test the build locally:
  `docker build -f apps/api/Dockerfile -t blr-atlas-api .`
- Free Render web services go to sleep when idle, so the first request after a
  quiet period is slow. A paid instance avoids this.
- `buildFilter` redeploys the API only when `apps/api/` or `db/` changes.

## 4. Web on Vercel

1. Vercel dashboard → **Add New → Project** → import the repo.
2. **Root Directory: `apps/web`.** Framework preset: Next.js (detected). Leave
   the build command as is; `prebuild` copies the MapLibre worker.
3. Environment variables (Production, and Preview if you want previews):
   - `NEXT_PUBLIC_API_URL` = `https://<your-service>.onrender.com` (no trailing slash)
   - `NEXT_PUBLIC_SITE_URL` = the site's public address, e.g. `https://blr-atlas.vercel.app`
     (optional on Vercel: without it, the production domain is used). Link
     previews, the sitemap and robots.txt need absolute URLs.

   `NEXT_PUBLIC_*` values are baked in **at build time**. If you change it,
   redeploy.
4. Deploy and note the production URL, e.g. `https://blr-atlas.vercel.app`.

## 5. Connect them (CORS)

On Render, set `CORS_ORIGINS` to the Vercel production URL (exact origin,
`https://`, no trailing slash). Several are allowed, comma-separated, e.g. to
add a custom domain. Render redeploys on save.

Preview deployments get their own URLs, which this list won't include, so
previews can't call the production API unless you add their URL.

## 6. Verify in production

- [ ] The map loads, and the basemap and "© OpenStreetMap contributors" are visible.
- [ ] Panning shows places, category chips and filters work, URL state survives a refresh.
- [ ] Search ("kora") suggests Koramangala; a place opens with its source link.
- [ ] A locality page loads (e.g. `/localities/koramangala`).
- [ ] `/about` shows the OSM source, ODbL licence and the import date.
- [ ] The browser console has no CORS or mixed-content errors.
- [ ] Mobile width: bottom sheet and chips work.

## Updating

**Code:** push to `main`. Vercel and Render redeploy on their own.

**Schema change:** run the migration against production *before* pushing API
code that needs it:

```bash
cd apps/api && uv run alembic upgrade head     # with prod DATABASE_URL exported
```

**Fresh data:** fetch locally, check it locally, then load into production:

```bash
uv run --project ingestion python -m ingestion.fetch osm     # needs no DATABASE_URL
uv run --project ingestion python -m ingestion.load osm      # local first, check, then again with prod DATABASE_URL
```

Loads upsert on `(source, source_id)`, so re-running is safe.

## Rolling back

- **Web or API code:** use the "Rollback"/"Redeploy" action on an earlier
  deployment in the Vercel or Render dashboard.
- **Schema:** `cd apps/api && uv run alembic downgrade -1` (with prod
  `DATABASE_URL`). Roll the API back first if the current code needs the new schema.
- **Data:** reload a previous cached run. Neon's point-in-time restore is also available.
