"""Hand-made SVG sketches for the scale scopes proposal, written to img/ as
SVG and converted to PNG with rsvg-convert. These are sketches, not GoFish
renders: GoFish cannot draw an independent y per panel today without a
library change.

Run: python3 proposals/scale-scopes/sketches.py
"""

import pathlib
import subprocess

here = pathlib.Path(__file__).parent
img = here / "img"
img.mkdir(exist_ok=True)

FONT = "font-family='Helvetica, Arial, sans-serif'"
INK = "#444"
BAR = "#4e79a7"
TAG = "#b45309"

# Rainfall in mm by quarter at three stations. Station C is a desert station,
# about ten times drier than the others.
STATIONS = {
    "Station A": [82, 64, 40, 71],
    "Station B": [95, 88, 52, 60],
    "Station C": [9, 5, 2, 7],
}


def nice_ticks(hi):
    for step in (1, 2, 5, 10, 20, 25, 50, 100):
        if hi / step <= 5:
            n = int(-(-hi // step))
            return [i * step for i in range(n + 1)]
    return [0, hi]


def svg(w, h, body):
    return (
        f"<svg xmlns='http://www.w3.org/2000/svg' width='{w}' height='{h}' "
        f"viewBox='0 0 {w} {h}' {FONT}>"
        f"<rect width='{w}' height='{h}' fill='white'/>{body}</svg>"
    )


def sketch_tag(w):
    return (
        f"<text x='{w - 8}' y='14' text-anchor='end' font-size='11' "
        f"fill='{TAG}' font-style='italic'>sketch</text>"
    )


def panel(x0, y0, pw, ph, name, values, top, axis):
    """One bar chart panel. `top` is the top of its y domain. `axis` draws a
    y axis on its left."""
    out = []
    bw = pw / len(values) * 0.7
    gap = pw / len(values) * 0.3
    for i, v in enumerate(values):
        bh = ph * v / top
        bx = x0 + i * (bw + gap) + gap / 2
        out.append(
            f"<rect x='{bx:.1f}' y='{y0 + ph - bh:.1f}' width='{bw:.1f}' "
            f"height='{bh:.1f}' fill='{BAR}'/>"
        )
        out.append(
            f"<text x='{bx + bw / 2:.1f}' y='{y0 + ph + 13}' font-size='10' "
            f"text-anchor='middle' fill='{INK}'>Q{i + 1}</text>"
        )
    out.append(
        f"<line x1='{x0}' x2='{x0 + pw}' y1='{y0 + ph}' y2='{y0 + ph}' "
        f"stroke='{INK}'/>"
    )
    out.append(
        f"<text x='{x0 + pw / 2}' y='{y0 - 8}' font-size='12' "
        f"text-anchor='middle' fill='{INK}'>{name}</text>"
    )
    if axis:
        out.append(
            f"<line x1='{x0 - 4}' x2='{x0 - 4}' y1='{y0}' y2='{y0 + ph}' "
            f"stroke='{INK}'/>"
        )
        for t in nice_ticks(top):
            if t > top:
                continue
            ty = y0 + ph - ph * t / top
            out.append(
                f"<line x1='{x0 - 8}' x2='{x0 - 4}' y1='{ty:.1f}' "
                f"y2='{ty:.1f}' stroke='{INK}'/>"
            )
            out.append(
                f"<text x='{x0 - 10}' y='{ty + 3.5:.1f}' font-size='10' "
                f"text-anchor='end' fill='{INK}'>{t}</text>"
            )
    return "".join(out)


def bars(independent):
    w, h = 560, 200
    pw, ph = 130, 120
    body = [sketch_tag(w)]
    shared_top = 100
    for k, (name, values) in enumerate(STATIONS.items()):
        x0 = 50 + k * (pw + 48)
        top = nice_ticks(max(values))[-1] if independent else shared_top
        body.append(panel(x0, 44, pw, ph, name, values, top, independent or k == 0))
    body.append(
        f"<text x='14' y='{44 + ph / 2}' font-size='11' fill='{INK}' "
        f"transform='rotate(-90 14 {44 + ph / 2})' text-anchor='middle'>"
        f"rain (mm)</text>"
    )
    return svg(w, h, "".join(body))


# Two panels of a heat strip: a color per cell from a value. Shared: one
# gradient over both panels' values, one legend. Per panel: each panel's own
# gradient over its own values, a legend for each.
LEFT = [3, 8, 14, 20, 26, 30]
RIGHT = [41, 47, 52, 58, 63, 70]


def lerp(c0, c1, t):
    return "#" + "".join(
        f"{round(a + (b - a) * t):02x}" for a, b in zip(c0, c1)
    )


LO = (239, 243, 255)
HI = (8, 48, 107)


def strip(x0, y0, values, lo, hi, name):
    out = [
        f"<text x='{x0}' y='{y0 - 8}' font-size='12' fill='{INK}'>{name}</text>"
    ]
    for i, v in enumerate(values):
        t = (v - lo) / (hi - lo)
        out.append(
            f"<rect x='{x0 + i * 34}' y='{y0}' width='32' height='32' "
            f"fill='{lerp(LO, HI, t)}'/>"
        )
        out.append(
            f"<text x='{x0 + i * 34 + 16}' y='{y0 + 46}' font-size='10' "
            f"text-anchor='middle' fill='{INK}'>{v}</text>"
        )
    return "".join(out)


def legend(x0, y0, lo, hi):
    stops = "".join(
        f"<stop offset='{t}' stop-color='{lerp(LO, HI, t)}'/>" for t in (0, 1)
    )
    gid = f"g{x0}{y0}"
    return (
        f"<defs><linearGradient id='{gid}'>{stops}</linearGradient></defs>"
        f"<rect x='{x0}' y='{y0}' width='120' height='10' fill='url(#{gid})'/>"
        f"<text x='{x0}' y='{y0 + 22}' font-size='10' fill='{INK}'>{lo}</text>"
        f"<text x='{x0 + 120}' y='{y0 + 22}' font-size='10' fill='{INK}' "
        f"text-anchor='end'>{hi}</text>"
    )


def colors():
    w, h = 560, 250
    body = [sketch_tag(w)]
    body.append(
        f"<text x='14' y='26' font-size='12' font-weight='bold' fill='{INK}'>"
        f"One color scale</text>"
    )
    body.append(strip(14, 52, LEFT, 0, 70, "Panel 1"))
    body.append(strip(300, 52, RIGHT, 0, 70, "Panel 2"))
    body.append(legend(14, 112, 0, 70))
    body.append(
        f"<text x='14' y='160' font-size='12' font-weight='bold' fill='{INK}'>"
        f"A color scale for each panel</text>"
    )
    body.append(strip(14, 186, LEFT, 3, 30, "Panel 1"))
    body.append(strip(300, 186, RIGHT, 41, 70, "Panel 2"))
    return svg(w, h + 40, "".join(body) + legend(14, 246, 3, 30) + legend(300, 246, 41, 70))


# The hard case: the layout groups by year (a row per year), but the scale an
# author wants groups by city. Population in thousands.
CITIES = {"Lagos": (1300, 15300), "Reykjavik": (82, 140)}


def hard():
    w, h = 560, 300
    body = [sketch_tag(w)]
    pw, ph = 160, 70
    years = ["1970", "2020"]
    cols = {"Lagos": 120, "Reykjavik": 360}
    for r, year in enumerate(years):
        y0 = 50 + r * (ph + 60)
        body.append(
            f"<text x='14' y='{y0 + ph / 2 + 4}' font-size='12' "
            f"fill='{INK}'>{year}</text>"
        )
        for city, x0 in cols.items():
            v = CITIES[city][r]
            top = 16000 if city == "Lagos" else 150
            bw = pw * v / top
            color = "#e15759" if city == "Lagos" else "#59a14f"
            body.append(
                f"<rect x='{x0}' y='{y0 + 20}' width='{bw:.1f}' height='30' "
                f"fill='{color}'/>"
            )
            body.append(
                f"<line x1='{x0}' x2='{x0 + pw}' y1='{y0 + 58}' "
                f"y2='{y0 + 58}' stroke='{INK}'/>"
            )
            body.append(
                f"<text x='{x0 + pw}' y='{y0 + 70}' font-size='10' "
                f"text-anchor='end' fill='{INK}'>{top:,}</text>"
            )
            body.append(
                f"<text x='{x0}' y='{y0 + 70}' font-size='10' fill='{INK}'>0</text>"
            )
            body.append(
                f"<text x='{x0}' y='{y0 + 12}' font-size='11' fill='{INK}'>"
                f"{city}</text>"
            )
    body.append(
        f"<rect x='112' y='40' width='176' height='238' fill='none' "
        f"stroke='#e15759' stroke-dasharray='4 3'/>"
        f"<rect x='352' y='40' width='176' height='238' fill='none' "
        f"stroke='#59a14f' stroke-dasharray='4 3'/>"
        f"<text x='200' y='294' font-size='10' text-anchor='middle' "
        f"fill='#e15759'>Lagos scale</text>"
        f"<text x='440' y='294' font-size='10' text-anchor='middle' "
        f"fill='#59a14f'>Reykjavik scale</text>"
    )
    body.append(
        f"<text x='14' y='26' font-size='11' fill='{INK}'>Rows group by year. "
        f"Each scale groups by city, across the rows.</text>"
    )
    return svg(w, h + 10, "".join(body))


# The two directions: a domain is the union of what the leaves need, so it
# flows up to the node that owns the scale. The solved scale flows down.
def flow():
    w, h = 560, 230
    body = [sketch_tag(w)]

    def box(x, y, label, sub=""):
        return (
            f"<rect x='{x - 62}' y='{y - 18}' width='124' height='36' rx='6' "
            f"fill='#f1f3f7' stroke='{INK}'/>"
            f"<text x='{x}' y='{y - 2 if sub else y + 4}' font-size='11' "
            f"text-anchor='middle' fill='{INK}'>{label}</text>"
            + (
                f"<text x='{x}' y='{y + 11}' font-size='9.5' "
                f"text-anchor='middle' fill='#666'>{sub}</text>"
                if sub
                else ""
            )
        )

    body.append(box(280, 40, "chart", "owns y: domain 0 to 95"))
    for x, lab, vals in (
        (110, "panel A", "40 to 82"),
        (280, "panel B", "52 to 95"),
        (450, "panel C", "2 to 9"),
    ):
        body.append(box(x, 120, lab))
        body.append(
            f"<line x1='{x}' y1='102' x2='{280 + (x - 280) * 0.3}' y2='58' "
            f"stroke='{INK}'/>"
        )
        body.append(box(x, 196, "bars", f"values {vals}"))
        body.append(f"<line x1='{x}' y1='178' x2='{x}' y2='138' stroke='{INK}'/>")
    body.append(
        "<defs><marker id='a' viewBox='0 0 10 10' refX='9' refY='5' "
        "markerWidth='7' markerHeight='7' orient='auto'>"
        "<path d='M0,0 L10,5 L0,10 z' fill='#b45309'/></marker>"
        "<marker id='b' viewBox='0 0 10 10' refX='9' refY='5' "
        "markerWidth='7' markerHeight='7' orient='auto'>"
        "<path d='M0,0 L10,5 L0,10 z' fill='#4e79a7'/></marker></defs>"
    )
    body.append(
        "<path d='M 20 190 L 20 50 L 210 40' fill='none' stroke='#b45309' "
        "stroke-width='2' marker-end='url(#a)'/>"
        "<text x='26' y='150' font-size='10.5' fill='#b45309'>domain up</text>"
        "<text x='26' y='163' font-size='10.5' fill='#b45309'>(a union)</text>"
        "<path d='M 350 40 L 540 50 L 540 190' fill='none' stroke='#4e79a7' "
        "stroke-width='2' marker-end='url(#b)'/>"
        "<text x='534' y='150' font-size='10.5' text-anchor='end' "
        "fill='#4e79a7'>scale down</text>"
    )
    return svg(w, h, "".join(body))


# ------------------------------------------------- Does a range own a scale?
# Rain by quarter at three stations. Station C has no Q1 reading.
T10 = ["#4e79a7", "#f28e2b", "#e15759", "#76b7b2"]
GREYS = ["#222", "#555", "#888", "#bbb"]
QUARTERS = ["Q1", "Q2", "Q3", "Q4"]
RAIN = {
    "A": {"Q1": 82, "Q2": 64, "Q3": 40, "Q4": 71},
    "B": {"Q1": 95, "Q2": 88, "Q3": 52, "Q4": 60},
    "C": {"Q2": 5, "Q3": 2, "Q4": 7},
}


def cpanel(x0, y0, pw, ph, name, values, colors, top):
    """A bar panel with a color per bar and a y axis from 0 to `top`.
    `values` and `colors` are lists of (label, value) and colors."""
    out = []
    n = len(values)
    step = pw / n
    for i, ((label, v), c) in enumerate(zip(values, colors)):
        bh = ph * v / top
        bx = x0 + i * step + 1
        out.append(
            f"<rect x='{bx:.1f}' y='{y0 + ph - bh:.1f}' width='{step - 2:.1f}' "
            f"height='{bh:.1f}' fill='{c}'/>"
        )
        out.append(
            f"<text x='{bx + step / 2 - 1:.1f}' y='{y0 + ph + 13}' "
            f"font-size='10' text-anchor='middle' fill='{INK}'>{label}</text>"
        )
    out.append(
        f"<line x1='{x0}' x2='{x0 + pw}' y1='{y0 + ph}' y2='{y0 + ph}' stroke='{INK}'/>"
        f"<line x1='{x0 - 4}' x2='{x0 - 4}' y1='{y0}' y2='{y0 + ph}' stroke='{INK}'/>"
        f"<text x='{x0 + pw / 2}' y='{y0 - 8}' font-size='12' "
        f"text-anchor='middle' fill='{INK}'>Station {name}</text>"
    )
    for t in nice_ticks(top):
        if t > top:
            continue
        ty = y0 + ph - ph * t / top
        out.append(
            f"<text x='{x0 - 8}' y='{ty + 3.5:.1f}' font-size='9' "
            f"text-anchor='end' fill='{INK}'>{t}</text>"
        )
    return "".join(out)


def clegend(x0, y0, pairs, title=""):
    out = []
    if title:
        out.append(
            f"<text x='{x0}' y='{y0 - 6}' font-size='10' fill='#666'>{title}</text>"
        )
    for i, (label, c) in enumerate(pairs):
        y = y0 + i * 15
        out.append(
            f"<rect x='{x0}' y='{y}' width='10' height='10' fill='{c}'/>"
            f"<text x='{x0 + 15}' y='{y + 9}' font-size='10' fill='{INK}'>{label}</text>"
        )
    return "".join(out)


def rows(s):
    return [(q, RAIN[s][q]) for q in QUARTERS if q in RAIN[s]]


def range_panels(title, specs, legends, tops=None, heights=None):
    """Three panels in a row. `specs` maps a station to its colors; `legends`
    is a list of (x, title, pairs)."""
    w, h = 640, 240
    body = [sketch_tag(w)]
    body.append(
        f"<text x='14' y='20' font-size='12' font-weight='bold' fill='{INK}'>{title}</text>"
    )
    for k, (s, colors) in enumerate(specs):
        x0 = 40 + k * 150
        top = (tops or {}).get(s, 100)
        ph = (heights or {}).get(s, 140)
        body.append(cpanel(x0, 50 + 140 - ph, 110, ph, s, rows(s), colors, top))
    for x, t, pairs in legends:
        body.append(clegend(x, 60, pairs, t))
    return svg(w, h, "".join(body))


def by_order(keys, palette):
    return {k: palette[i] for i, k in enumerate(keys)}


SHARED = by_order(QUARTERS, T10)


def colors_for(s, m):
    return [m[q] for q, _ in rows(s)]


def range_a_own():
    own = by_order(["Q2", "Q3", "Q4"], GREYS)
    return range_panels(
        "Rule (i): C owns its color scale, domain and palette",
        [("A", colors_for("A", SHARED)), ("B", colors_for("B", SHARED)),
         ("C", colors_for("C", own))],
        [(490, "A and B", list(SHARED.items())), (566, "C", list(own.items()))],
    )


def range_a_half():
    greys = by_order(QUARTERS, GREYS)
    return range_panels(
        "C restates the fit only: its palette over the shared quarters",
        [("A", colors_for("A", SHARED)), ("B", colors_for("B", SHARED)),
         ("C", colors_for("C", greys))],
        [(490, "A and B", list(SHARED.items())), (566, "C", list(greys.items()))],
    )


def range_b_own():
    c = by_order(["Q2", "Q3", "Q4"], T10)
    return range_panels(
        "Rule (i): each panel owns its domain, so C's Q2 is A's Q1 color",
        [("C", colors_for("C", c)), ("A", colors_for("A", SHARED)),
         ("B", colors_for("B", SHARED))],
        [(490, "C", list(c.items())), (566, "A and B", list(SHARED.items()))],
    )


def range_d_own():
    return range_panels(
        "Rule (i) for position: C owns its y domain, 0 to 8",
        [(s, colors_for(s, SHARED)) for s in "ABC"],
        [(510, "", list(SHARED.items()))],
        tops={"C": 8},
        heights={"C": 60},
    )


def rows_gaps(s):
    """Every declared quarter, with 0 for one the station lacks."""
    return [(q, RAIN[s].get(q, 0)) for q in QUARTERS]


def gap_panels(title, specs, legends):
    """Like range_panels, but every panel has a slot for every quarter."""
    w, h = 640, 240
    body = [sketch_tag(w)]
    body.append(
        f"<text x='14' y='20' font-size='12' font-weight='bold' fill='{INK}'>{title}</text>"
    )
    for k, (s, m) in enumerate(specs):
        body.append(
            cpanel(40 + k * 150, 50, 110, 140, s, rows_gaps(s),
                   [m[q] for q in QUARTERS], 100)
        )
    for x, t, pairs in legends:
        body.append(clegend(x, 60, pairs, t))
    return svg(w, h, "".join(body))


def range2_a_fit():
    greys = by_order(QUARTERS, GREYS)
    return gap_panels(
        "Fit only: C's greys follow the declared quarters, and Q1 is empty",
        [("A", SHARED), ("B", SHARED), ("C", greys)],
        [(490, "A and B", list(SHARED.items())), (566, "C", list(greys.items()))],
    )


# A size range on one panel. Dots sized by a count; panel 3 is a small inset
# that states radii of 2 to 10 px.
DOTS = {"Lake A": [10, 40, 80], "Lake B": [20, 50, 100], "Inset": [2, 4, 8]}


def dot_row(y0, label, r_of):
    out = [f"<text x='14' y='{y0 - 26}' font-size='12' font-weight='bold' fill='{INK}'>{label}</text>"]
    for k, (name, vals) in enumerate(DOTS.items()):
        x0 = 30 + k * 200
        out.append(
            f"<text x='{x0}' y='{y0 - 8}' font-size='11' fill='{INK}'>{name}</text>"
        )
        for i, v in enumerate(vals):
            r = r_of(name, v)
            cx = x0 + 22 + i * 56
            out.append(
                f"<circle cx='{cx}' cy='{y0 + 26}' r='{r:.1f}' fill='#4e79a7' fill-opacity='0.8'/>"
                f"<text x='{cx}' y='{y0 + 66}' font-size='9' text-anchor='middle' fill='{INK}'>{v}</text>"
            )
    return "".join(out)


def sqrt_r(v, lo, hi, r0, r1):
    t = ((v - lo) / (hi - lo)) ** 0.5 if hi > lo else 0
    return r0 + (r1 - r0) * t


def range_c():
    w, h = 640, 250
    body = [sketch_tag(w)]
    shared = lambda name, v: sqrt_r(v, 0, 100, 2, 10 if name == "Inset" else 20)
    own = lambda name, v: (
        sqrt_r(v, 0, 8, 2, 10) if name == "Inset" else sqrt_r(v, 0, 100, 2, 20)
    )
    body.append(dot_row(50, "The inset restates the fit: 2 to 10 px over the shared counts 0 to 100", shared))
    body.append(dot_row(170, "Rule (i): the inset owns its counts too, 0 to 8 maps to 2 to 10 px", own))
    return svg(w, h, "".join(body))


# Approval in percent by month, the data of the PercentBars story.
APPROVAL = [52, 48, 44, 41, 46, 55]


def percent_declared():
    """The approval bars on a declared domain of 0 to 100."""
    w, h = 300, 200
    x0, y0, pw, ph = 52, 24, 230, 140
    top = 100
    body = [sketch_tag(w)]
    step = pw / len(APPROVAL)
    for i, v in enumerate(APPROVAL):
        bh = ph * v / top
        bx = x0 + i * step + 3
        body.append(
            f"<rect x='{bx:.1f}' y='{y0 + ph - bh:.1f}' width='{step - 6:.1f}' "
            f"height='{bh:.1f}' fill='#4e93c9'/>"
        )
        body.append(
            f"<text x='{bx + (step - 6) / 2:.1f}' y='{y0 + ph + 14}' "
            f"font-size='10' text-anchor='middle' fill='{INK}'>{i + 1}</text>"
        )
    body.append(
        f"<line x1='{x0 - 4}' x2='{x0 - 4}' y1='{y0}' y2='{y0 + ph}' stroke='{INK}'/>"
    )
    for t in range(0, 101, 20):
        ty = y0 + ph - ph * t / top
        body.append(
            f"<line x1='{x0 - 8}' x2='{x0 - 4}' y1='{ty:.1f}' y2='{ty:.1f}' stroke='{INK}'/>"
            f"<text x='{x0 - 10}' y='{ty + 3.5:.1f}' font-size='10' "
            f"text-anchor='end' fill='{INK}'>{t}</text>"
        )
    body.append(
        f"<text x='14' y='{y0 + ph / 2}' font-size='11' fill='{INK}' "
        f"transform='rotate(-90 14 {y0 + ph / 2})' text-anchor='middle'>pct</text>"
        f"<text x='{x0 + pw / 2}' y='{y0 + ph + 32}' font-size='11' "
        f"text-anchor='middle' fill='{INK}'>month</text>"
    )
    return svg(w, h, "".join(body))


for name, content in {
    "sketch-percent-declared": percent_declared(),
    "sketch-range-a-own": range_a_own(),
    "sketch-range-a-half": range_a_half(),
    "sketch-range-b-own": range_b_own(),
    "sketch-range-c": range_c(),
    "sketch-range-d-own": range_d_own(),
    "sketch-range2-a-fit": range2_a_fit(),
}.items():
    path = img / f"{name}.svg"
    path.write_text(content)
    subprocess.run(
        ["rsvg-convert", "-z", "2", str(path), "-o", str(img / f"{name}.png")],
        check=True,
    )
    print("wrote", name)

for name, content in {
    "sketch-bars-shared": bars(False),
    "sketch-bars-independent": bars(True),
    "sketch-colors": colors(),
    "sketch-hard-by-city": hard(),
    "sketch-up-down": flow(),
}.items():
    path = img / f"{name}.svg"
    path.write_text(content)
    subprocess.run(
        ["rsvg-convert", "-z", "2", str(path), "-o", str(img / f"{name}.png")],
        check=True,
    )
    print("wrote", name)
