"""Equivalent of LabelPlacement.stories.tsx — Forward Syntax/Label Placement.

ArrowLabelsLeft, ArrowLabelsOnBackground and ArrowLabelsAbove are exempt:
each edge label is a JS function accessor, and each node's box and name are
aligned in a JS `.relate()` callback.
"""

import math
from datetime import datetime

from gofish import (
    chart,
    circle,
    group,
    line,
    polygon,
    rect,
    ribbon,
    scatter,
    select_all,
    spread,
    stack,
    Baseline,
    Placement,
    Unit,
    typed,
)
from python_stories.data import UNEMPLOYMENT
from python_stories.vega_data_urls import read_csv, read_json


def _js_round(x):
    """JS `Math.round`: halves round up."""
    return math.floor(x + 0.5)


def _countries():
    """The 36 most populous countries in 2005, largest first."""
    rows = [r for r in read_json("gapminder.json").to_dict("records") if r["year"] == 2005]
    return sorted(rows, key=lambda r: -r["pop"])[:36]


def _yearly_stocks():
    """Yearly averages of vega-datasets' monthly stock prices."""
    acc = {}
    for d in read_csv("stocks.csv").to_dict("records"):
        year = datetime.strptime(d["date"], "%b %d %Y").year
        key = f"{d['symbol']}{year}"
        e = acc.setdefault(
            key, {"symbol": d["symbol"], "date": f"{year}-07-01", "sum": 0, "n": 0}
        )
        e["sum"] += float(d["price"])
        e["n"] += 1
    return [
        {
            "symbol": e["symbol"],
            "date": e["date"],
            "price": _js_round(e["sum"] / e["n"] * 100) / 100,
        }
        for e in acc.values()
    ]


# ─── points: Placement.around() ──────────────────────────────────────────────────

def story_scatter_point_labels():
    return (
        chart(_countries(), w=640, h=440)
        .flow(scatter(by="country", x="fertility", y="life_expect"))
        .mark(circle(r=4).label("country")),
        {"axes": True},
    )


# ─── lines: Placement.end() ──────────────────────────────────────────────────────

def story_line_end_labels():
    return (
        chart(typed(_yearly_stocks(), values={"date": Unit.time()}), w=560, h=320)
        .flow(group(by="symbol"))
        .mark(
            line(x="date", y="price", stroke="symbol", stroke_width=2).label(
                "symbol", placement=Placement.end()
            )
        ),
        {"axes": True, "legend": False},
    )


# ─── lines: Placement.along(orient="sloped") ─────────────────────────────────────

def story_inline_sloped_labels():
    return (
        chart(typed(_yearly_stocks(), values={"date": Unit.time()}), w=560, h=320)
        .flow(group(by="symbol"))
        .mark(
            line(x="date", y="price", stroke="symbol", stroke_width=2).label(
                "symbol",
                placement=Placement.along(at=0.6, orient="sloped"),
                halo={},
                font={"weight": 600},
            )
        ),
        {"axes": True, "legend": False},
    )


# ─── areas: Placement.interior() ─────────────────────────────────────────────────

# The four industries with the most unemployment, so every band is thick
# enough somewhere to hold its name.
LARGEST_INDUSTRIES = [
    "Wholesale and Retail Trade",
    "Manufacturing",
    "Leisure and hospitality",
    "Business services",
]


def story_streamgraph_interior_labels():
    rows = [d for d in UNEMPLOYMENT if d["series"] in LARGEST_INDUSTRIES]
    return (
        chart(
            typed(rows, values={"date": Unit.time()}),
            w=560,
            h=360,
            # TODO(#1322): `Legend.bracket(title=...)` once the Legend
            # family is in Python.
            scales={
                "series": {"legend": False},
                "count": {
                    "legend": {"kind": "bracket", "title": "unemployed (thousands)"}
                },
            },
        )
        .flow(stack(by="series", dir="y", baseline=Baseline.wiggle()))
        .mark(ribbon(x="date", h="count", fill="series").label("series")),
        {},
    )


# ─── regions: Placement.interior() on non-convex polygons ────────────────────────

T = 1.4
WINGS = [
    {
        "name": "West Wing",
        "ring": [[0, 0], [4, 0], [4, T], [T, T], [T, 4 - T], [4, 4 - T], [4, 4], [0, 4]],
    },
    {
        "name": "Cloister",
        "ring": [[5, 0], [9, 0], [9, 4], [9 - T, 4], [9 - T, T], [5 + T, T], [5 + T, 4], [5, 4]],
    },
    {
        "name": "Annex",
        "ring": [[10, 0], [14, 0], [14, T], [10 + T, T], [10 + T, 4], [10, 4]],
    },
    {
        "name": "Gallery",
        "ring": [[15, 4], [17, 0], [19, 4], [19 - T * 0.9, 4], [17, 1.7], [15 + T * 0.9, 4]],
    },
]


def story_polygon_interior_labels():
    return (
        chart(WINGS, axes=False, w=640, h=150)
        .flow(group(by="name"))
        .mark(polygon(points="ring", fill="name", opacity=0.85).label("name")),
        {"legend": False},
    )


def story_polygon_center_labels():
    return (
        chart(WINGS, axes=False, w=640, h=150)
        .flow(group(by="name"))
        .mark(
            polygon(points="ring", fill="name", opacity=0.85).label(
                "name", placement="center"
            )
        ),
        {"legend": False},
    )


# ─── paths: a list of sides ──────────────────────────────────────────────────

PLAN = [3.0, 3.6, 4.1, 4.5, 5.0, 5.6, 6.0, 6.3, 6.6]
BUDGET = [
    *({"series": "Plan", "x": x, "y": y} for x, y in enumerate(PLAN)),
    *(
        {"series": "Actual", "x": x, "y": y - 0.55 - 0.05 * math.sin(x)}
        for x, y in enumerate(PLAN)
    ),
    *(
        {"series": "Cost", "x": x, "y": y}
        for x, y in enumerate([1.2, 1.3, 1.25, 1.5, 1.7, 1.6, 1.9, 2.1, 2.0])
    ),
]


def _budget_chart(side):
    return (
        chart(BUDGET, w=360, h=220)
        .flow(group(by="series"))
        .mark(
            line(x="x", y="y", stroke="series", stroke_width=2).label(
                "series",
                placement=Placement.along(at=0.5, side=side, orient="sloped"),
                font={"weight": 600},
            )
        )
    )


def story_side_above():
    return (
        _budget_chart("above"),
        {"axes": True, "legend": False},
    )


def story_side_above_or_below():
    return (
        _budget_chart(["above", "below"]),
        {"axes": True, "legend": False},
    )


# ─── avoiding ────────────────────────────────────────────────────────────────

def _trend_scatter(countries):
    # Plain loops, not sum(): Python's float sum is compensated, JS's reduce
    # is not, and the line's ends must match to the last bit.
    n = len(countries)
    sx = sy = 0
    for r in countries:
        sx += r["fertility"]
        sy += r["life_expect"]
    mx, my = sx / n, sy / n
    sxy = sxx = 0
    for r in countries:
        sxy += (r["fertility"] - mx) * (r["life_expect"] - my)
    for r in countries:
        sxx += (r["fertility"] - mx) ** 2
    slope = sxy / sxx
    xs = [r["fertility"] for r in countries]
    ends = [
        {"fertility": f, "life_expect": my + slope * (f - mx)}
        for f in (min(xs), max(xs))
    ]
    return (
        chart(ends, w=640, h=440)
        .mark(
            line(
                x="fertility", y="life_expect", stroke="#9e9e9e", stroke_width=2
            ).name("trend")
        )
        .layer(
            chart(countries)
            .flow(scatter(by="country", x="fertility", y="life_expect"))
            .mark(circle(r=4).label("country", avoiding=select_all("trend")))
        )
    )


def story_avoiding_trend_line():
    return (
        _trend_scatter(_countries()),
        {"axes": True},
    )


# ─── boxes: Placement.around on bars ─────────────────────────────────────────────

SALES = [
    {"month": "Jan", "units": 42},
    {"month": "Feb", "units": 58},
    {"month": "Mar", "units": 100},
    {"month": "Apr", "units": 77},
    {"month": "May", "units": 64},
    {"month": "Jun", "units": 91},
]


def story_bar_values_above_or_inside():
    return (
        chart(SALES, w=320, h=200)
        .flow(spread(by="month", dir="x"))
        .mark(
            rect(h="units", fill="#4e79a7").label(
                "units",
                placement=Placement.around(directions=["top"], side=["outset", "inset"]),
            )
        ),
        {"axes": True},
    )


# ─── boxes: a part of the outline ────────────────────────────────────────────

def story_bar_end_part():
    return (
        chart(SALES, w=320, h=200)
        .flow(spread(by="month", dir="y"))
        .mark(
            rect(w="units", fill="#59a14f").label(
                "units",
                placement=Placement.along(at="x-max", side=["outset", "inset"]),
            )
        ),
        {"axes": True},
    )


# ─── boxes: inside first ─────────────────────────────────────────────────────

COUNTS = [
    {"k": "A", "v": 2},
    {"k": "B", "v": 6},
    {"k": "C", "v": 14},
    {"k": "D", "v": 35},
    {"k": "E", "v": 120},
    {"k": "F", "v": 1450},
]


def story_bar_values_inside_or_above():
    return (
        chart(COUNTS, w=320, h=200)
        .flow(spread(by="k", dir="x"))
        .mark(
            rect(h="v", fill="#4e79a7").label(
                "v",
                placement=Placement.around(directions=["top"], side=["inset", "outset"]),
            )
        ),
        {"axes": True},
    )


def story_bar_values_inside_or_past_end():
    return (
        chart(COUNTS, w=320, h=200)
        .flow(spread(by="k", dir="y"))
        .mark(
            rect(w="v", fill="#59a14f").label(
                "v",
                placement=Placement.along(at="x-max", side=["inset", "outset"]),
            )
        ),
        {"axes": True},
    )
