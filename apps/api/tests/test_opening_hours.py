"""Opening hours: parsing and "open now". No database needed for the parser.

Inputs are real opening_hours values from Bengaluru places in OSM (2026-12-15).
"""

from datetime import datetime

import pytest

from app.opening_hours import IST, Interval, is_open, parse


def at(day: str, time: str) -> datetime:
    """A time in Bengaluru in the week of Mon 14 Dec 2026."""
    days = ["Mo", "Tu", "We", "Th", "Fr", "Sa", "Su"]
    hour, minute = (int(x) for x in time.split(":"))
    return datetime(2026, 12, 14 + days.index(day), hour, minute, tzinfo=IST)


@pytest.mark.parametrize(
    "text",
    [
        "24/7",
        "11:00-23:00",
        "5:30-22:00",
        "11:00 - 23:00",
        "Mo-Su 07:00-23:00",
        "12:00-15:30,19:00-23:00",
        "Mo-Su 12:00-01:00",
        "Tu-Su 11:00-19:00",
        "PH,Mo-Su 08:00-22:00",
        "Mo-Su,PH 11:00-23:00",
    ],
)
def test_supported_forms_parse(text):
    assert parse(text) is not None


@pytest.mark.parametrize(
    "text",
    [
        "sunrise-sunset",
        "NA",
        "Tue - Sun 9.00am to 9.00pm",
        "6 AM - 11 PM",
        "Mo-Su 05:00-23:00; PH open",
        "Tu-Su 08:00-20:00; PH off; Sa[4] off; Tu[2] off",
        "Mo,Tu[2,4],PH off; Tu-Su 10:00-17:00",
        "Mo-Su,PH 07:00-21:00; Tu off; 2025 Nov 01-2025 Dec 15 off",
        "",
        None,
    ],
)
def test_unsupported_forms_say_nothing(text):
    assert parse(text) is None


def test_daily_hours():
    schedule = parse("11:00-23:00")
    assert len(schedule) == 7
    assert is_open(schedule, at("We", "11:00"))
    assert not is_open(schedule, at("We", "10:59"))
    assert not is_open(schedule, at("We", "23:00"))


def test_closed_day():
    schedule = parse("Tu-Su 11:00-19:00")  # Champaca
    assert not is_open(schedule, at("Mo", "12:00"))
    assert is_open(schedule, at("Tu", "12:00"))


def test_after_midnight_counts_for_the_next_morning():
    schedule = parse("Mo-Su 12:00-01:00")
    assert Interval(0, 12 * 60, 25 * 60) in schedule
    assert is_open(schedule, at("Tu", "00:30"))  # Monday's evening, still open
    assert not is_open(schedule, at("Tu", "01:00"))


def test_split_hours():
    schedule = parse("12:00-15:30,19:00-23:00")
    assert is_open(schedule, at("Fr", "13:00"))
    assert not is_open(schedule, at("Fr", "17:00"))
    assert is_open(schedule, at("Fr", "20:00"))


def test_later_rule_replaces_earlier_for_its_days():
    schedule = parse("Mo-Su 09:00-21:00; Su off")
    assert is_open(schedule, at("Sa", "10:00"))
    assert not is_open(schedule, at("Su", "10:00"))


def test_weekday_range_wraps():
    schedule = parse("Fr-Mo 10:00-18:00")
    assert {i.day for i in schedule} == {4, 5, 6, 0}


def test_always_open():
    schedule = parse("24/7")
    assert is_open(schedule, at("Su", "03:00"))


def test_compares_in_bengaluru_time():
    from datetime import UTC

    schedule = parse("11:00-23:00")
    # 05:45 UTC is 11:15 in Bengaluru.
    assert is_open(schedule, datetime(2026, 12, 16, 5, 45, tzinfo=UTC))
