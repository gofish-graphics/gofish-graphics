"""Equivalent of TitanicUnitDots.stories.tsx — atom/TitanicUnitDots."""

import pandas as pd

from gofish import chart, circle, tile, Color, Tiling


def story_default():
    titanic_passengers = pd.read_json(
        "packages/gofish-graphics/src/data/titanicPassengers.json"
    )
    # Match JS titanicPassengers.ts: fare must be numeric for `tile`'s
    # data-driven `h: "fare"` sizing — string fares produce NaN layouts.

    tier_fare = {1: 85, 2: 40, 3: 14}
    titanic_passengers["fare"] = pd.to_numeric(
        titanic_passengers["fare"], errors="coerce"
    )
    mask = titanic_passengers["fare"].isna() | (titanic_passengers["fare"] < 0)
    titanic_passengers.loc[mask, "fare"] = titanic_passengers.loc[mask, "pclass"].map(tier_fare).fillna(1)

    return (
        chart(
            titanic_passengers,
            scales={"survived": {"color": Color.palette(["#2b8cbe", "#ff8408"])}},
            w=1000,
            h=320,
        )
        .facet(by="pclass", dir="x")
        .flow(
            tile(
                h="fare",
                size="fare",
                spacing=0,
                tiling=Tiling.squarify(ratio=1),
                sort="desc",
            )
        )
        .mark(circle(fill="survived", stroke="#ccc", stroke_width=1)),
        {},
    )
