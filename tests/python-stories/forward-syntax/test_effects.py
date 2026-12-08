"""Equivalent of Effects.stories.tsx — Forward Syntax/Effects."""

import math

from gofish import (
    Baseline,
    Color,
    Coord,
    Effect,
    Pattern,
    Unit,
    chart,
    derive,
    line,
    rect,
    ribbon,
    spread,
    stack,
    text,
)
from python_stories.data import DRIVING_SHIFTS, NIGHTINGALE, UNEMPLOYMENT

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


TONES = [
    {"k": "a", "v": 20},
    {"k": "b", "v": 32},
    {"k": "c", "v": 44},
    {"k": "d", "v": 70},
    {"k": "e", "v": 82},
    {"k": "f", "v": 95},
]


def _panel(effect, name):
    return spread(
        [
            chart(
                TONES,
                w=160,
                h=110,
                axes=False,
                color=Color.gradient(["#fde68a", "#f97316", "#7c2d12"]),
            )
            .flow(spread(by="k", dir="x", spacing=6))
            .mark(rect(h="v", fill="v", stroke="black", stroke_width=1, effect=effect)),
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
                        _panel(Effect.shadow(), "Effect.shadow()"),
                        _panel(Effect.blur(2), "Effect.blur(2)"),
                        _panel(Effect.roughen(), "Effect.roughen()"),
                    ],
                    dir="x",
                    spacing=30,
                ),
                spread(
                    [
                        _panel(Effect.grain(), "Effect.grain()"),
                        _panel(Effect.grayscale(), "Effect.grayscale()"),
                        _panel(Effect.threshold(), "Effect.threshold()"),
                        _panel(
                            [Effect.roughen(), Effect.threshold()],
                            "[Effect.roughen(), Effect.threshold()]",
                        ),
                    ],
                    dir="x",
                    spacing=30,
                ),
            ],
            dir="y",
            spacing=30,
        ),
        {"w": 820, "h": 340, "legend": False},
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


def story_vintage_rose():
    return (
        chart(
            NIGHTINGALE,
            coord=Coord.clock(),
            axes=False,
            w=400,
            h=400,
            padding=20,
            color=Color.palette(
                {"Disease": "#8fa9b8", "Wounds": "#d9908a", "Other": "#4a4a48"}
            ),
        )
        .flow(
            spread(by="Month", dir="x", spacing=0),
            stack(by="Type", dir="y"),
            derive(lambda d: [{**row, "Death": math.sqrt(row["Death"])} for row in d]),
        )
        .mark(
            rect(
                h="Death",
                fill="Type",
                stroke="#3b3026",
                stroke_width=0.8,
                effect=[Effect.roughen(), Effect.grain(amount=0.4)],
            )
        ),
        {},
    )


def story_hand_drawn_lines():
    return (
        chart(
            DRIVING_SHIFTS,
            w=480,
            h=280,
            axes={"x": {"title": False}, "y": {"title": "dollars per gallon"}},
        ).mark(
            line(
                x="year",
                y="gas",
                stroke="#222",
                stroke_width=3,
                effect=Effect.roughen(amount=5, scale=60),
            )
        ),
        {},
    )


LARGEST = [
    "Wholesale and Retail Trade",
    "Manufacturing",
    "Leisure and hospitality",
    "Business services",
    "Construction",
    "Education and Health",
]


def story_paper_cutout():
    return (
        chart(
            [d for d in UNEMPLOYMENT if d["series"] in LARGEST],
            w=560,
            h=360,
            schema={"date": Unit.time()},
            axes={"x": {"title": False}},
            legend={"y": {"title": "unemployed (thousands)"}},
            color=Color.palette(
                ["#264653", "#2a9d8f", "#8ab17d", "#e9c46a", "#f4a261", "#e76f51"]
            ),
        )
        .flow(stack(by="series", dir="y", baseline=Baseline.wiggle()))
        .mark(
            ribbon(
                x="date",
                h="count",
                fill="series",
                effect=Effect.shadow(y=3, blur=3, color="rgba(0, 0, 0, 0.45)"),
            )
        ),
        {},
    )
