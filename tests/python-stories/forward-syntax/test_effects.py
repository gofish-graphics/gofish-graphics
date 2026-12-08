"""Equivalent of Effects.stories.tsx — Forward Syntax/Effects."""

from gofish import Color, Effect, Pattern, chart, rect, spread, text

VALUES = [
    {"k": "a", "v": 28},
    {"k": "b", "v": 55},
    {"k": "c", "v": 43},
    {"k": "d", "v": 91},
    {"k": "e", "v": 64},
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


def _panel(effect, name):
    return spread(
        [
            chart(VALUES, w=200, h=120, axes=False)
            .flow(spread(by="k", dir="x", spacing=10))
            .mark(rect(h="v", fill="steelblue", effect=effect)),
            text(text=name, font_size=12, fill="black"),
        ],
        dir="y",
        spacing=12,
        alignment="middle",
    )


def story_grid():
    return (
        spread(
            [
                spread(
                    [
                        _panel(None, "no effect"),
                        _panel(Effect.shadow, "Effect.shadow()"),
                        _panel(Effect.blur(2), "Effect.blur(2)"),
                    ],
                    dir="x",
                    spacing=40,
                ),
                spread(
                    [
                        _panel(Effect.roughen, "Effect.roughen()"),
                        _panel(Effect.grain, "Effect.grain()"),
                        _panel(Effect.threshold, "Effect.threshold()"),
                    ],
                    dir="x",
                    spacing=40,
                ),
            ],
            dir="y",
            spacing=30,
        ),
        {"w": 760, "h": 380},
    )


def story_list():
    return (
        chart(VALUES, w=300, h=200)
        .flow(spread(by="k", dir="x", spacing=12))
        .mark(
            rect(
                h="v",
                fill="#e8a33d",
                effect=[Effect.roughen(), Effect.shadow(y=3, blur=3)],
            )
        ),
        {},
    )


def story_sketch():
    return (
        chart(
            METHODS,
            w=360,
            h=260,
            color=Color.palette(
                [
                    Pattern.lines(gap=6),
                    Pattern.cross(angle=0, gap=8),
                    Pattern.dots(gap=6, r=1.5),
                ]
            ),
        )
        .flow(
            spread(by="region", dir="x", spacing=24),
            spread(by="method", dir="x", spacing=4),
        )
        .mark(
            rect(
                h="count",
                fill="method",
                stroke="black",
                stroke_width=1.5,
                effect=Effect.roughen(amount=1.5),
            )
        ),
        {},
    )


def story_scan():
    return (
        chart(
            METHODS,
            w=360,
            h=260,
            color=Color.palette(
                [
                    Pattern.lines(gap=5),
                    Pattern.cross(angle=0, gap=7),
                    Pattern.dots(gap=6, r=1.4),
                ]
            ),
            effect=[Effect.roughen(), Effect.threshold(level=0.25)],
        )
        .flow(
            spread(by="region", dir="x", spacing=24),
            spread(by="method", dir="x", spacing=2),
        )
        .mark(rect(h="count", fill="method", stroke="black", stroke_width=1)),
        {},
    )
