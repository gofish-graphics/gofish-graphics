"""Equivalent of Legends.stories.tsx — Legends.

A field's legend is stated under its `scales` entry, and the chart's
`legend` places the block. The stories that write a legend by hand, as a
chart of `domain(field)` or as `legend(field)`, are exempt
(`tests/.python-sync-exempt`).
"""

from gofish import (
    Color,
    Constraint,
    Coord,
    Legend,
    chart,
    circle,
    field,
    layer,
    petal,
    rect,
    scatter,
    spread,
    stack,
)
from python_stories.data import (
    CATCH_LOCATIONS,
    COLORS,
    GAPMINDER_COUNTRIES,
    SEAFOOD,
)


def bars(**options):
    """Stacked bars of the catch per lake, colored by species."""
    return (
        chart(SEAFOOD, **{"w": 320, "h": 220, **options})
        .flow(spread(by="lake", dir="x"), stack(by="species", dir="y"))
        .mark(rect(h="count", fill="species"))
    )


def story_default():
    """The default: swatches right of the plot, top-aligned."""
    return bars(), {}


def story_field_legend_off():
    """One field's legend turned off; the marks keep their colors."""
    return bars(scales={"species": {"legend": False}}), {}


def story_swatches_on_top():
    """Swatches laid out in a row, titled, in a block above the plot."""
    return (
        bars(
            legend={"side": "top"},
            scales={
                "species": {"legend": Legend.swatches(dir="x", title="Species")}
            },
        ),
        {},
    )


BLUES = Color.gradient(["#deebf7", "#08306b"])

# The catch, its count of fish named `fish`, so it is not read in the unit
# of a count of rows (a histogram's bars), which is named `count`.
CATCHES = [
    {**{k: v for k, v in d.items() if k != "count"}, "fish": d["count"]}
    for d in SEAFOOD
]


def heatmap(**options):
    """A heatmap of the catch, each cell filled by its count."""
    return (
        chart(CATCHES, **options)
        .flow(
            spread(by="lake", dir="x", spacing=2),
            spread(by="species", dir="y", spacing=2),
        )
        .mark(rect(w=44, h=28, fill="fish"))
    )


def story_ramp_on_top():
    """The gradient's ramp, laid along x, in a block above the plot."""
    return (
        heatmap(
            legend={"side": "top"},
            scales={"fish": {"color": BLUES, "legend": Legend.ramp(dir="x")}},
        ),
        {},
    )


# The catch at each lake, placed along x by the lake's location.
CATCH_BY_LAKE = [{**d, "x": CATCH_LOCATIONS[d["lake"]]["x"]} for d in SEAFOOD]


def flower(radius):
    """The flower glyph: a stem as tall as the lake's catch, and a fan of
    petals, one per species, each as wide as its share of the catch."""
    return layer([
        rect(w=4, h="count", fill=COLORS["colorGreen5"]).name("stem"),
        chart(coord=Coord.polar(), axes=False)
        .flow(
            stack(
                by="species",
                dir="x",
                h=radius,
                size=field("count").normalize(),
            )
        )
        .mark(petal(fill="species"))
        .name("head"),
    ]).relate(lambda stem, head: [
        Constraint.align([stem, head], x="middle", y=["end", "middle"]),
    ])


def story_flower_on_example():
    """The flower chart with its two guides hung on Lake F's flower, magnified
    to 300 px tall: a bracket along its stem, and the species' swatches beside
    its head."""
    return (
        chart(
            CATCH_BY_LAKE,
            w=380,
            h=340,
            axes=False,
            scales={
                "count": {
                    "legend": Legend.bracket(
                        title="stem height = the lake's catch"
                    )
                },
                "species": {
                    "legend": Legend.swatches(title="petal color = species")
                },
            },
            legend={
                "title": "one flower = one lake",
                "example": {"where": {"lake": "Lake F"}, "h": 300},
            },
        )
        .flow(scatter(by="lake", x="x"))
        .mark(flower(30)),
        {},
    )


def story_bubble_on_example():
    """A bubble chart with its region guide hung on China's bubble, the
    leader running to China's own row."""
    return (
        chart(
            GAPMINDER_COUNTRIES,
            w=420,
            h=300,
            scales={
                "Population": {
                    "legend": Legend.bracket(title="area = population")
                },
                "Region": {"legend": Legend.swatches(title="color = region")},
            },
            legend={"example": {"where": {"Country": "China"}, "w": 90}},
        )
        .flow(scatter(by="Country", x="FertilityRate", y="LifeExpectancy"))
        .mark(circle(area="Population", fill="Region", opacity=0.7)),
        {},
    )


def story_bars_on_example():
    """Stacked bars with the guides hung on the bar GoFish picks: the one
    nearest the middle of the counts and of the species."""
    return bars(legend={"example": True}), {}


def story_bars_on_example_left():
    """The same, the block left of the plot, the example 160 px tall."""
    return bars(legend={"side": "left", "example": {"h": 160}}), {}
