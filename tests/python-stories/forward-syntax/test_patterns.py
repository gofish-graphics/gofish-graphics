"""Equivalent of Patterns.stories.tsx — Forward Syntax/Patterns."""

from gofish import (
    Color,
    Coord,
    Pattern,
    atop,
    chart,
    circle,
    ellipse,
    layer,
    polygon,
    rect,
    spread,
    stack,
    text,
)
from python_stories.data import SEAFOOD

COUNTS = [
    {"cat": "a", "count": 30},
    {"cat": "b", "count": 80},
    {"cat": "c", "count": 55},
    {"cat": "d", "count": 72},
]

CATCHES = [
    {"lake": "Erie", "kind": "wild", "count": 30},
    {"lake": "Erie", "kind": "farmed", "count": 20},
    {"lake": "Huron", "kind": "wild", "count": 45},
    {"lake": "Huron", "kind": "farmed", "count": 35},
    {"lake": "Ontario", "kind": "wild", "count": 25},
    {"lake": "Ontario", "kind": "farmed", "count": 50},
    {"lake": "Superior", "kind": "wild", "count": 40},
    {"lake": "Superior", "kind": "farmed", "count": 15},
]

METHODS = [
    {"region": "North", "method": "net", "count": 42},
    {"region": "North", "method": "line", "count": 28},
    {"region": "North", "method": "trap", "count": 18},
    {"region": "South", "method": "net", "count": 30},
    {"region": "South", "method": "line", "count": 40},
    {"region": "South", "method": "trap", "count": 22},
    {"region": "East", "method": "net", "count": 25},
    {"region": "East", "method": "line", "count": 20},
    {"region": "East", "method": "trap", "count": 35},
]


def story_grid():
    def swatch(fill, name):
        return spread(
            [
                rect(w=64, h=64, fill=fill, stroke="black", stroke_width=1),
                text(text=name, font_size=12),
            ],
            dir="y",
            spacing=6,
            alignment="middle",
        )

    return (
        spread(
            [
                swatch(Pattern.lines, "lines"),
                swatch(Pattern.lines(angle=-45), "angle -45"),
                swatch(Pattern.lines(angle=0, gap=4), "angle 0"),
                swatch(Pattern.cross, "cross"),
                swatch(Pattern.cross(angle=0, gap=8), "cross 0"),
                swatch(Pattern.dots, "dots"),
                swatch(Pattern.dots(gap=8, r=2), "dots r 2"),
                swatch(Pattern.solid(color="steelblue"), "solid"),
                swatch(
                    Pattern.lines(color="white", background="black", width=2),
                    "background",
                ),
            ],
            dir="x",
            spacing=16,
        ),
        {"w": 820, "h": 120},
    )


def story_stacked_bars():
    return (
        chart(
            CATCHES,
            w=360,
            h=260,
            scales={"discrete": {"color": Color.palette(
                {
                    "wild": Pattern.lines(gap=7),
                    "farmed": Pattern.dots(gap=6, r=1.5),
                }
            )}},
        )
        .flow(
            spread(by="lake", dir="x", spacing=0),
            stack(by="kind", dir="y"),
        )
        .mark(rect(h="count", fill="kind", stroke="black", stroke_width=1)),
        {},
    )


def story_palette():
    return (
        chart(
            METHODS,
            w=360,
            h=260,
            scales={"discrete": {"color": Color.palette(
                [
                    Pattern.lines(gap=5),
                    Pattern.cross(angle=0, gap=7),
                    Pattern.dots(gap=5, r=1.2),
                ]
            )}},
        )
        .flow(
            spread(by="region", dir="x", spacing=24),
            spread(by="method", dir="x", spacing=2),
        )
        .mark(rect(h="count", fill="method", stroke="black", stroke_width=1)),
        {},
    )


def story_color_and_pattern():
    return (
        chart(CATCHES, w=360, h=260)
        .flow(
            spread(by="lake", dir="x", spacing=8),
            stack(by="kind", dir="y"),
        )
        .mark(
            lambda d: rect(
                h="count",
                fill=Pattern.lines(color="lake", width=2, gap=6)
                if d[0]["kind"] == "wild"
                else Pattern.dots(color="lake", r=1.5, gap=5),
                stroke="lake",
                stroke_width=1,
            )(d)
        ),
        {},
    )


def story_polar():
    return (
        chart(
            COUNTS,
            coord=Coord.clock(),
            w=300,
            h=300,
            scales={"discrete": {"color": Color.palette(
                [
                    Pattern.lines,
                    Pattern.cross(angle=0, gap=8),
                    Pattern.dots,
                    Pattern.lines(angle=-45, gap=4),
                ]
            )}},
        )
        .flow(stack(by="cat", dir="x"))
        .mark(rect(w="count", fill="cat", stroke="black", stroke_width=1)),
        {},
    )


def story_repeat_custom_unit():
    return (
        chart(COUNTS, w=320, h=220)
        .flow(spread(by="cat", dir="x"))
        .mark(
            rect(
                h="count",
                fill=Pattern.repeat(
                    circle(r=3.5, fill="none", stroke="teal", stroke_width=1),
                    spacing=2,
                ),
                stroke="teal",
                stroke_width=1,
            )
        ),
        {},
    )


def story_palette_repeat():
    return (
        chart(
            CATCHES,
            w=360,
            h=260,
            scales={"discrete": {"color": Color.palette(
                [
                    Pattern.repeat(circle(r=2, fill="black"), spacing=3),
                    Pattern.lines(gap=5),
                ]
            )}},
        )
        .flow(
            spread(by="lake", dir="x", spacing=8),
            stack(by="kind", dir="y"),
        )
        .mark(rect(h="count", fill="kind", stroke="black", stroke_width=1)),
        {},
    )


def story_stroke():
    return (
        chart(COUNTS, w=320, h=220)
        .flow(spread(by="cat", dir="x", spacing=16))
        .mark(
            rect(
                h="count",
                fill="white",
                stroke=Pattern.lines(gap=4),
                stroke_width=8,
            )
        ),
        {},
    )


def story_fill_and_stroke():
    return (
        chart(COUNTS, w=320, h=220)
        .flow(spread(by="cat", dir="x", spacing=16))
        .mark(
            lambda d: rect(
                h="count",
                fill="cat" if d[0]["count"] < 60 else Pattern.dots,
                stroke=Pattern.lines(gap=4),
                stroke_width=8,
            )(d)
        ),
        {},
    )


def story_pattern_text():
    return (
        chart(COUNTS[:1], w=320, h=100, axes=False).mark(
            text(
                text="GoFish",
                font_size=72,
                font_weight="bold",
                fill=Pattern.lines(gap=3, width=1.5),
            )
        ),
        {},
    )


def story_labeled():
    return (
        chart(COUNTS, w=320, h=220)
        .flow(spread(by="cat", dir="x"))
        .mark(
            lambda d: rect(
                h="count",
                fill=Pattern.lines(color="#888", background="black", width=2)
                if d[0]["count"] > 60
                else Pattern.dots(color="#bbb"),
            ).label("count", placement="center")(d)
        ),
        {},
    )


DOT_GAP = 6


def _dots_grid(cols, rows):
    return layer(
        [
            circle(
                cx=DOT_GAP / 2 + (i % cols) * DOT_GAP,
                cy=DOT_GAP / 2 + (i // cols) * DOT_GAP,
                r=1,
                fill="black",
            )
            for i in range(rows * cols)
        ]
    )


def story_atop_equivalence():
    def bars(m):
        return chart(COUNTS, w=240, h=200).flow(spread(by="cat", dir="x")).mark(m)

    return (
        layer(
            [
                spread(
                    [
                        bars(rect(h="count", fill=Pattern.dots(anchor="box"))),
                        bars(
                            atop(
                                [
                                    rect(h="count", fill="black").hidden(),
                                    _dots_grid(10, 34),
                                ]
                            )
                        ),
                    ],
                    dir="x",
                    spacing=40,
                )
            ]
        ),
        {"w": 640, "h": 260},
    )


STRATA = [
    {"bed": 1, "rock": "conglomerate", "thickness": 6, "grain": 5},
    {"bed": 2, "rock": "sandstone", "thickness": 14, "grain": 4},
    {"bed": 3, "rock": "shale", "thickness": 9, "grain": 1},
    {"bed": 4, "rock": "coal", "thickness": 2, "grain": 1},
    {"bed": 5, "rock": "shale", "thickness": 6, "grain": 1},
    {"bed": 6, "rock": "sandstone", "thickness": 8, "grain": 4},
    {"bed": 7, "rock": "limestone", "thickness": 16, "grain": 3},
    {"bed": 8, "rock": "shale", "thickness": 5, "grain": 1},
    {"bed": 9, "rock": "limestone", "thickness": 10, "grain": 3},
]

PEBBLES = layer(
    [
        circle(cx=4, cy=4, r=3.5, fill="white", stroke="black", stroke_width=1),
        circle(cx=12, cy=9, r=2.5, fill="white", stroke="black", stroke_width=1),
    ]
)
DASHES = layer(
    [
        rect(x=0, y=0, w=7, h=1, fill="black"),
        rect(x=6, y=4, w=7, h=1, fill="black"),
    ]
)
BRICKS = layer(
    [
        rect(x=0, y=0, w=16, h=0.8, fill="black"),
        rect(x=0, y=0, w=0.8, h=5, fill="black"),
        rect(x=0, y=5, w=16, h=0.8, fill="black"),
        rect(x=8, y=5, w=0.8, h=5, fill="black"),
    ]
)


def story_stratigraphic_column():
    return (
        chart(
            STRATA,
            w=200,
            h=420,
            axes={"x": False, "y": {"title": "m"}},
            scales={"discrete": {"color": Color.palette(
                {
                    "conglomerate": Pattern.repeat(PEBBLES, spacing=1),
                    "sandstone": Pattern.dots(gap=5, r=1),
                    "shale": Pattern.repeat(DASHES, spacing=2),
                    "coal": Pattern.solid(color="black"),
                    "limestone": Pattern.repeat(BRICKS),
                }
            )}},
        )
        .flow(stack(by="bed", dir="y", alignment="start"))
        .mark(
            rect(
                h="thickness",
                w="grain",
                fill="rock",
                stroke="black",
                stroke_width=1,
            )
        ),
        {},
    )


SALES = [
    {"year": "2018", "value": 21, "status": "actual"},
    {"year": "2019", "value": 24, "status": "actual"},
    {"year": "2020", "value": 22, "status": "actual"},
    {"year": "2021", "value": 27, "status": "actual"},
    {"year": "2022", "value": 31, "status": "actual"},
    {"year": "2023", "value": 34, "status": "actual"},
    {"year": "2024", "value": 38, "status": "actual"},
    {"year": "2025", "value": 41, "status": "projected"},
    {"year": "2026", "value": 45, "status": "projected"},
    {"year": "2027", "value": 48, "status": "projected"},
    {"year": "2028", "value": 52, "status": "projected"},
]


def story_actual_versus_projected():
    return (
        chart(
            SALES,
            w=440,
            h=260,
            scales={"discrete": {"color": Color.palette(
                {
                    "actual": Pattern.solid(color="#2f6690"),
                    "projected": Pattern.lines(color="#2f6690", gap=5, width=1.5),
                }
            )}},
        )
        .flow(spread(by="year", dir="x", spacing=6))
        .mark(rect(h="value", fill="status", stroke="#2f6690", stroke_width=1.5)),
        {},
    )


FISH = layer(
    [
        ellipse(x=0, y=0, w=20, h=13, fill="#1d4e89"),
        polygon(points=[[17, 6.5], [26, 0], [26, 13]], fill="#1d4e89"),
        circle(cx=5.5, cy=5, r=1.5, fill="white"),
    ]
)


def story_pictogram():
    return (
        chart(SEAFOOD, w=420, h=190)
        .flow(spread(by="lake", dir="y", spacing=22))
        .mark(
            rect(
                w="count",
                h=13,
                fill=Pattern.repeat(FISH, spacing=[4, 0], anchor="box"),
            )
        ),
        {},
    )
