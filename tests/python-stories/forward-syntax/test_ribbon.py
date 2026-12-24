"""Equivalent of Ribbon.stories.tsx — Forward Syntax/Ribbon."""

from gofish import percent, Coord, chart, field, fr, rect, ribbon, spread, stack
from python_stories.data import SEAFOOD


def story_basic():
    return (
        chart(SEAFOOD, w=400, h=400)
        .flow(
            spread(by="lake", dir="x", spacing=fr(3)),
            stack(by=field("species").sort("count"), dir="y"),
        )
        .mark(rect(h="count", fill="species"))
        .layer(ribbon(opacity=0.8)),
        {},
    )


def story_polar():
    return (
        chart(SEAFOOD, w=400, h=400, coord=Coord.clock(inner_radius=percent(20)))
        .flow(
            spread(by="lake", dir="x", spacing=fr(3)),
            stack(by=field("species").sort("count"), dir="y"),
        )
        .mark(rect(h="count", fill="species"))
        .layer(ribbon(opacity=0.8)),
        {},
    )
