"""Equivalent of forwardsyntax/FirstFit.stories.tsx — Forward Syntax/First Fit.

`first_fit([a, b, c])` draws the first alternative that fits the room it is
given. Each pair of stories renders one spec at two sizes, so the switch
shows.
"""

import math

from gofish import chart, datum, first_fit, line, rect, spread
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


def _visits_line():
    return line(x="day", y="visitors", stroke="#4e79a7", stroke_width=2)


def _full_or_sparkline():
    return first_fit(
        [
            chart(VISITS, w=360, h=180, axes=True).mark(_visits_line()),
            chart(VISITS, axes=False).mark(_visits_line()),
        ]
    )


def story_sparkline_wide():
    return (_full_or_sparkline(), {"w": 480, "h": 260})


def story_sparkline_narrow():
    return (_full_or_sparkline(), {"w": 200, "h": 60})


def _labeled():
    return first_fit(
        [
            chart(TOTALS, axes=True)
            .flow(spread(by="lake", dir="x", spacing=4))
            .mark(rect(w=56, h="count", fill="#59a14f").label("caption")),
            chart(TOTALS, axes=True)
            .flow(spread(by="lake", dir="x", spacing=4))
            .mark(rect(h="count", fill="#59a14f")),
        ]
    )


def story_labels_wide():
    return (_labeled(), {"w": 480, "h": 260})


def story_labels_narrow():
    return (_labeled(), {"w": 260, "h": 260})


def _wide_or_thin():
    return (
        chart(TOTALS, axes=True)
        .flow(spread(by="lake", dir="x", spacing=4))
        .mark(
            lambda d: first_fit(
                [
                    rect(w=40, h=datum(d[0]["count"]), fill="#e15759"),
                    rect(w=10, h=datum(d[0]["count"]), fill="#e15759"),
                ]
            )
        )
    )


def story_per_bar_wide():
    return (_wide_or_thin(), {"w": 360, "h": 260})


def story_per_bar_narrow():
    return (_wide_or_thin(), {"w": 220, "h": 260})


def story_none_fits():
    return (
        first_fit(
            [
                rect(w=320, h=120, fill="#f28e2b"),
                rect(w=260, h=120, fill="#76b7b2"),
            ]
        ),
        {"w": 200, "h": 160},
    )
