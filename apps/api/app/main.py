import os

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.middleware.gzip import GZipMiddleware
from fastapi.routing import APIRoute

from app.routers import localities, meta, places, search, trees


def _operation_id(route: APIRoute) -> str:
    # Clean names in OpenAPI and the generated TypeScript (e.g. "list_places").
    return route.name


app = FastAPI(
    title="BLR Atlas API",
    version="0.1.0",
    description="Read-only API. Data © OpenStreetMap contributors (ODbL); see /meta/sources.",
    generate_unique_id_function=_operation_id,
)

# Comma-separated; the web dev server by default.
_origins = os.environ.get("CORS_ORIGINS", "http://localhost:3000")
app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in _origins.split(",") if o.strip()],
    allow_methods=["GET"],
    allow_headers=["*"],
)

# /places for the whole city is ~1.9 MB of JSON; gzip makes it ~7x smaller.
# Level 6 is half the CPU of the default 9 for a response ~3% larger.
app.add_middleware(GZipMiddleware, minimum_size=1000, compresslevel=6)


@app.get("/health", tags=["meta"])
def health() -> dict[str, str]:
    return {"status": "ok"}


app.include_router(places.router)
app.include_router(search.router)
app.include_router(localities.router)
app.include_router(meta.router)
app.include_router(trees.router)
