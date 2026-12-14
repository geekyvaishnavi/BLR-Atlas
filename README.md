# BLR Atlas

Discover Bengaluru, one place at a time. See [PRODUCT.md](PRODUCT.md) for the product spec and [plan.md](plan.md) for the build plan. To deploy, follow [DEPLOY.md](DEPLOY.md).

## Layout

```
apps/web   Next.js (App Router) + TypeScript + Tailwind
apps/api   FastAPI (read-only API), managed with uv
ingestion  OSM fetch/transform/load scripts (the only writer to the DB); see ingestion/README.md
docker-compose.yml   Local PostgreSQL + PostGIS
```

## Prerequisites

- Node.js 20+ and npm
- [uv](https://docs.astral.sh/uv/) (installs the right Python for you)
- Docker

## Setup

```bash
cp .env.example .env
docker compose up -d db          # PostgreSQL + PostGIS on localhost:5433 (5432 is often taken by a local Postgres)
cd apps/web && npm install
cd ../api && uv sync
```

## Run

```bash
# Web: http://localhost:3000
cd apps/web && npm run dev

# API: http://localhost:8000/health  (docs at /docs)
cd apps/api && uv run uvicorn app.main:app --reload --port 8000
```

## Checks

```bash
# Web
cd apps/web && npm run lint && npm run typecheck

# API
cd apps/api && uv run ruff check . ../../db/migrations && uv run pytest

# Ingestion
cd ingestion && uv run ruff check . && uv run pytest
```

## API

Read-only FastAPI app (`apps/api`). Interactive docs at http://localhost:8000/docs.

| Endpoint | Returns |
|---|---|
| `GET /places?bbox=w,s,e,n&categories=&locality=&amenities=&cuisine=&limit=` | GeoJSON points (id, name, category) |
| `GET /places/{id}` | Full detail with amenities, images, source, licence, attribution |
| `GET /search?q=` | Up to 10 suggestions: categories, localities, places |
| `GET /localities`, `GET /localities/{slug}` | Localities (area, how it was drawn, source) and category counts |
| `GET /meta/filters?categories=` | Filters that have data for those categories, plus cuisines |
| `GET /meta/sources` | Sources, licences, last successful import |

API tests use a separate `blr_atlas_test` database (created and migrated automatically) seeded with real places from `apps/api/tests/fixtures/places.json`. Refresh that file after a new import with `cd apps/api && uv run python -m scripts.export_test_fixture`.

After changing the API, regenerate the web types (a test fails if you forget):

```bash
cd apps/api && uv run python -m app.openapi_export
cd apps/web && npm run gen:api
```

## Database

```bash
docker compose up -d db      # start
docker compose ps            # health status
docker compose down          # stop (data kept in the pgdata volume)
docker compose down -v       # stop and delete all data

# Migrations (Alembic; scripts live in db/migrations, config in apps/api/alembic.ini)
cd apps/api
uv run alembic upgrade head  # apply all migrations
uv run alembic current       # show the applied revision
uv run alembic check         # models and migrations must agree
```

The database listens on **localhost:5433** so it doesn't clash with a locally installed Postgres on 5432.

## Data attribution

Map data © OpenStreetMap contributors, available under the Open Database License (ODbL).
