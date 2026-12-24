"""Equivalent of CoordAxes.stories.tsx — Forward Syntax/Coord Axes."""

import math

from gofish import chart, circle, polygon, rect, scatter, spread, percent, Coord
from python_stories.bird_data import WORLD_110M

_POINTS = [
    {"x": x, "y": y}
    for x, y in [
        (0.5, 12),
        (1.4, 30),
        (2.2, 22),
        (3.1, 48),
        (4.0, 41),
        (4.8, 63),
        (5.9, 55),
        (6.7, 78),
        (7.6, 70),
        (8.8, 88),
        (9.9, 81),
        (11.2, 94),
    ]
]

_BARS = [
    {"k": k, "value": v} for k, v in zip(["A", "B", "C", "D", "E"], [42, 78, 55, 90, 30])
]


def story_clock_points():
    return (
        chart(
            _POINTS,
            coord=Coord.clock(inner_radius=percent(30)),
            axes=True,
            grid=True,
            w=360,
            h=300,
        )
        .flow(scatter(x="x", y="y"))
        .mark(circle(r=3.5, fill="#3d7cc9")),
        {},
    )


def story_clock_bars():
    return (
        chart(
            _BARS,
            coord=Coord.clock(inner_radius=percent(30)),
            axes=True,
            grid=True,
            w=360,
            h=300,
        )
        .flow(spread(by="k", dir="x", spacing=0))
        .mark(
            rect(
                w=(math.pi * 2) / len(_BARS),
                em_x=True,
                h="value",
                fill="#3d7cc9",
                stroke="white",
            )
        ),
        {},
    )


def story_clock_axis_at():
    return (
        chart(
            _POINTS,
            coord=Coord.clock(),
            axes={"theta": {"at": 50}, "r": {"at": 6, "title": "y"}},
            w=360,
            h=300,
        )
        .flow(scatter(x="x", y="y"))
        .mark(circle(r=3.5, fill="#3d7cc9")),
        {},
    )


def story_wavy():
    return (
        chart(_POINTS, coord=Coord.wavy(), axes=True, grid=True, w=360, h=300)
        .flow(scatter(x="x", y="y"))
        .mark(circle(r=3.5, fill="#3d7cc9")),
        {},
    )


def story_geo_grid():
    return (
        chart(WORLD_110M, coord=Coord.geo("equalEarth"), grid=True, w=600, h=400)
        .mark(polygon(points="ring", fill="#f7f7f7", stroke="#aaa")),
        {},
    )


def story_geo_axes():
    return (
        chart(
            WORLD_110M,
            coord=Coord.geo("equalEarth", lon=(-180, -30), lat=(-60, 84)),
            axes=True,
            grid=True,
            w=600,
            h=500,
        )
        .mark(polygon(points="ring", fill="#f7f7f7", stroke="#aaa")),
        {},
    )
