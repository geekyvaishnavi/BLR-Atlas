"""OSM opening_hours → a weekly schedule, for the forms we can read exactly.

Supported (what most Bengaluru places use, checked 2026-12-15: 95% of the
1,226 places with opening_hours):
    24/7 · 11:00-23:00 · 5:30-22:00 · 11:00 - 23:00 · Mo-Su 07:00-23:00
    Mo-Fr 10:00-20:00; Sa,Su 11:00-23:00 · 12:00-15:30,19:00-23:00
    Mo-Sa 09:00-21:00; Su off · 12:00-01:00 (closes after midnight)
    PH,Mo-Su 08:00-22:00 (holidays same as every day)

Anything else (sunrise/sunset, public holidays, months, week numbers,
comments, fallback rules) makes parse() return None: then we say nothing about
whether a place is open, rather than guess. The raw text is still shown.

Rules follow the OSM spec's basic semantics: rules are separated by `;`, and
a later rule replaces earlier ones for the days it names. A rule without days
applies to every day.
"""

from __future__ import annotations

import re
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from functools import lru_cache

# Bengaluru: UTC+5:30 all year (India has no daylight saving).
IST = timezone(timedelta(hours=5, minutes=30), "IST")

DAYS = ("Mo", "Tu", "We", "Th", "Fr", "Sa", "Su")
DAY_MINUTES = 24 * 60

_DAY = "(?:Mo|Tu|We|Th|Fr|Sa|Su|PH)"
_DAY_SPAN = rf"{_DAY}(?:\s*-\s*{_DAY})?"
_DAY_LIST = re.compile(rf"^({_DAY_SPAN}(?:\s*,\s*{_DAY_SPAN})*)\s+(.+)$")
_TIME = r"(\d{1,2}):(\d{2})"
_RANGE = re.compile(rf"^{_TIME}\s*-\s*{_TIME}$")
_OFF = frozenset({"off", "closed"})


@dataclass(frozen=True)
class Interval:
    """Open on `day` (0 = Monday) from `opens` to `closes`, in minutes after midnight.

    `closes` may be over 1440: the place closes after midnight, the next day.
    """

    day: int
    opens: int
    closes: int


Schedule = tuple[Interval, ...]


def _days(selector: str) -> list[int] | None:
    days: list[int] = []
    holidays = False
    for part in selector.split(","):
        ends = [d.strip() for d in part.split("-")]
        if ends == ["PH"]:
            holidays = True
            continue
        if "PH" in ends:
            return None
        first = DAYS.index(ends[0])
        last = DAYS.index(ends[-1])
        span = (last - first) % 7  # Fr-Mo wraps over the weekend
        days.extend((first + i) % 7 for i in range(span + 1))
    # "PH,Mo-Su": holidays keep the same hours as every other day, so the
    # answer doesn't depend on which days are holidays. Any other use of PH
    # would, and we don't know the holiday calendar.
    if holidays and set(days) != set(range(7)):
        return None
    return days


def _times(selector: str) -> list[tuple[int, int]] | None:
    if selector.strip().lower() in _OFF:
        return []
    ranges = []
    for part in selector.split(","):
        match = _RANGE.match(part.strip())
        if not match:
            return None
        h1, m1, h2, m2 = (int(g) for g in match.groups())
        if m1 >= 60 or m2 >= 60 or h1 > 24 or h2 > 48:
            return None
        opens, closes = h1 * 60 + m1, h2 * 60 + m2
        if opens >= DAY_MINUTES:
            return None
        if closes <= opens:
            closes += DAY_MINUTES  # 18:00-02:00: closes the next day
        if closes - opens > DAY_MINUTES:
            return None
        ranges.append((opens, closes))
    return ranges


@lru_cache(maxsize=4096)
def parse(text: str | None) -> Schedule | None:
    """The weekly schedule `text` states, or None if its form isn't supported."""
    if not text or not text.strip():
        return None
    text = text.strip()
    if text == "24/7":
        return tuple(Interval(d, 0, DAY_MINUTES) for d in range(7))
    if "||" in text:
        return None

    week: dict[int, list[tuple[int, int]]] = {d: [] for d in range(7)}
    for rule in (r.strip() for r in text.split(";")):
        if not rule:
            continue
        match = _DAY_LIST.match(rule)
        if match:
            days, times = _days(match.group(1)), _times(match.group(2))
        else:
            days, times = list(range(7)), _times(rule)
        if days is None or times is None:
            return None
        for day in days:
            week[day] = list(times)  # a later rule replaces earlier ones for its days
    return tuple(
        Interval(day, opens, closes) for day in range(7) for opens, closes in sorted(week[day])
    )


def is_open(schedule: Schedule, at: datetime) -> bool:
    """Whether the schedule is open at `at` (any timezone; compared in IST)."""
    local = at.astimezone(IST)
    day, minute = local.weekday(), local.hour * 60 + local.minute
    yesterday = (day - 1) % 7
    return any(
        (i.day == day and i.opens <= minute < i.closes)
        or (i.day == yesterday and minute + DAY_MINUTES < i.closes)
        for i in schedule
    )


def now() -> datetime:
    """The current time; a FastAPI dependency, so tests can fix it."""
    return datetime.now(IST)
