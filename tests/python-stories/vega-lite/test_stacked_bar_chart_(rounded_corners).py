"""Equivalent of Bar/StackedBarChartRounded.stories.tsx — Vega-Lite/Stacked Bar Chart (Rounded Corners)."""

from datetime import datetime, timezone

from gofish import chart, derive, field, spread, stack, rect, Color
from python_stories.vega_data_urls import read_csv

MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]


def _js_month_index(date_str: str) -> int:
    """Mirror JS `new Date(date_str).getMonth()` — see test_stacked_bar_chart.py."""
    dt = datetime.strptime(date_str, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    return dt.astimezone().month - 1


def _with_month(data):
    return [
        {"month": MONTHS[_js_month_index(str(row["date"]))], **row} for row in data
    ]


def story_default():
    df = read_csv("seattle-weather.csv")
    weather = df.to_dict("records")
    return (
        chart(
            weather,
            scales={"discrete": {"color": Color.palette({
                "sun": "#e7ba52",
                "fog": "#dfdfdf",
                "drizzle": "#79a1d5",
                "rain": "#1f77b4",
                "snow": "#9467bd",
            })}},
            w=12 * 20,
            h=300,
        )
        .flow(
            derive(_with_month),
            spread(by=field("month").sort(MONTHS), dir="x"),
            stack(by="weather", dir="y"),
        )
        .mark(rect(h=field("date").count(), fill="weather", rx=3, ry=3)),
        {},
    )
