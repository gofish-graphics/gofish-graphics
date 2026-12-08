"""Equivalent of Pack.stories.tsx — Forward Syntax/Pack."""

import math

from gofish import Shape, chart, circle, enclose, pack
from python_stories.data import SEAFOOD


def story_nested():
    return (
        chart(SEAFOOD)
        .flow(pack(by="lake"), pack())
        .mark(circle(r=12, fill="species")),
        {},
    )


def story_nested_by_count():
    return (
        chart(SEAFOOD)
        .flow(pack(by="lake"), pack())
        .mark(lambda d: circle(r=3 * math.sqrt(d[0]["count"]), fill="species")(d)),
        {},
    )


def story_fits_its_box():
    return (
        chart(SEAFOOD, w=400, h=300)
        .flow(pack(spacing=2))
        .mark(circle(area="count", fill="species")),
        {},
    )


def story_nested_fits_its_box():
    return (
        chart(SEAFOOD, w=400, h=400)
        .flow(
            pack(by="lake", spacing=6),
            enclose(
                shape=Shape.fillet(radius=8),
                padding=3,
                fill="none",
                stroke="#999",
            ),
            pack(spacing=2),
        )
        .mark(circle(area="count", fill="species")),
        {},
    )
