"""Cached Wikidata/Wikipedia responses → short place summaries (README §13).

Pure functions, no network. A summary is the opening of the article's
introduction, cut at a sentence end, with Wikipedia's licence and a link to
the article. Text is only tidied (spacing left where references and
pronunciations were stripped), never rewritten.

A wrong OSM link would put another place's text on this one, so:
- the Wikidata item's coordinates are kept, and the load drops a summary
  whose item is far from the place (see load.MAX_LINK_DISTANCE_M);
- an item with no coordinates is kept only if its introduction names the city.
"""

from __future__ import annotations

import json
import re
from collections import Counter
from collections.abc import Mapping
from dataclasses import dataclass, field
from enum import StrEnum
from pathlib import Path

from ingestion.sources.wikipedia import sitelink_titles

SOURCE = "wikipedia"
LICENCE = "CC BY-SA 4.0"
LICENCE_URL = "https://creativecommons.org/licenses/by-sa/4.0/"
ATTRIBUTION = "Wikipedia contributors"
MAX_CHARS = 600
_CITY = re.compile(r"\b(Bengaluru|Bangalore)\b")


class Skip(StrEnum):
    NO_ARTICLE = "no_article"  # the item has no English Wikipedia article
    MISSING = "missing"  # the article doesn't exist (any more)
    # The article redirects elsewhere: merged into a broader one (e.g. a list),
    # so its text isn't about this place.
    REDIRECTED = "redirected"
    DISAMBIGUATION = "disambiguation"
    EMPTY = "empty"
    NOT_IN_CITY = "not_in_city"  # no coordinates, and the text doesn't name the city


@dataclass(frozen=True)
class SummaryRecord:
    text: str
    source_url: str
    # The Wikidata item's coordinates (P625), to check the link; None if it has none.
    item_longitude: float | None
    item_latitude: float | None
    licence: str = LICENCE
    licence_url: str = LICENCE_URL
    attribution: str = ATTRIBUTION
    source: str = SOURCE


@dataclass
class SummariesResult:
    places: dict[str, SummaryRecord] = field(default_factory=dict)  # by OSM source_id
    skipped: Counter[Skip] = field(default_factory=Counter)


def tidy(text: str) -> str:
    """Fix the gaps the plain-text extract leaves where markup was removed."""
    text = re.sub(r"\(\s*[;,]?\s*\)", "", text)  # "()" left by a dropped pronunciation
    text = re.sub(r"\(\s*[;,]\s*", "(", text)  # "(; Kannada: …)"
    text = re.sub(r"[ \t ]+", " ", text)
    text = re.sub(r" +([.,;:!?)])", r"\1", text)
    return text.strip()


# A sentence ends at . ! or ? (maybe followed by a closing quote or bracket),
# then a space; not after an initial ("K. R. Market") or a short abbreviation.
_SENTENCE_END = re.compile(r"[.!?][\"')\]]?(?=\s)")
_NOT_AN_END = re.compile(r"(?:^|[\s(])(?:[A-Z]|Dr|Mr|Mrs|St|Jr|No|lit|Rs|vs|approx)$")


def _sentence_ends(text: str) -> list[int]:
    return [
        m.end() for m in _SENTENCE_END.finditer(text) if not _NOT_AN_END.search(text[: m.start()])
    ]


def shorten(text: str, limit: int = MAX_CHARS) -> str:
    """Whole paragraphs up to `limit`; else the first one cut at a sentence end."""
    paragraphs = [p.strip() for p in text.split("\n") if p.strip()]
    if not paragraphs:
        return ""
    kept = paragraphs[0]
    for paragraph in paragraphs[1:]:
        if len(kept) + 1 + len(paragraph) > limit:
            break
        kept += "\n" + paragraph
    if len(kept) <= limit:
        return kept
    ends = [end for end in _sentence_ends(kept) if end <= limit]
    if ends:
        return kept[: ends[-1]]
    return kept[: limit - 1].rsplit(" ", 1)[0] + "…"


def coordinates(entity: Mapping) -> tuple[float, float] | None:
    """The item's preferred (else first non-deprecated) P625 as (longitude, latitude)."""
    claims = [c for c in entity.get("claims", {}).get("P625", []) if c.get("rank") != "deprecated"]
    claims.sort(key=lambda c: c.get("rank") != "preferred")
    for claim in claims:
        value = claim.get("mainsnak", {}).get("datavalue", {}).get("value", {})
        lat, lon = value.get("latitude"), value.get("longitude")
        if isinstance(lat, (int, float)) and isinstance(lon, (int, float)):
            return float(lon), float(lat)
    return None


def transform_run(responses: Mapping[str, object]) -> SummariesResult:
    links: Mapping[str, str] = responses["links.json"]["places"]  # type: ignore[index]
    entities: dict = {}
    pages: dict[str, Mapping] = {}
    redirected: set[str] = set()
    for name, data in responses.items():
        if name.startswith("wikidata-"):
            entities.update(data.get("entities", {}))  # type: ignore[union-attr]
        elif name.startswith("extracts-"):
            query = data.get("query", {})  # type: ignore[union-attr]
            # Follow the API's title normalisation (e.g. case); note redirects.
            normalized = {m["from"]: m["to"] for m in query.get("normalized", [])}
            redirected.update(m["from"] for m in query.get("redirects", []))
            by_title = {page["title"]: page for page in query.get("pages", [])}
            for asked in {*normalized, *by_title}:
                title = normalized.get(asked, asked)
                if title in by_title:
                    pages[asked] = by_title[title]
                if title in redirected:
                    redirected.add(asked)

    titles = sitelink_titles(entities)
    result = SummariesResult()
    for source_id, qid in sorted(links.items()):
        title = titles.get(qid)
        if title is None:
            result.skipped[Skip.NO_ARTICLE] += 1
            continue
        if title in redirected:
            result.skipped[Skip.REDIRECTED] += 1
            continue
        page = pages.get(title)
        if page is None or page.get("missing") or "fullurl" not in page:
            result.skipped[Skip.MISSING] += 1
            continue
        if "disambiguation" in page.get("pageprops", {}):
            result.skipped[Skip.DISAMBIGUATION] += 1
            continue
        text = shorten(tidy(page.get("extract", "")))
        if not text:
            result.skipped[Skip.EMPTY] += 1
            continue
        where = coordinates(entities.get(qid, {}))
        if where is None and not _CITY.search(text):
            result.skipped[Skip.NOT_IN_CITY] += 1
            continue
        result.places[source_id] = SummaryRecord(
            text=text,
            source_url=page["fullurl"],
            item_longitude=where[0] if where else None,
            item_latitude=where[1] if where else None,
        )
    return result


def read_run(run_dir: Path) -> dict[str, object]:
    manifest = json.loads((run_dir / "manifest.json").read_text())
    return {name: json.loads((run_dir / name).read_text()) for name in manifest["files"]}
