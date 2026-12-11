"""Equivalent of Bar/StackedBarChart.stories.tsx — Vega-Lite/Stacked Bar Chart."""

from datetime import datetime, timezone

from gofish import chart, derive, field, spread, stack, rect, Color
from python_stories.vega_data_urls import read_csv

MONTHS = [
    "Jan", "Feb", "Mar", "Apr", "May", "Jun",
    "Jul", "Aug", "Sep", "Oct", "Nov", "Dec",
]
WEATHER_ORDER = ["sun", "fog", "drizzle", "rain", "snow"]


def _js_month_index(date_str: str) -> int:
    """Mirror JS `new Date(date_str).getMonth()`.

    JS parses bare "YYYY-MM-DD" strings as UTC midnight and `getMonth()`
    reads the LOCAL month — so in PST a "2012-02-01" string lands in
    January. Replicate that browser-local behavior so Python and JS group
    the same rows into the same months.
    """
    dt = datetime.strptime(date_str, "%Y-%m-%d").replace(tzinfo=timezone.utc)
    return dt.astimezone().month - 1


def _add_month(data):
    out = []
    for row in data:
        out.append({"month": MONTHS[_js_month_index(str(row["date"]))], **row})
    return out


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
            derive(_add_month),
            spread(by="month", dir="x"),
            stack(by=field("weather").sort(WEATHER_ORDER), dir="y"),
        )
        .mark(rect(h=field("date").count(), fill="weather")),
        {},
    )
