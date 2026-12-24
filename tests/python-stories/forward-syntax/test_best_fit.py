"""Equivalent of forwardsyntax/BestFit.stories.tsx — Forward Syntax/Best Fit.

`best_fit([a, b, c])` is a choice whose alternatives are compared by the
`minimize` of the chart around it, and `wrap` is a `best_fit` over every way to
break a row. Each group of stories renders one spec at a few sizes, so the
switch shows.

The panels are not ported: they minimize a term with a function of its own,
which is JS only.
"""

import math

from gofish import (
    Cost,
    Slack,
    at_least,
    best_fit,
    blank,
    chart,
    chunk,
    circle,
    datum,
    derive,
    first_fit,
    fr,
    layer,
    rect,
    repeat,
    scatter,
    spread,
    stack,
    text,
)
from python_stories.data import SEAFOOD

# Fish caught, by species.
FISH = [
    {"species": "Bluegill", "count": 46},
    {"species": "Largemouth bass", "count": 31},
    {"species": "Channel catfish", "count": 24},
    {"species": "Yellow perch", "count": 38},
    {"species": "Rainbow trout", "count": 17},
    {"species": "Northern pike", "count": 9},
]


# ─── Circles in a row or a column ────────────────────────────────────────

CIRCLES = [circle(r=datum(n), fill="steelblue") for n in [46, 31, 24]]
ROW_OR_COLUMN = [
    spread(CIRCLES, dir="x", spacing=8),
    spread(CIRCLES, dir="y", spacing=8),
]


def story_circles_wide():
    return (layer([best_fit(ROW_OR_COLUMN)]), {"w": 400, "h": 140})


def story_circles_tall():
    return (layer([best_fit(ROW_OR_COLUMN)]), {"w": 140, "h": 400})


def story_circles_wide_first_fit():
    return (layer([first_fit(ROW_OR_COLUMN)]), {"w": 400, "h": 140})


def story_circles_tall_first_fit():
    return (layer([first_fit(ROW_OR_COLUMN)]), {"w": 140, "h": 400})


# ─── Axis labels that wrap, slant or stand ───────────────────────────────

LABEL_ANGLES = [{"wrap": True}, {"angle": -45}, {"angle": -90}]


def _axis_labels(label=first_fit(LABEL_ANGLES), **options):
    return (
        chart(FISH, axes={"x": {"label": label}}, **options)
        .flow(spread(by="species", dir="x"))
        .mark(rect(h="count", fill="steelblue").label("count"))
    )


def story_axis_labels_wide():
    return (_axis_labels(), {"w": 690, "h": 190})


def story_axis_labels_medium():
    return (_axis_labels(), {"w": 460, "h": 190})


def story_axis_labels_narrow():
    return (_axis_labels(), {"w": 270, "h": 190})


def story_axis_labels_fewest_rows():
    minimize = [Cost.overflow(), Cost.overlap(), Cost.rows(), Cost.shrink()]
    return (
        _axis_labels(best_fit(LABEL_ANGLES), minimize=minimize),
        {"w": 460, "h": 190},
    )


# ─── Labels with space between them ──────────────────────────────────────


def _beside_labels(spacing):
    return (
        chart(
            FISH,
            axes={"y": {"label": {"wrap": True, "spacing": at_least(spacing)}}},
        )
        .flow(spread(by="species", dir="y"))
        .mark(
            rect(w="count", fill="steelblue").label("count", placement="outset-right")
        )
    )


def story_beside_labels_close():
    return (_beside_labels(2), {"w": 230, "h": 180})


def story_beside_labels_apart():
    return (_beside_labels(10), {"w": 230, "h": 180})


def story_beside_labels_tall():
    return (_beside_labels(10), {"w": 230, "h": 250})


# ─── Labels inside the bars or after them ────────────────────────────────


def _inside_labels():
    return (
        chart(FISH, axes=False)
        .flow(spread(by="species", dir="y", spacing=6))
        .mark(
            rect(w="count", fill="steelblue").label(
                "species",
                placement=best_fit(["inset-left", "outset-right"], by="species"),
            )
        )
    )


def story_inside_labels_wide():
    return (_inside_labels(), {"w": 420, "h": 156})


def story_inside_labels_medium():
    return (_inside_labels(), {"w": 260, "h": 156})


def story_inside_labels_narrow():
    return (_inside_labels(), {"w": 150, "h": 156})


# ─── A waffle with the largest cells ─────────────────────────────────────

WAFFLE_FISH = [
    {"species": "Bluegill", "count": 31},
    {"species": "Largemouth bass", "count": 24},
    {"species": "Channel catfish", "count": 18},
]


def _cells(rows):
    return [cell for d in rows for cell in repeat(d, "count")]


def _waffle():
    return (
        chart(WAFFLE_FISH, legend=False)
        .flow(derive(_cells), spread(dir="x", spacing=0, wrap=True))
        .mark(rect(w=fr(1), aspect_ratio=1, fill="species", stroke="white", stroke_width=1))
    )


def story_waffle_wide():
    return (_waffle(), {"w": 360, "h": 180})


def story_waffle_tall():
    return (_waffle(), {"w": 180, "h": 240})


def story_waffle_short():
    return (_waffle(), {"w": 420, "h": 80})


# ─── A waffle with a number axis ─────────────────────────────────────────


def _waffle_axis(cols):
    return (
        chart(SEAFOOD, axes=True)
        .flow(
            spread(by="lake", spacing=12, dir="x"),
            derive(_cells),
            stack(by=chunk(cols), dir="y", axes=False),
            stack(dir="x", axes=False),
        )
        .mark(
            rect(
                h=datum(cols),
                aspect_ratio=1,
                fill="species",
                stroke="white",
                stroke_width=1,
            )
        )
    )


def _waffle_axis_fit():
    return layer([first_fit(range(12, 0, -1), _waffle_axis)])


def story_waffle_axis_wide():
    return (_waffle_axis_fit(), {"w": 620, "h": 260})


def story_waffle_axis_medium():
    return (_waffle_axis_fit(), {"w": 420, "h": 260})


def story_waffle_axis_narrow():
    return (_waffle_axis_fit(), {"w": 340, "h": 260})


# ─── A quantile dot plot ─────────────────────────────────────────────────

# The times are the quantiles of a lognormal with median 11.
# fmt: off
BUSES = [
    {"minutes": minutes}
    for minutes in [
        4.87, 5.7, 6.19, 6.56, 6.88, 7.16, 7.42, 7.65, 7.88, 8.09,
        8.29, 8.49, 8.69, 8.88, 9.06, 9.25, 9.43, 9.61, 9.79, 9.98,
        10.16, 10.34, 10.53, 10.71, 10.9, 11.1, 11.29, 11.49, 11.7, 11.91,
        12.13, 12.35, 12.59, 12.83, 13.08, 13.35, 13.63, 13.93, 14.25, 14.59,
        14.96, 15.36, 15.81, 16.32, 16.9, 17.59, 18.44, 19.56, 21.25, 24.83,
    ]
]
# fmt: on


def _dots(width):
    def bins(rows):
        # Each time moves to the middle of its bin.
        return [
            {"minutes": (math.floor(d["minutes"] / width) + 0.5) * width} for d in rows
        ]

    return (
        chart(BUSES, axes={"x": True})
        .flow(
            derive(bins),
            scatter(by="minutes", x="minutes", alignment="end"),
            spread(dir="y", spacing=0),
        )
        .mark(circle(w=datum(width), fill="steelblue"))
    )


# 3, 2.9, ..., 0.2 minutes
BIN_WIDTHS = [(30 - i) / 10 for i in range(29)]


def _quantile_dots():
    return layer([first_fit(BIN_WIDTHS, _dots)])


def story_quantile_dots_wide():
    return (_quantile_dots(), {"w": 420, "h": 170})


def story_quantile_dots_narrow():
    return (_quantile_dots(), {"w": 240, "h": 170})


def story_quantile_dots_short():
    return (_quantile_dots(), {"w": 420, "h": 90})


# ─── The largest type that fits ──────────────────────────────────────────


def _largest_type(w, h):
    return text(
        text="Fish caught in six lakes", w=w, h=h, font={"size": fr(1)}, wrap=True
    )


def story_largest_type_wide():
    return (_largest_type(330, 110), {"w": 330, "h": 110})


def story_largest_type_square():
    return (_largest_type(150, 150), {"w": 150, "h": 150})


# ─── A flex row whose text wraps ─────────────────────────────────────────


def _flex_row(w):
    return spread(
        [
            text(text="Bluegill", w=fr(1), wrap=True),
            text(text="Largemouth bass and rainbow trout", w=fr(2), wrap=True),
            text(text="Northern pike", w=fr(1), wrap=True),
        ],
        dir="x",
        spacing=8,
        w=w,
    )


def story_flex_row_wide():
    return (_flex_row(600), {"w": 600, "h": 60})


def story_flex_row_narrow():
    return (_flex_row(320), {"w": 320, "h": 60})


# ─── A justified paragraph ───────────────────────────────────────────────

WORDS = (
    "A line of text is a row of words with a spring between each two. The row "
    "picks how far its springs move so that it fills the room it has, which is "
    "how a flex row shares what is left over, and how a chart picks the scale "
    "of its axis."
).split(" ")


def _paragraph(w):
    return layer(
        [
            spread(
                [text(text=word) for word in WORDS],
                dir="x",
                spacing=at_least(3.3),
                slack=Slack.even(),
                wrap=True,
            )
        ],
        w=w,
        minimize=[Cost.overflow(), Cost.badness(ideal=6.6)],
    )


def story_paragraph_wide():
    return (_paragraph(560), {"w": 560, "h": 70})


def story_paragraph_medium():
    return (_paragraph(330), {"w": 330, "h": 110})


def story_paragraph_narrow():
    return (_paragraph(230), {"w": 230, "h": 150})


# ─── Code that breaks where it must ──────────────────────────────────────


def _word(s):
    return text(text=s, font={"family": "monospace", "size": 11})


def _row(items):
    return spread(items, dir="x", spacing=0)


def _column(items):
    return spread(items, dir="y", spacing=0, alignment="start")


# A call is (name, arguments), and anything else a string.
def _inline(e):
    if isinstance(e, str):
        return e
    name, args = e
    return f"{name}({', '.join(_inline(a) for a in args)})"


# `after` is what has to follow on the last row, e.g., a comma.
def _code(e, after=""):
    if isinstance(e, str):
        return _word(e + after)
    name, args = e
    last = len(args) - 1
    return best_fit(
        [
            _word(_inline(e) + after),
            _column(
                [
                    _word(f"{name}("),
                    _row(
                        [
                            blank(w=13),
                            _column(
                                [
                                    _code(a, "," if i < last else "")
                                    for i, a in enumerate(args)
                                ]
                            ),
                        ]
                    ),
                    _word(f"){after}"),
                ]
            ),
        ]
    )


EXPRESSION = (
    "chart",
    [
        "fish",
        ("spread", ["species", "x"]),
        ("rect", [("height", ["count"]), ("fill", ["lake", "blues"])]),
    ],
)


def _code_at(w):
    return layer([_code(EXPRESSION)], w=w)


def story_code_wide():
    return (_code_at(490), {"w": 490, "h": 20})


def story_code_medium():
    return (_code_at(290), {"w": 290, "h": 80})


def story_code_narrow():
    return (_code_at(160), {"w": 160, "h": 130})
