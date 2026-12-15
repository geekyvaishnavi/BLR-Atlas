"""Cached Wikidata/Commons responses → photo records (README §12).

Pure functions, no network. A photo is kept only if Commons states a licence
we can follow (public domain, CC0, CC BY, CC BY-SA) and, when that licence
requires it, who to credit. Anything else is skipped and counted, never
filled in.
"""

from __future__ import annotations

import json
import re
import urllib.parse
from collections import Counter
from collections.abc import Mapping
from dataclasses import dataclass, field
from enum import StrEnum
from html.parser import HTMLParser
from pathlib import Path

from ingestion.hidden_photos import HIDDEN_PHOTOS
from ingestion.sources.wikimedia import p18_files
from ingestion.transform.wikidata import coordinates

SOURCE = "wikimedia_commons"
MAX_PER_PLACE = 3
MIN_WIDTH = 480  # px; smaller looks broken in a 400px-wide card on a retina screen
BITMAPS = frozenset({"image/jpeg", "image/png", "image/webp"})
# Licences that allow reuse with credit (or none) and don't need their full text
# shipped alongside: GFDL does, so a GFDL-only photo is skipped.
_OPEN_LICENCE = re.compile(r"^(Public domain|PD\b.*|CC0\b.*|CC BY(-SA)? \d\.\d\b.*)$")
_NO_CREDIT_NEEDED = re.compile(r"^(Public domain|PD\b.*|CC0\b.*)$")
MAX_ATTRIBUTION = 300


class Skip(StrEnum):
    NOT_ON_COMMONS = "not_on_commons"
    NOT_A_PHOTO = "not_a_photo"
    TOO_SMALL = "too_small"
    LICENCE_NOT_OPEN = "licence_not_open"
    NO_AUTHOR = "no_author"
    HIDDEN = "hidden"  # on our list of photos that aren't of the place (hidden_photos.py)


@dataclass(frozen=True)
class ImageRecord:
    image_url: str
    source_url: str
    licence: str
    licence_url: str | None
    attribution: str
    width: int | None
    height: int | None
    position: int
    source: str = SOURCE
    # For a photo that is a Wikidata item's image: the item's coordinates (P625),
    # so the load can drop photos of a wrongly linked item. None for files OSM
    # names directly, and items without coordinates.
    item_longitude: float | None = None
    item_latitude: float | None = None


@dataclass
class ImagesResult:
    places: dict[str, list[ImageRecord]] = field(default_factory=dict)  # by OSM source_id
    localities: dict[str, list[ImageRecord]] = field(default_factory=dict)  # by slug
    skipped: Counter[Skip] = field(default_factory=Counter)


class _Text(HTMLParser):
    def __init__(self) -> None:
        super().__init__()
        self.parts: list[str] = []

    def handle_data(self, data: str) -> None:
        self.parts.append(data)


def plain_text(html: str | None) -> str | None:
    """Commons' Artist field is HTML (links to user pages); keep only its text."""
    if not html:
        return None
    parser = _Text()
    parser.feed(html)
    parser.close()
    text = " ".join("".join(parser.parts).split())
    if not text:
        return None
    return text if len(text) <= MAX_ATTRIBUTION else text[: MAX_ATTRIBUTION - 1].rstrip() + "…"


def _strip_tracking(url: str) -> str:
    """Commons adds utm_* parameters to file URLs; the file is the same without them."""
    parts = urllib.parse.urlsplit(url)
    query = [(k, v) for k, v in urllib.parse.parse_qsl(parts.query) if not k.startswith("utm_")]
    return urllib.parse.urlunsplit(parts._replace(query=urllib.parse.urlencode(query)))


def _meta(info: Mapping, key: str) -> str | None:
    value = info.get("extmetadata", {}).get(key, {}).get("value")
    return value.strip() if isinstance(value, str) and value.strip() else None


def image_record(
    page: Mapping | None, position: int, item: tuple[float, float] | None = None
) -> ImageRecord | Skip:
    """One Commons file (an imageinfo page) → a record, or why it can't be used."""
    if not page or page.get("missing") or not page.get("imageinfo"):
        return Skip.NOT_ON_COMMONS
    if page.get("title") in HIDDEN_PHOTOS:
        return Skip.HIDDEN
    info = page["imageinfo"][0]
    if info.get("mime") not in BITMAPS:
        return Skip.NOT_A_PHOTO
    if (info.get("width") or 0) < MIN_WIDTH:
        return Skip.TOO_SMALL
    licence = _meta(info, "LicenseShortName")
    if not licence or not _OPEN_LICENCE.match(licence):
        return Skip.LICENCE_NOT_OPEN
    author = plain_text(_meta(info, "Artist"))
    if author is None:
        if not _NO_CREDIT_NEEDED.match(licence):
            return Skip.NO_AUTHOR
        author = "Wikimedia Commons"  # no author stated; credit where it's from
    return ImageRecord(
        image_url=_strip_tracking(info.get("thumburl") or info["url"]),
        source_url=info["descriptionurl"],
        licence=licence,
        licence_url=_meta(info, "LicenseUrl"),
        attribution=author,
        width=info.get("thumbwidth") or info.get("width"),
        height=info.get("thumbheight") or info.get("height"),
        position=position,
        item_longitude=item[0] if item else None,
        item_latitude=item[1] if item else None,
    )


def _images(
    titles: list[str],
    pages: Mapping[str, Mapping],
    result: ImagesResult,
    limit: int,
    *,
    item: tuple[float, float] | None = None,
    direct: str | None = None,
):
    """Records for `titles` (Wikidata's P18 files, then `direct`, a file OSM names)."""
    records: list[ImageRecord] = []
    for title in dict.fromkeys(titles):  # same file from Wikidata and the File: tag: once
        if len(records) == limit:
            break
        # OSM naming the file itself is enough; only item photos depend on the item.
        where = None if title == direct else item
        outcome = image_record(pages.get(title), len(records), where)
        if isinstance(outcome, Skip):
            result.skipped[outcome] += 1
        else:
            records.append(outcome)
    return records


def transform_run(responses: Mapping[str, object]) -> ImagesResult:
    """Photos per place and per locality, Wikidata's choice (P18) first."""
    links: Mapping = responses["links.json"]  # type: ignore[assignment]
    entities: dict = {}
    pages: dict[str, Mapping] = {}
    for name, data in responses.items():
        if name.startswith("wikidata-"):
            entities.update(data.get("entities", {}))  # type: ignore[union-attr]
        elif name.startswith("imageinfo-"):
            query = data.get("query", {})  # type: ignore[union-attr]
            # The API may rewrite a title (e.g. case); look files up by what we asked for.
            renamed = {n["to"]: n["from"] for n in query.get("normalized", [])}
            for page in query.get("pages", []):
                pages[renamed.get(page["title"], page["title"])] = page
                pages[page["title"]] = page
    p18 = p18_files(entities)

    result = ImagesResult()
    for source_id, link in links["places"].items():
        qid = link.get("wikidata", "")
        titles = [*p18.get(qid, []), link.get("wikimedia_commons")]
        records = _images(
            [t for t in titles if t],
            pages,
            result,
            MAX_PER_PLACE,
            item=coordinates(entities.get(qid, {})),
            direct=link.get("wikimedia_commons"),
        )
        if records:
            result.places[source_id] = records
    for slug, link in links["localities"].items():
        records = _images(p18.get(link["wikidata"], []), pages, result, 1)  # one cover photo
        if records:
            result.localities[slug] = records
    return result


def read_run(run_dir: Path) -> dict[str, object]:
    manifest = json.loads((run_dir / "manifest.json").read_text())
    return {name: json.loads((run_dir / name).read_text()) for name in manifest["files"]}
