"""Equivalent of CoordAlong.stories.tsx — Forward Syntax/Coord Along."""

import math

from gofish import chart, ellipse, line, rect, scatter, spread, Coord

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


def story_circle():
    return (
        chart(_BARS, coord=Coord.along(ellipse()), w=300, h=300)
        .flow(spread(by="k", dir="x"))
        .mark(rect(h="value", fill="#3d7cc9")),
        {},
    )
