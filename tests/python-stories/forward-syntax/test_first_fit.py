"""Equivalent of forwardsyntax/FirstFit.stories.tsx — Forward Syntax/First Fit.

`first_fit([a, b, c])` is a choice: the spec stands for the straightline
specs that take one alternative for each choice, and the first of them whose
layout draws nothing past the render's size and has no two labels
overlapping is drawn. Each pair of stories renders one spec at two sizes, so
the switch shows.
"""

import math

from gofish import chart, first_fit, line, rect, spread
from python_stories.data import SEAFOOD

LAKES = ["Lake A", "Lake B", "Lake C", "Lake D", "Lake E", "Lake F"]


def _total(lake):
    return sum(d["count"] for d in SEAFOOD if d["lake"] == lake)


# Total catch per lake, in lake order, with a caption for each.
TOTALS = [
    {"lake": lake, "count": _total(lake), "caption": f"{_total(lake)} fish"}
    for lake in LAKES
]

# Daily visitors at one store over four weeks. `floor(x + 0.5)` is JS's
# `Math.round` (Python's `round` rounds halves to even).
VISITS = [
    {
        "day": day,
        "visitors": math.floor(
            120 + 40 * math.sin(day / 3) + 25 * math.cos(day / 1.7) + 0.5
        ),
    }
    for day in range(28)
]

# Boxes of fruit sold, by fruit.
FRUIT = [
    {"fruit": "Strawberries", "boxes": 42},
    {"fruit": "Blueberries", "boxes": 35},
    {"fruit": "Watermelons", "boxes": 18},
    {"fruit": "Pineapples", "boxes": 23},
    {"fruit": "Raspberries", "boxes": 29},
    {"fruit": "Clementines", "boxes": 31},
]


def _visits_line():
    return line(x="day", y="visitors", stroke="#4e79a7", stroke_width=2)


# ─── A full chart or a sparkline ─────────────────────────────────────────


def _full_or_sparkline():
    return chart(
        VISITS, first_fit([dict(w=360, h=180, axes=True), dict(axes=False)])
    ).mark(_visits_line())


def story_sparkline_wide():
    return (_full_or_sparkline(), {"w": 480, "h": 260})


def story_sparkline_narrow():
    return (_full_or_sparkline(), {"w": 200, "h": 60})


# ─── Captions where they fit ─────────────────────────────────────────────


def _captions():
    return (
        chart(TOTALS, axes=True)
        .flow(spread(by="lake", dir="x", spacing=4))
        .mark(
            first_fit(
                [
                    rect(h="count", fill="#59a14f").label("caption"),
                    rect(h="count", fill="#59a14f"),
                ]
            )
        )
    )


def story_captions_wide():
    return (_captions(), {"w": 480, "h": 260})


def story_captions_narrow():
    return (_captions(), {"w": 260, "h": 260})


# ─── An angle for the axis labels ────────────────────────────────────────


def _angled():
    return (
        chart(FRUIT, axes={"x": {"label": {"angle": first_fit([0, 45, 90])}}})
        .flow(spread(by="fruit", dir="x", spacing=6))
        .mark(rect(h="boxes", fill="#f28e2b"))
    )


def story_angle_wide():
    return (_angled(), {"w": 560, "h": 260})


def story_angle_narrow():
    return (_angled(), {"w": 300, "h": 260})


# ─── The whole label option, hidden last ─────────────────────────────────


def story_label_record_hidden():
    spec = (
        chart(
            FRUIT,
            axes={
                "x": {
                    "label": first_fit(
                        [{"angle": 0}, {"angle": 45}, {"angle": 90}, {"hidden": True}]
                    )
                }
            },
        )
        .flow(spread(by="fruit", dir="x", spacing=2))
        .mark(rect(h="boxes", fill="#76b7b2"))
    )
    return (spec, {"w": 90, "h": 200})


# ─── A grouped axis ──────────────────────────────────────────────────────

REGION_PRODUCT = [
    {"region": region, "product": product, "sales": 30 + ((i * 17 + j * 11) % 40)}
    for i, product in enumerate(["Laptops", "Smartphones", "Accessories", "Wearables"])
    for j, region in enumerate(["North", "South", "West"])
]


def story_grouped_axis():
    spec = (
        chart(
            REGION_PRODUCT,
            axes={"x": {"label": {"angle": first_fit([0, 45, 90])}}},
        )
        .flow(
            spread(by="region", dir="x", spacing=24),
            spread(by="product", dir="x", spacing=0),
        )
        .mark(rect(h="sales", fill="product"))
    )
    return (spec, {"w": 420, "h": 400})


# ─── Two choices ─────────────────────────────────────────────────────────


def story_two_choices():
    spec = (
        chart(TOTALS, first_fit([dict(axes=True), dict(axes=False)]))
        .flow(spread(by="lake", dir="x", spacing=4))
        .mark(
            first_fit(
                [
                    rect(h="count", fill="#e15759").label("caption"),
                    rect(h="count", fill="#e15759"),
                ]
            )
        )
    )
    return (spec, {"w": 275, "h": 300})


# ─── None passes ─────────────────────────────────────────────────────────


def story_none_passes():
    spec = chart(
        VISITS,
        first_fit([dict(w=360, h=180, axes=True), dict(w=260, h=140, axes=True)]),
    ).mark(_visits_line())
    return (spec, {"w": 200, "h": 120})


# ─── Ticks thin with height ──────────────────────────────────────────────

# Visitors at one store, by the hour of a long day.
HOURLY = [
    {
        "hour": 6 + i,
        "visitors": math.floor(22 + 18 * math.sin((i / 15) * math.pi) + 0.5),
    }
    for i in range(16)
]


def _thinning():
    return (
        chart(HOURLY)
        .flow(spread(by="hour", dir="x", spacing=2))
        .mark(rect(h="visitors", fill="#4e79a7"))
    )


def story_ticks_tall():
    return (_thinning(), {"w": 360, "h": 420})


def story_ticks_short():
    return (_thinning(), {"w": 360, "h": 150})


# ─── Automatic label angle ───────────────────────────────────────────────


def _auto_angle():
    return (
        chart(FRUIT, axes={"x": {"label": {"angle": "auto"}}})
        .flow(spread(by="fruit", dir="x", spacing=6))
        .mark(rect(h="boxes"))
    )


def story_auto_wide():
    return (_auto_angle(), {"w": 560, "h": 260})


def story_auto_narrow():
    return (_auto_angle(), {"w": 300, "h": 260})


def story_auto_narrower():
    return (_auto_angle(), {"w": 180, "h": 260})
