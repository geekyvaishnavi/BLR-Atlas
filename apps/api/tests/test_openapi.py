from app.openapi_export import OPENAPI_PATH, render


def test_committed_openapi_is_current() -> None:
    # If this fails: uv run python -m app.openapi_export && (cd ../web && npm run gen:api)
    assert OPENAPI_PATH.read_text() == render()
