"""Write the OpenAPI schema for the web app's generated TypeScript types.

    cd apps/api && uv run python -m app.openapi_export
    cd apps/web && npm run gen:api

tests/test_openapi.py fails if the committed file is out of date.
"""

import json

from app.config import REPO_ROOT
from app.main import app

OPENAPI_PATH = REPO_ROOT / "apps/web/lib/api/openapi.json"


def render() -> str:
    return json.dumps(app.openapi(), indent=2, ensure_ascii=False) + "\n"


if __name__ == "__main__":
    OPENAPI_PATH.parent.mkdir(parents=True, exist_ok=True)
    OPENAPI_PATH.write_text(render())
    print(f"Wrote {OPENAPI_PATH}")
