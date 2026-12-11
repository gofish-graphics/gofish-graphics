"""Equivalent of CoordSpiral.stories.tsx — Forward Syntax/Coord Spiral."""

import math

from gofish import chart, datum, rect, scatter, Coord

# Three years of a monthly count with a yearly swing.
_MONTHS = [
    # JS Math.round: half up.
    {"month": i, "count": math.floor(40 + 25 * math.sin((2 * math.pi * (i - 2)) / 12) + i + 0.5)}
    for i in range(36)
]


def story_monthly_bars():
    return (
        chart(
            _MONTHS,
            coord=Coord.spiral(period=12),
            axes=True,
            grid=True,
            w=400,
            h=400,
        )
        .flow(scatter(x="month"))
        .mark(rect(w=datum(0.8), h="count", fill="#3d7cc9")),
        {},
    )
