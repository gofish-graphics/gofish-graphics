"""Equivalent of CoordAlong.stories.tsx — Forward Syntax/Coord Along."""

import math

from gofish import (
    chart,
    circle,
    Color,
    ellipse,
    layer,
    line,
    rect,
    scatter,
    spread,
    Coord,
)

# Du Bois, assessed value of household and kitchen furniture owned by
# Georgia Negroes, in dollars (1900 Paris Exposition), with each year's
# label.
_FURNITURE = [
    {"year": year, "value": value, "label": f"{year}: ${value:,}"}
    for year, value in [
        ("1875", 21186),
        ("1880", 498532),
        ("1885", 736170),
        ("1890", 1173624),
        ("1895", 1322694),
        ("1899", 1434975),
    ]
]

_YEARS = Color.palette(
    {
        "1875": "#e8a0a8",
        "1880": "#9fa8cf",
        "1885": "#b8a58f",
        "1890": "#e8b830",
        "1895": "#cfc8b8",
        "1899": "#dc143c",
    }
)


def _spiral_points(R, pitch, turns, lead_in):
    """A spiral in from 12 o'clock, clockwise, `pitch` apart per turn,
    after a straight run to the right `lead_in` long, so the bars start
    level and the labels hang before them: the points of a line, in
    pixels. Its first turn eases in."""
    ease = math.pi / 4
    pts = [{"x": -lead_in, "y": R}]
    n = math.ceil(turns * 360)
    for i in range(n + 1):
        th = (2 * math.pi * turns * i) / n
        r = R - (pitch / (2 * math.pi)) * (th - ease * (1 - math.exp(-th / ease)))
        pts.append({"x": r * math.sin(th), "y": r * math.cos(th)})
    return pts


# Six lanes of 8 px, 4 px apart, are one turn's pitch: 72 px. The line is
# drawn in a room the size of its points' extent, so one unit of its data is
# one pixel and the pitch stays 72 px.
_PITCH = 72
_SPIRAL_PTS = _spiral_points(230, _PITCH, 3, 110)


def _span(k):
    return max(p[k] for p in _SPIRAL_PTS) - min(p[k] for p in _SPIRAL_PTS)


_SPIRAL = chart(_SPIRAL_PTS, axes=False).flow(scatter(x="x", y="y")).mark(line())


def story_furniture_spiral():
    # Outward from the path is up in the coord, so the first year, on the
    # outside, is last in its lanes; down the page, it is first.
    return (
        chart(
            _FURNITURE,
            coord=Coord.along(_SPIRAL, width=_PITCH),
            w=_span("x"),
            h=_span("y"),
            scales={"discrete": {"color": _YEARS}},
            legend=False,
        )
        .flow(spread(by="year", dir="y", spacing=4, reverse=True))
        .mark(
            rect(w="value", h=8, fill="year").label(
                "label", placement="outset-left", font={"size": 10}
            )
        ),
        {"legend": False},
    )

_BARS = [
    {"k": k, "value": v} for k, v in zip(["A", "B", "C", "D", "E"], [42, 78, 55, 90, 30])
]

# One wave of a sine, left to right: the points of a line.
_WAVE = (
    chart(
        [
            {"x": (8 * i) / 200, "y": math.sin((math.pi * 8 * i) / 200 / 4)}
            for i in range(201)
        ],
        axes=False,
    )
    .flow(scatter(x="x", y="y"))
    .mark(line())
)


def story_wave_bars():
    return (
        chart(
            _BARS,
            coord=Coord.along(_WAVE, width=50),
            axes=True,
            grid=True,
            w=560,
            h=280,
        )
        .flow(spread(by="k", dir="x"))
        .mark(rect(h="value", fill="#3d7cc9")),
        {},
    )


# Lanes of pixels along a spiral, with data on x. What x holds picks the
# map: positions lie on the path's normals, and lengths are as long in
# every lane.
_LANE_PTS = _spiral_points(150, 70, 1.6, 20)


def _lane_span(k):
    return max(p[k] for p in _LANE_PTS) - min(p[k] for p in _LANE_PTS)


def _lane_spiral():
    return (
        chart(_LANE_PTS, axes=False)
        .flow(scatter(x="x", y="y"))
        .mark(line(stroke="#bbb"))
    )


_ON_LANE_SPIRAL = {"w": _lane_span("x"), "h": _lane_span("y")}

_DOTS = [{"lane": lane, "t": 5 * i} for lane in ["p", "q", "r"] for i in range(7)]


def story_dots_in_lanes():
    return (
        chart(
            _DOTS,
            coord=Coord.along(_lane_spiral()),
            axes=True,
            grid=True,
            **_ON_LANE_SPIRAL,
        )
        .flow(spread(by="lane", dir="y", spacing=14), scatter(x="t"))
        .mark(circle(r=3, fill="lane")),
        {},
    )


_LANE_BARS = [
    {"k": "A", "value": 30},
    {"k": "B", "value": 50},
    {"k": "C", "value": 80},
]


def story_bars_in_lanes():
    return (
        chart(
            _LANE_BARS,
            coord=Coord.along(_lane_spiral()),
            axes=True,
            grid=True,
            **_ON_LANE_SPIRAL,
        )
        .flow(spread(by="k", dir="y", spacing=6))
        .mark(rect(w="value", h=10, fill="k")),
        {},
    )


def story_bars_and_dots_in_lanes():
    return (
        layer(
            [
                chart(_LANE_BARS)
                .flow(spread(by="k", dir="y", spacing=6))
                .mark(rect(w="value", h=10, fill="k")),
                chart([d for d in _DOTS if d["lane"] == "p"])
                .flow(scatter(x="t"))
                .mark(circle(r=4, fill="#222")),
            ],
            coord=Coord.along(_lane_spiral()),
            axes=True,
            grid=True,
            **_ON_LANE_SPIRAL,
        ),
        {},
    )


def story_circle():
    return (
        chart(_BARS, coord=Coord.along(ellipse(), width=60), w=300, h=300)
        .flow(spread(by="k", dir="x"))
        .mark(rect(h="value", fill="#3d7cc9")),
        {},
    )
