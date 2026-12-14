# Read API image. Build from the repo root, because Alembic's migrations live
# in db/migrations (alembic.ini points at ../../db/migrations):
#   docker build -f apps/api/Dockerfile -t blr-atlas-api .
FROM ghcr.io/astral-sh/uv:python3.12-bookworm-slim

ENV UV_COMPILE_BYTECODE=1 \
    UV_LINK_MODE=copy \
    PYTHONUNBUFFERED=1

WORKDIR /app/apps/api

# Dependencies first, so code changes don't reinstall them.
COPY apps/api/pyproject.toml apps/api/uv.lock ./
RUN uv sync --locked --no-dev --no-install-project

COPY apps/api/ ./
COPY db/ /app/db/
RUN uv sync --locked --no-dev

ENV PATH="/app/apps/api/.venv/bin:$PATH"

# Render (and most hosts) pass the port in $PORT.
CMD ["sh", "-c", "uvicorn app.main:app --host 0.0.0.0 --port ${PORT:-8000} --proxy-headers --forwarded-allow-ips='*'"]
