import importlib.util
from pathlib import Path

from ingestion.config import BENGALURU_BBOX

API_GEO = Path(__file__).resolve().parents[2] / "apps" / "api" / "app" / "geo.py"


def test_bbox_matches_api():
    # Loaded by path: ingestion must not depend on the API package.
    spec = importlib.util.spec_from_file_location("api_geo", API_GEO)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    assert tuple(BENGALURU_BBOX) == tuple(module.BENGALURU_BBOX)
