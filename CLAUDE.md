
# BLR Atlas — Development Instructions

- Read PRODUCT.md before implementing features.
- Use Next.js, TypeScript and Tailwind CSS.
- Use reusable React components.
- Write clean, maintainable code.
- Follow responsive design principles.
- Never invent real-world place information.
- Preserve data source attribution and licensing.
- Avoid unnecessary dependencies.
- Don't modify unrelated functionality.
- Run lint and typecheck after implementation.
- Build incrementally and explain important decisions.

## Commands
- Web checks: `cd apps/web && npm run lint && npm run typecheck`
- API checks: `cd apps/api && uv run ruff check . ../../db/migrations && uv run pytest`
- Ingestion checks: `cd ingestion && uv run ruff check . && uv run pytest`
- Fetch OSM (from repo root): `uv run --project ingestion python -m ingestion.fetch osm`
- Transform dry run (from repo root): `uv run --project ingestion python -m ingestion.transform osm`
- Load into DB (from repo root, DB running): `uv run --project ingestion python -m ingestion.load osm`
- Localities (from repo root): `uv run --project ingestion python -m ingestion.fetch localities`, then `... ingestion.load localities`
- Photos (from repo root, after osm and localities): `uv run --project ingestion python -m ingestion.fetch wikimedia`, then `... ingestion.load wikimedia`
- Wikipedia descriptions (from repo root, after osm): `uv run --project ingestion python -m ingestion.fetch wikipedia`, then `... ingestion.load wikipedia`
- Trees for the 3D map (from repo root): `uv run --project ingestion python -m ingestion.fetch trees`, then `... ingestion.load trees`
- After API changes: `cd apps/api && uv run python -m app.openapi_export && cd ../web && npm run gen:api`
- Run web: `cd apps/web && npm run dev` (http://localhost:3000)
- Run API: `cd apps/api && uv run uvicorn app.main:app --reload --port 8000`
- DB: `docker compose up -d db` (Docker Desktop must be running). Host port is 5433, not 5432.
- Migrations: `cd apps/api && uv run alembic upgrade head`; after changing models, `uv run alembic check` must report no changes.
- Python is managed with uv; never use bare pip.

## Data rules
- Fixtures must be real extracts from source data, never hand-written places.
- Missing fields stay null; UI hides them. Never show "N/A" or guessed values.
- Every place keeps source, source_id, source_url, licence, attribution.

## Scope
- Work only on the phase/task requested. Don't implement PRODUCT.md §11 features.
