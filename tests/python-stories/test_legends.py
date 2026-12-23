"""Equivalent of Legends.stories.tsx — Legends.

A field's legend is stated under its `scales` entry, the chart's `legend`
places the block, and a legend can be written by hand as a chart of
`domain(field)` or placed as `legend(field)`.
"""

import statistics

from gofish import (
    Binning,
    Color,
    Constraint,
    Coord,
    Legend,
    TextStyle,
    Tone,
    chart,
    circle,
    derive,
    domain,
    field,
    group,
    layer,
    legend,
    partition,
    petal,
    rect,
    scatter,
    spread,
    stack,
    text,
)
from python_stories.data import (
    CATCH_LOCATIONS,
    COLORS,
    GAPMINDER_COUNTRIES,
    PENGUINS,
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


# The render root owns every scale, so the default block of a figure that
# places its legend by hand is turned off where it is rendered.
HAND_PLACED = {"legend": False}


def hand_legend():
    """A legend written by hand: a chart of the species scale's values, one
    circle and label each."""
    return (
        chart(domain("species"))
        .flow(spread(dir="y", spacing=6, alignment="start"))
        .mark(
            spread(
                [
                    circle(r=5, fill="species"),
                    text(text="species", fill="#555"),
                ],
                dir="x",
                spacing=6,
                alignment="middle",
            )
        )
    )


def story_hand_written_beside():
    """The hand-written legend beside the plot, placed with spread."""
    return (
        spread([bars(), hand_legend()], dir="x", spacing=24, alignment="start"),
        HAND_PLACED,
    )


def story_hand_written_first():
    """The same legend placed before the plot: its rows are read off the
    scale and add nothing to it, so the plot keeps its colors."""
    return (
        spread([hand_legend(), bars()], dir="x", spacing=24, alignment="start"),
        HAND_PLACED,
    )


def story_ramp_and_samples():
    """A gradient's ramp, and under the plot a strip of 24 samples of the
    same scale drawn by hand."""
    return (
        spread(
            [
                chart(PENGUINS, w=300, h=220)
                .flow(scatter(x="Flipper Length (mm)", y="Body Mass (g)"))
                .mark(circle(r=3, fill="Body Mass (g)")),
                chart(domain("Body Mass (g)").sample(24))
                .flow(spread(dir="x", spacing=0))
                .mark(rect(w=12, h=12, fill="Body Mass (g)")),
            ],
            dir="y",
            spacing=16,
            alignment="start",
        ),
        {},
    )


def story_placed_by_relate():
    """`legend("species")` placed by hand with `.relate`: left of the plot,
    aligned with its top."""
    return (
        layer([bars().name("plot"), legend("species").name("key")]).relate(
            lambda plot, key: [
                Constraint.distribute([key, plot], dir="x", spacing=24),
                Constraint.align([key, plot], y="start"),
            ]
        ),
        {},
    )


def story_hand_written_length():
    """A length legend written by hand: a chart of round values of the count
    scale, each a bar drawn through the plot's own scale, beside the plot,
    its zero level with the plot's."""
    return (
        spread(
            [
                bars(),
                chart(domain("count").ticks(3), axes=False)
                .flow(
                    derive(lambda rows: [d for d in rows if d["count"] > 0]),
                    spread(dir="x", spacing=10, alignment="start"),
                )
                .mark(
                    spread(
                        [
                            rect(w=8, h="count", fill="#bbb"),
                            text(text="count", fill="#555"),
                        ],
                        dir="x",
                        spacing=4,
                        alignment="end",
                    )
                ),
            ],
            dir="x",
            spacing=24,
            alignment="baseline",
        ),
        HAND_PLACED,
    )


def bubbles():
    """A bubble chart of the countries, each circle's area its population."""
    return (
        chart(GAPMINDER_COUNTRIES, w=420, h=300)
        .flow(scatter(by="Country", x="FertilityRate", y="LifeExpectancy"))
        .mark(circle(area="Population", fill="Region", opacity=0.7))
    )


def compact(n):
    """`n` as `Intl.NumberFormat("en-US", {notation: "compact"})` writes a
    round population."""
    return f"{n / 1e9:g}B" if n >= 1e9 else f"{n / 1e6:g}M"


def populations(rows):
    """The rows above zero, each with its value written out: Python's
    `.label()` takes a field, not a function."""
    return [
        {**d, "label": compact(d["Population"])} for d in rows if d["Population"] > 0
    ]


def ring(placement, **label):
    """A circle as large as the plot draws its population, labeled with it."""
    return circle(
        area="Population", fill="none", stroke="#555", stroke_width=1
    ).label("label", placement=placement, color="#555", **label)


def story_size_legend():
    """A size legend written by hand beside a bubble chart: a chart of round
    values of the population scale, each a circle drawn at the plot's own
    size for that value, labeled with its value on its right."""
    return (
        spread(
            [
                bubbles(),
                chart(domain("Population").ticks(3), axes=False)
                .flow(
                    derive(populations),
                    spread(dir="y", spacing=8),
                )
                .mark(ring("outset-right")),
            ],
            dir="x",
            spacing=24,
            alignment="start",
        ),
        HAND_PLACED,
    )


def story_nested_circles():
    """A nested size legend: circles of round values of the population scale
    that share one center and one bottom, each labeled inside its top."""
    return (
        layer(
            [
                spread(
                    [
                        bubbles(),
                        chart(domain("Population").ticks(3), axes=False)
                        .flow(
                            derive(populations),
                            group(alignment={"x": "middle", "y": "start"}),
                        )
                        .mark(ring("inset-top", font={"size": 10})),
                    ],
                    dir="x",
                    spacing=24,
                    alignment="start",
                )
            ],
            scales={"Population": {"size": 70}},
        ),
        HAND_PLACED,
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


def story_ramp_with_histogram():
    """The gradient's ramp written by hand, with a histogram of the plot's
    counts above it: the two charts are spread along y, so they share one map
    along x."""
    return (
        layer(
            [
                spread(
                    [
                        heatmap(),
                        spread(
                            [
                                chart(CATCHES, w=160, h=50, axes=False)
                                .flow(
                                    partition(
                                        by=field("fish").bin(Binning.step(5)),
                                        dir="x",
                                    )
                                )
                                .mark(
                                    rect(
                                        h=field("fish").count(),
                                        fill="#bbb",
                                        inset=0.5,
                                    )
                                ),
                                chart(
                                    domain("fish").sample(40),
                                    w=160,
                                    axes={"x": {"title": "fish"}, "y": False},
                                )
                                .flow(scatter(x="fish"))
                                .mark(rect(w=5, h=12, fill="fish")),
                            ],
                            dir="y",
                            spacing=2,
                            alignment="start",
                        ),
                    ],
                    dir="x",
                    spacing=24,
                    alignment="start",
                )
            ],
            scales={"fish": {"color": BLUES}},
        ),
        HAND_PLACED,
    )


# The catch at each lake, placed along x by the lake's location.
CATCH_BY_LAKE = [{**d, "x": CATCH_LOCATIONS[d["lake"]]["x"]} for d in SEAFOOD]


def petals(radius, rows=None):
    """A fan of petals, one per species, each as wide as its share of the
    catch."""
    options = {"coord": Coord.polar(), "axes": False}
    base = chart(**options) if rows is None else chart(rows, **options)
    return base.flow(
        stack(
            by="species",
            dir="x",
            h=radius,
            size=field("count").normalize(),
        )
    ).mark(petal(fill="species"))


def stem():
    """A stem as tall as the lake's catch."""
    return rect(w=4, h="count", fill=COLORS["colorGreen5"])


def flower(radius):
    """The flower glyph: the petals at the top of the stem."""
    return layer([stem().name("stem"), petals(radius).name("head")]).relate(
        lambda stem, head: [
            Constraint.align([stem, head], x="middle", y=["end", "middle"]),
        ]
    )


def story_flower_on_example():
    """The flower chart with its two guides hung on Lake F's flower, drawn at
    the plot's size: a bracket along its stem, under the species'
    swatches."""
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
                    "legend": Legend.swatches(dir="x", title="petal color = species")
                },
            },
            legend={
                "title": "one flower = one lake",
                "align": "end",
                "example": {"where": {"lake": "Lake F"}},
            },
        )
        .flow(scatter(by="lake", x="x"))
        .mark(flower(30)),
        {},
    )


LAKE_F = [d for d in CATCH_BY_LAKE if d["lake"] == "Lake F"]


def stem_key():
    """Lake F's stem, with a bracket as long as it and the catch it shows."""
    return chart(LAKE_F, axes=False).mark(
        layer(
            [
                stem().name("stem"),
                rect(w=1, h="count", fill=Tone("muted")).name("line"),
                rect(w=6, h=1, fill=Tone("muted")).name("top"),
                rect(w=6, h=1, fill=Tone("muted")).name("bottom"),
                spread(
                    [
                        text(
                            text="stem height = the lake's catch",
                            font=TextStyle("fieldTitle"),
                        ),
                        text(
                            text=field("count").sum(),
                            font=TextStyle("caption"),
                            fill=Tone("muted"),
                        ),
                    ],
                    dir="y",
                    spacing=3,
                    alignment="start",
                ).name("label"),
            ]
        ).relate(
            lambda stem, line, top, bottom, label: [
                Constraint.distribute([stem, line, label], dir="x", spacing=6),
                Constraint.align([line, top, bottom], x="start"),
                Constraint.align([stem, line, bottom], y="start"),
                Constraint.align([line, top], y="end"),
                Constraint.align([line, label], y="middle"),
            ]
        )
    )


def story_flower_in_two_parts():
    """The flower chart with a legend written by hand in two parts, both drawn
    from Lake F's catch at the plot's scales: the flower alone over the colors
    of its petals, and the stem alone with its height."""
    return (
        spread(
            [
                chart(CATCH_BY_LAKE, w=380, h=340, axes=False)
                .flow(scatter(by="lake", x="x"))
                .mark(flower(30)),
                spread(
                    [
                        text(
                            text="one flower = one lake",
                            font=TextStyle("legendTitle"),
                        ),
                        spread(
                            [
                                petals(30, LAKE_F),
                                legend(
                                    "species",
                                    Legend.swatches(
                                        dir="x", title="petal color = species"
                                    ),
                                ),
                            ],
                            dir="y",
                            spacing=8,
                            alignment="start",
                        ),
                        stem_key(),
                    ],
                    dir="y",
                    spacing=20,
                    alignment="start",
                ),
            ],
            dir="x",
            spacing=24,
            alignment="end",
        ),
        HAND_PLACED,
    )


def story_bubble_on_example():
    """A bubble chart with its region guide hung on China's bubble,
    drawn at the plot's size."""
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
            legend={"example": {"where": {"Country": "China"}}},
        )
        .flow(scatter(by="Country", x="FertilityRate", y="LifeExpectancy"))
        .mark(circle(area="Population", fill="Region", opacity=0.7)),
        {},
    )


def story_bars_on_example():
    """Stacked bars with the guides hung on the first bar the
    chart draws."""
    return bars(legend={"example": True}), {}


def story_bars_on_example_left():
    """The same, the block left of the plot."""
    return bars(legend={"side": "left", "example": True}), {}


# Each penguin's thirds of beak depth and beak length, as one value: "0 2"
# is the shallowest third and the longest.
BEAKS = [
    d
    for d in PENGUINS
    if d["Beak Length (mm)"] is not None and d["Beak Depth (mm)"] is not None
]


def third(column):
    cuts = statistics.quantiles(
        [d[column] for d in BEAKS], n=3, method="inclusive"
    )
    return lambda x: sum(x >= c for c in cuts)


depth_third = third("Beak Depth (mm)")
length_third = third("Beak Length (mm)")
BEAK_THIRDS = [
    {
        **d,
        "thirds": f"{depth_third(d['Beak Depth (mm)'])} "
        f"{length_third(d['Beak Length (mm)'])}",
    }
    for d in BEAKS
]

BIVARIATE = Color.palette(
    {
        "0 0": "#e8e8e8",
        "0 1": "#ace4e4",
        "0 2": "#5ac8c8",
        "1 0": "#dfb0d6",
        "1 1": "#a5add3",
        "1 2": "#5698b9",
        "2 0": "#be64ac",
        "2 1": "#8c62aa",
        "2 2": "#3b4994",
    }
)


def note(s, **options):
    """An annotation's text."""
    return text(text=s, font={"size": 10}, fill="#444", **options)


def split_thirds(rows):
    """Each value split into its two parts, the deepest first, so it is on
    top."""
    parts = [
        {**d, "depth": d["thirds"].split(" ")[0], "length": d["thirds"].split(" ")[1]}
        for d in rows
    ]
    return sorted(parts, key=lambda d: (-int(d["depth"]), int(d["length"])))


def story_bivariate():
    """A color of two fields at once, and its legend: the values of the one
    color scale, split back into their two parts and laid out as a grid."""
    return (
        layer(
            [
                spread(
                    [
                        chart(BEAK_THIRDS, w=320, h=260)
                        .flow(scatter(x="Beak Length (mm)", y="Beak Depth (mm)"))
                        .mark(circle(r=3.5, fill="thirds")),
                        layer(
                            [
                                chart(domain("thirds"), axes=False)
                                .flow(
                                    derive(split_thirds),
                                    spread(by="length", dir="x", spacing=1),
                                    spread(by="depth", dir="y", spacing=1),
                                )
                                .mark(rect(w=22, h=22, fill="thirds"))
                                .name("grid"),
                                note("longer beak →").name("xTitle"),
                                note("deeper beak →", rotate=-90).name("yTitle"),
                            ]
                        ).relate(
                            lambda grid, xTitle, yTitle: [
                                Constraint.distribute(
                                    [xTitle, grid], dir="y", spacing=4
                                ),
                                Constraint.align([grid, xTitle], x="middle"),
                                Constraint.distribute(
                                    [yTitle, grid], dir="x", spacing=4
                                ),
                                Constraint.align([grid, yTitle], y="middle"),
                            ]
                        ),
                    ],
                    dir="x",
                    spacing=24,
                    alignment="end",
                )
            ],
            scales={"thirds": {"color": BIVARIATE}},
        ),
        HAND_PLACED,
    )


def five_numbers(xs):
    xs = sorted(x for x in xs if x is not None)
    q1, median, q3 = statistics.quantiles(xs, n=4, method="inclusive")
    return {"lo": xs[0], "q1": q1, "median": median, "q3": q3, "hi": xs[-1]}


def box_glyph():
    """The box plot's glyph, as the BoxPlot story draws it."""
    mass = field("Body Mass (g)").reduce(five_numbers, unit="g")
    return layer(
        [
            rect(x=11.5, w=1, y=mass.lo(), y2=mass.hi(), fill="gray").name(
                "whisker"
            ),
            rect(w=24, y=mass.q1(), y2=mass.q3(), fill="Species").name("box"),
            rect(w=24, h=1.5, y=mass.median(), fill="white").name("median"),
        ]
    )


def tick(w):
    """A thin line from a part to its note."""
    return rect(w=w, h=0.75, fill="#999")


def box_notes(whisker, box, median, tHi, tQ3, tMed, tQ1, tLo, nHi, nQ3, nMed, nQ1, nLo):
    parts = [
        (whisker, "end", tHi, nHi),
        (box, "end", tQ3, nQ3),
        (median, "middle", tMed, nMed),
        (box, "start", tQ1, nQ1),
        (whisker, "start", tLo, nLo),
    ]
    return [
        constraint
        for part, edge, line, label in parts
        for constraint in (
            Constraint.distribute([part, line], dir="x", spacing=1),
            Constraint.distribute([line, label], dir="x", spacing=4),
            Constraint.align([part, line, label], y=[edge, "middle", "middle"]),
        )
    ]


def story_how_to_read_box_plot():
    """How to read a box plot: the Gentoo box drawn again by the same glyph,
    taller, on a scale of its own, with a note on each of its parts."""
    return (
        spread(
            [
                chart(PENGUINS, h=300)
                .flow(spread(by="Species", dir="x", spacing=40))
                .mark(box_glyph()),
                chart(
                    [d for d in PENGUINS if d["Species"] == "Gentoo"],
                    axes=False,
                    h=320,
                    scales={"g": {"domain": "independent"}},
                ).mark(
                    layer(
                        [
                            box_glyph(),
                            tick(41.5).name("tHi"),
                            tick(30).name("tQ3"),
                            tick(30).name("tMed"),
                            tick(30).name("tQ1"),
                            tick(41.5).name("tLo"),
                            note("largest value").name("nHi"),
                            note("75% of penguins weigh less").name("nQ3"),
                            note("median").name("nMed"),
                            note("25% of penguins weigh less").name("nQ1"),
                            note("smallest value").name("nLo"),
                        ]
                    ).relate(box_notes)
                ),
            ],
            dir="x",
            spacing=40,
            alignment="end",
        ),
        HAND_PLACED,
    )
