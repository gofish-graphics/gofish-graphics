"""Equivalent of Time.stories.tsx — Forward Syntax/Time.

QuarterlyBars is exempt: its row labels come from a JS format function.
"""

import math
from datetime import datetime, timedelta, timezone

from gofish import (
    chart,
    scatter,
    spread,
    derive,
    line,
    circle,
    rect,
    Domain,
    Trait,
    Unit,
    Calendar,
    typed,
    Cell,
    partition,
    stack,
)

DAY = timedelta(days=1)


def _prices():
    t = datetime(2023, 11, 1, tzinfo=timezone.utc)
    end = datetime(2024, 12, 31, tzinfo=timezone.utc)
    out = []
    i = 0
    while t <= end:
        p = (
            100
            + 6 * math.sin(i / 45)
            + 2.5 * math.sin(i / 9.3)
            + 1.2 * math.sin(i / 2.7)
            + 0.6 * math.sin(i * 1.9)
        )
        out.append({"date": t.strftime("%Y-%m-%d"), "price": round(p * 100) / 100})
        t += DAY
        i += 1
    return out


PRICES = _prices()


def _readings():
    start = datetime(2024, 2, 28, tzinfo=timezone.utc)
    out = []
    for h in range(85):
        temp = 4 - 5 * math.cos(((h - 3) / 24) * 2 * math.pi) + 0.4 * math.sin(h * 1.7)
        out.append(
            {"time": start + timedelta(hours=h), "temp": round(temp * 10) / 10}
        )
    return out


# Datetimes: a datetime column is a time without a `typed` entry.
READINGS = _readings()

# Hourly readings in New York across the spring daylight saving change, as
# epoch milliseconds read in the zone they are typed with.
NEW_YORK = [
    {
        "time": 1709960400000 + h * 3600000,  # Mar 9 2024, midnight in New York
        "load": round(50 + 30 * math.sin((h / 24) * 2 * math.pi)),
    }
    for h in range(72)
]

RELEASES = [
    {"name": name, "date": date}
    for name, date in [
        ("v1.0", "2018-03-12"),
        ("v1.1", "2018-09-03"),
        ("v1.2", "2019-02-18"),
        ("v2.0", "2019-10-07"),
        ("v2.1", "2020-05-25"),
        ("v2.2", "2020-12-01"),
        ("v3.0", "2021-08-16"),
        ("v3.1", "2022-04-04"),
        ("v3.2", "2022-10-31"),
        ("v4.0", "2023-06-19"),
        ("v4.1", "2024-01-08"),
        ("v5.0", "2024-06-24"),
    ]
]


def _visits():
    start = datetime(2024, 1, 22, tzinfo=timezone.utc)
    return [
        {
            "day": (start + i * DAY).strftime("%Y-%m-%d"),
            "visits": round(
                120 + 40 * math.sin((i / 7) * 2 * math.pi) + 15 * math.sin(i * 1.3)
            ),
        }
        for i in range(70)
    ]


VISITS = _visits()


def story_daily_line():
    return (
        chart(typed(PRICES, values={"date": Unit.time()}), w=560, h=200).mark(
            line(x="date", y="price", stroke="steelblue", stroke_width=2)
        ),
        {},
    )


def story_hourly_line():
    return (
        chart(READINGS, w=560, h=200)
        .mark(line(x="time", y="temp", stroke="steelblue", stroke_width=2)),
        {},
    )


def story_daylight_saving_zone():
    return (
        chart(
            typed(NEW_YORK, values={"time": Unit.time(zone="America/New_York")}),
            w=560,
            h=200,
        ).mark(line(x="time", y="load", stroke="steelblue", stroke_width=2)),
        {},
    )


def story_event_timeline():
    return (
        chart(
            typed(RELEASES, values={"date": Unit.time()}),
            axes={"x": True, "y": False},
            w=560,
        )
        .flow(scatter(by="name", x="date"))
        .mark(circle(r=5, fill="steelblue")),
        {},
    )


def story_week_over_month_rows():
    return (
        chart(
            typed(VISITS, values={"day": Unit.time()}),
            axes={"x": {"levels": [Calendar.week, Calendar.month]}, "y": True},
            w=560,
            h=200,
        ).mark(line(x="day", y="visits", stroke="steelblue", stroke_width=2)),
        {},
    )


def story_vertical_daily_dots():
    return (
        chart(typed(PRICES, values={"date": Unit.time()}), w=300, h=480)
        .flow(scatter(by="date", x="price", y="date"))
        .mark(circle(r=1.5, fill="steelblue")),
        {},
    )


MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun",
          "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


def _monthly_highs(rows):
    high = {}
    for r in rows:
        month = MONTHS[int(r["date"][5:7]) - 1]
        high[month] = max(high.get(month, -math.inf), r["price"])
    out = [{"month": m, "price": p} for m, p in high.items()]
    return sorted(out, key=lambda r: -r["price"])


def story_monthly_highs():
    return (
        chart([p for p in PRICES if p["date"].startswith("2024")], w=480, h=200)
        .flow(
            derive(
                lambda rows: typed(
                    _monthly_highs(rows),
                    values={
                        "month": Unit(
                            domain=Domain.discrete(MONTHS), traits=[Trait.ordered()]
                        )
                    },
                )
            ),
            spread(by="month", dir="x"),
        )
        .mark(rect(h="price", fill="steelblue")),
        {},
    )


# Units shipped from two warehouses each month of 2025; no row holds August.
_SHIPPED = [
    (1, 120, 80), (2, 135, 90), (3, 150, 110), (4, 160, 105),
    (5, 170, 125), (6, 185, 140), (7, 175, 150), (9, 190, 160),
    (10, 205, 170), (11, 230, 190), (12, 260, 210),
]
SHIPPED = [
    {"warehouse": w, "month": f"2025-{m:02d}", "units": n}
    for m, north, south in _SHIPPED
    for w, n in (("North", north), ("South", south))
]


def story_monthly_shipments_by_warehouse():
    return (
        chart(
            typed(
                SHIPPED,
                keys={
                    "warehouse": {},
                    "month": Cell([Calendar.year, Calendar.month]),
                },
                values={"units": Unit("units", traits=[Trait.summable()])},
            ),
            w=560,
            h=220,
        )
        .flow(
            partition(by="month", dir="x"),
            stack(by="warehouse", dir="y"),
        )
        .mark(rect(h="units", fill="warehouse")),
        {},
    )
