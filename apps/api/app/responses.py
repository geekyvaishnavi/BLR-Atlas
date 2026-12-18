"""Fast JSON for the big map responses (/places, /trees).

These hold thousands of points. Building a Pydantic object per point and then
serialising it costs most of the request on a small server, so the routes
build plain dicts in the response model's exact shape and serialise them in
one call (pydantic_core.to_json). The routes still declare `response_model`,
which documents the shape in OpenAPI; tests check the output validates
against it.
"""

import gzip
from collections.abc import Mapping
from typing import Any

from fastapi import Request
from fastapi.responses import Response

JSON = "application/json"
# Level 6 is half the CPU of the default 9 for output ~3% larger.
GZIP_LEVEL = 6


def point(longitude: float, latitude: float) -> dict[str, Any]:
    return {"type": "Point", "coordinates": [longitude, latitude]}


class Body:
    """A finished response body, also kept gzipped, so a cached copy is sent as is."""

    __slots__ = ("raw", "gzipped")

    def __init__(self, raw: bytes) -> None:
        self.raw = raw
        self.gzipped = gzip.compress(raw, compresslevel=GZIP_LEVEL)

    def response(self, request: Request, headers: Mapping[str, str]) -> Response:
        # GZipMiddleware leaves responses that already have Content-Encoding alone.
        if "gzip" in request.headers.get("accept-encoding", ""):
            return Response(
                self.gzipped,
                media_type=JSON,
                headers={**headers, "Content-Encoding": "gzip", "Vary": "Accept-Encoding"},
            )
        return Response(self.raw, media_type=JSON, headers={**headers, "Vary": "Accept-Encoding"})
