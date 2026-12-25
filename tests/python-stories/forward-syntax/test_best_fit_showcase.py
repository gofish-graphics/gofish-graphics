"""Equivalent of forwardsyntax/BestFitShowcase.stories.tsx — Forward Syntax/Best
Fit Showcase.

Pictures in which text, data and layout are settled together. Each group of
stories is one spec at a few sizes, with nothing in the spec about the size.
"""

import re
from urllib.parse import quote

from gofish import (
    Color,
    Constraint,
    Cost,
    Shape,
    Slack,
    Unit,
    at_least,
    best_fit,
    blank,
    chart,
    circle,
    datum,
    enclose,
    fr,
    group,
    image,
    layer,
    rect,
    ribbon,
    spread,
    stack,
    text,
    tile,
    typed,
)
from python_stories.data import SEAFOOD, UNEMPLOYMENT

# ─── Words and charts in one paragraph ───────────────────────────────────

INK = "#2b2b2b"
COLOR_OF = {
    "Construction": "#c8553d",
    "Manufacturing": "#588157",
    "Wholesale and Retail Trade": "#3d6b99",
    "Leisure and hospitality": "#c9932b",
}
REST = "#cfcac0"

# Everyone out of work, by month.
MONTHS = list(dict.fromkeys(d["date"] for d in UNEMPLOYMENT))
TOTALS = [
    {"date": date, "count": sum(d["count"] for d in UNEMPLOYMENT if d["date"] == date)}
    for date in MONTHS
]
# The industries the paragraph names come first.
JANUARY = sorted(
    (
        {**d, "color": COLOR_OF.get(d["series"], REST)}
        for d in UNEMPLOYMENT
        if d["date"] == "2010-01-01"
    ),
    key=lambda d: d["color"] == REST,
)


def _industry(series):
    return [d for d in UNEMPLOYMENT if d["series"] == series]


def _say(s, fill=INK, weight=400):
    """The words of `s`, each a part of the row."""
    font = {"family": "Georgia, serif", "size": 20, "weight": weight}
    return [text(text=word, font=font, fill=fill) for word in s.split(" ")]


def _area(rows, fill):
    """Ten years of months, as an area as tall as the type."""
    return chart(
        typed(rows, values={"date": Unit.time()}),
        w=84,
        h=14,
        axes=False,
        scales="independent",
    ).mark(ribbon(x="date", h="count", fill=fill))


def _shares():
    """One bar, split by industry."""
    return (
        chart(JANUARY, w=110, h=14, axes=False, scales="independent")
        .flow(stack(by="color", dir="x"))
        .mark(rect(w="count", fill="color"))
    )


def _named(series):
    """An industry's name and its chart, which stay on one row."""
    return spread(
        [
            *_say(series, COLOR_OF[series], 700),
            _area(_industry(series), COLOR_OF[series]),
        ],
        dir="x",
        spacing=6,
        alignment="middle",
    )


def _recession(w):
    words = [
        *_say("In the spring of 2007, six million Americans were out of a job."),
        *_say("By January 2010 it was fifteen million,"),
        _area(TOTALS, INK),
        *_say("and no trade was spared."),
        _named("Construction"),
        *_say(
            "lets its people go every winter and hires them back by summer, until 2009."
        ),
        _named("Manufacturing"),
        *_say(
            "took five years to get over one recession, and then met a worse one. With"
        ),
        *_say("shops", COLOR_OF["Wholesale and Retail Trade"], 700),
        *_say("and"),
        *_say("hotels and restaurants,", COLOR_OF["Leisure and hospitality"], 700),
        *_say("they made up more than half"),
        _shares(),
        *_say("of everyone looking for work."),
    ]
    return layer(
        [
            spread(
                words,
                dir="x",
                spacing=at_least(4),
                slack=Slack.even(),
                wrap=True,
                alignment="middle",
            )
        ],
        w=w,
        minimize=[Cost.overflow(), Cost.badness(ideal=6.5)],
    )


def story_paragraph_narrow():
    return (_recession(420), {"w": 420, "h": 226, "legend": False})


def story_paragraph_wide():
    return (_recession(540), {"w": 540, "h": 178, "legend": False})


# ─── A treemap set in type ───────────────────────────────────────────────

# Worldwide earnings in dollars, to 2010, from vega-datasets `movies.json`
# (https://github.com/vega/vega-datasets).
FILMS = [
    {"title": "Avatar", "gross": 2767891499, "series": "none"},
    {"title": "Titanic", "gross": 1842879955, "series": "none"},
    {
        "title": "The Lord of the Rings: The Return of the King",
        "gross": 1133027325,
        "series": "rings",
    },
    {
        "title": "Pirates of the Caribbean: Dead Man's Chest",
        "gross": 1065659812,
        "series": "pirates",
    },
    {"title": "Toy Story 3", "gross": 1046340665, "series": "none"},
    {"title": "Alice in Wonderland", "gross": 1023291110, "series": "none"},
    {"title": "The Dark Knight", "gross": 1022345358, "series": "none"},
    {
        "title": "Harry Potter and the Sorcerer's Stone",
        "gross": 976457891,
        "series": "potter",
    },
    {
        "title": "Pirates of the Caribbean: At World's End",
        "gross": 960996492,
        "series": "pirates",
    },
    {
        "title": "Harry Potter and the Order of the Phoenix",
        "gross": 938468864,
        "series": "potter",
    },
    {
        "title": "Harry Potter and the Half-Blood Prince",
        "gross": 937499905,
        "series": "potter",
    },
    {
        "title": "The Lord of the Rings: The Two Towers",
        "gross": 926284377,
        "series": "rings",
    },
]
SERIES_COLOR = {
    "none": "#26323f",
    "rings": "#8c6a1f",
    "pirates": "#1f6470",
    "potter": "#7d2230",
}


def _filmmap():
    films = [{**d, "caption": f"${d['gross'] / 1e9:.2f}B"} for d in FILMS]
    title = text(
        text="title",
        w=fr(1),
        h=fr(1),
        font={"size": fr(1), "weight": 800},
        fill="white",
        wrap=True,
    )
    return (
        chart(
            films,
            axes=False,
            scales={"series": {"color": Color.palette(SERIES_COLOR)}},
        )
        .flow(
            tile(by="title", size="gross", spacing=4),
            enclose(shape=Shape.box(rx=3), padding=9, fill="series", stroke="none"),
        )
        .mark(
            spread(
                [
                    layer(
                        [title],
                        w=fr(1),
                        h=fr(1),
                        minimize=[Cost.overflow(), Cost.shrink()],
                    ),
                    text(text="caption", font={"size": 11}, fill="#ffffffb0"),
                ],
                dir="y",
                spacing=2,
                alignment="start",
            )
        )
    )


def story_films_wide():
    return (_filmmap(), {"w": 720, "h": 440, "legend": False})


def story_films_square():
    return (_filmmap(), {"w": 520, "h": 520, "legend": False})


def story_films_tall():
    return (_filmmap(), {"w": 300, "h": 640, "legend": False})


# ─── A program colored by where the time goes ────────────────────────────


# Milliseconds spent in each call itself, without the calls inside it: the
# median of 101 runs in Node 26.10 on an Apple M1 Pro, with d3 7.9.0 and the
# airports and zipcodes files of vega-datasets 2.11.0.
def _call(name, ms, *args):
    return {"name": name, "ms": ms, "args": list(args)}


PROGRAM = _call(
    "sort",
    0.1,
    _call(
        "rollups",
        30.2,
        _call(
            "csvParse",
            2.2,
            _call("readFileSync", 0.2, '"airports.csv"', '"utf8"'),
            "autoType",
        ),
        "count",
        _call(
            "nearest",
            0,
            _call(
                "Delaunay.from",
                15.5,
                _call(
                    "csvParse",
                    23.5,
                    _call("readFileSync", 0.6, '"zipcodes.csv"', '"utf8"'),
                    "autoType",
                ),
                "lng",
                "lat",
            ),
        ),
    ),
    "highest",
)


def _code(s):
    return text(text=s, font={"family": "Menlo, monospace", "size": 12})


def _row(items, spacing=0):
    return spread(items, dir="x", spacing=spacing, alignment="middle")


def _column(items):
    return spread(items, dir="y", spacing=1, alignment="start")


def _timed(ms, content):
    return enclose(
        [content], shape=Shape.box(rx=3), padding=3, fill=datum(ms), stroke="none"
    )


def _comma(args, i):
    return "," if i < len(args) - 1 else ""


def _inline(e, after=""):
    if isinstance(e, str):
        return _code(e + after)
    args = e["args"]
    return _timed(
        e["ms"],
        _row(
            [
                _code(f"{e['name']}("),
                _row([_inline(x, _comma(args, i)) for i, x in enumerate(args)], 7),
                _code(")" + after),
            ]
        ),
    )


def _print(e, after=""):
    if isinstance(e, str):
        return _code(e + after)
    args = e["args"]
    indented = spread(
        [
            blank(w=14),
            _column([_print(x, _comma(args, i)) for i, x in enumerate(args)]),
        ],
        dir="x",
        spacing=0,
        alignment="start",
    )
    return best_fit(
        [
            _inline(e, after),
            _timed(
                e["ms"],
                _column([_code(f"{e['name']}("), indented, _code(")" + after)]),
            ),
        ]
    )


def _timings():
    colors = Color.gradient(["#fff5e6", "#fdc68a", "#f0764f"])
    return layer([_print(PROGRAM)], scales={"continuous": {"color": colors}})


def story_code_wide():
    return (_timings(), {"w": 900, "h": 170, "legend": {"title": "ms"}})


def story_code_medium():
    return (_timings(), {"w": 590, "h": 258, "legend": {"title": "ms"}})


def story_code_narrow():
    return (_timings(), {"w": 330, "h": 438, "legend": {"title": "ms"}})


# ─── A song sheet ────────────────────────────────────────────────────────

# Ukulele chords: the fret of each string, G C E A, and the fret of a barre.
CHORDS = {
    "G": ([0, 2, 3, 2], None),
    "G7": ([0, 2, 1, 2], None),
    "C": ([0, 0, 0, 3], None),
    "Em": ([0, 4, 3, 2], None),
    "D7": ([2, 2, 2, 3], 2),
}
ACCENT = "#b3452c"
WOOD = "#a9a296"


def _diagram(fingers, barre):
    """A chord diagram: the four strings, the nut with four frets under it, and
    the fingers, each on its string and in the middle of its fret."""
    dots = [
        (fret, string, f"finger{string}")
        for string, fret in enumerate(fingers)
        if fret > 0 and fret != barre
    ]
    strings = spread(
        [rect(w=1, h=34, fill=WOOD).name(f"string{i}") for i in range(4)],
        dir="x",
        spacing=6,
    ).name("strings")
    frets = spread(
        [
            rect(w=22, h=2, fill=INK),
            *[
                part
                for fret in range(1, 5)
                for part in (
                    blank(w=22, h=7).name(f"fret{fret}"),
                    rect(w=22, h=1, fill=WOOD),
                )
            ],
        ],
        dir="y",
        spacing=0,
    ).name("frets")
    bar = [rect(w=27, h=3.5, rx=1.75, fill=ACCENT).name("barre")] if barre else []
    marks = [circle(r=3, fill=ACCENT).name(name) for _, _, name in dots]

    def place(**at):
        clauses = [
            Constraint.align([at["strings"], at["frets"]], x="middle", y="middle")
        ]
        if barre:
            clauses.append(
                Constraint.align(
                    [at[f"fret{barre}"], at["barre"]], x="middle", y="middle"
                )
            )
        for fret, string, name in dots:
            clauses.append(
                Constraint.align([at[f"string{string}"], at[name]], x="middle")
            )
            clauses.append(Constraint.align([at[f"fret{fret}"], at[name]], y="middle"))
        return clauses

    return layer([strings, frets, *bar, *marks]).relate(place)


def _sung(s):
    return text(text=s, font={"family": "Georgia, serif", "size": 21}, fill=INK)


def _syllable(s):
    """A syllable, with its chord above it."""
    chord = re.match(r"^\[(.+)\](.*)$", s)
    if chord is None:
        return _sung(s)
    name, sound = chord.groups()
    return spread(
        [
            # The space after the row of words above.
            blank(h=6),
            text(text=name, font={"size": 12, "weight": 700}, fill=ACCENT),
            _diagram(*CHORDS[name]),
            _sung(sound),
        ],
        dir="y",
        spacing=5,
        alignment="start",
    )


def _word(word):
    syllables = [_syllable(s) for s in re.split(r"(?=\[)", word) if s]
    return spread(syllables, dir="x", spacing=0, alignment="end")


# Words by John Newton, 1779, in the public domain. [G] is a chord change.
VERSE = (
    "A[G]mazing [G7]grace! How [C]sweet the [G]sound that saved a [Em]wretch like [D7]me! "
    "I [G]once was [G7]lost, but [C]now am [G]found, was [Em]blind, but [D7]now I [G]see."
)


def _song():
    title = text(
        text="Amazing Grace",
        font={"family": "Georgia, serif", "size": 28, "weight": 700},
        fill=INK,
    )
    author = text(
        text="John Newton, 1779",
        font={"family": "Georgia, serif", "size": 14, "style": "italic"},
        fill="#857c72",
    )
    verse = spread(
        [_word(word) for word in VERSE.split(" ")],
        dir="x",
        spacing=at_least(5),
        slack=Slack.even(),
        wrap=True,
        alignment="end",
    )
    return layer(
        [spread([title, author, verse], dir="y", spacing=6, alignment="start")],
        minimize=[Cost.overflow(), Cost.badness(ideal=7)],
    )


def story_song_wide():
    return (_song(), {"w": 622, "h": 252, "legend": False})


def story_song_narrow():
    return (_song(), {"w": 330, "h": 436, "legend": False})


# ─── One poster, four sizes ──────────────────────────────────────────────

INDUSTRIES = [
    "Construction",
    "Manufacturing",
    "Business services",
    "Government",
    "Self-employed",
    "Finance",
    "Information",
    "Agriculture",
]
CRISIS = "2008-01-01"
# The month the crisis starts in is in both periods, so their areas touch.
PERIODS = [
    {**d, "period": period}
    for d in UNEMPLOYMENT
    for period, inside in [
        ("before", d["date"] <= CRISIS),
        ("crisis", d["date"] >= CRISIS),
    ]
    if inside
]
PERIOD_COLOR = {"before": "#d9cfc3", "crisis": "#c0412b"}


def _panel(series):
    rows = [d for d in PERIODS if d["series"] == series]
    return layer(
        [
            spread(
                [
                    text(text=series, font={"size": 11, "weight": 600}, fill=INK),
                    chart(
                        typed(rows, values={"date": Unit.time()}),
                        axes=False,
                        scales={"period": {"color": Color.palette(PERIOD_COLOR)}},
                    )
                    .flow(group(by="period"))
                    .mark(ribbon(x="date", h="count", fill="period")),
                    # The space before the next row of panels.
                    blank(h=8),
                ],
                dir="y",
                spacing=2,
                alignment="start",
            )
        ],
        w=fr(1),
        aspect_ratio=1.6,
    )


# The title and the panels are each as large as fits where they are put.
LARGEST = [Cost.overflow(), Cost.shrink(), Cost.rows()]


def _heading():
    title = text(
        text="Two years that doubled the number out of work",
        w=fr(1),
        h=fr(1),
        font={"family": "Georgia, serif", "size": fr(1), "weight": 700},
        fill=INK,
        wrap=True,
    )
    subtitle = text(
        text="Unemployed Americans by the industry they last worked in, 2000 to 2010. January 2008 to February 2010 is in red. Each chart has its own scale.",
        w=fr(1),
        font={"size": 11},
        fill="#7a716a",
        wrap=True,
    )
    return spread(
        [
            layer([title], w=fr(1), h=fr(1), minimize=LARGEST),
            layer([subtitle], w=fr(1), minimize=LARGEST),
        ],
        dir="y",
        spacing=6,
        alignment="start",
    )


def _poster():
    heading = _heading()
    panels = spread([_panel(s) for s in INDUSTRIES], dir="x", spacing=14, wrap=True)
    above = spread(
        [
            layer([heading], w=fr(1), h=fr(1)),
            layer([panels], w=fr(1), h=fr(3), minimize=LARGEST),
        ],
        dir="y",
        spacing=14,
        alignment="start",
    )
    beside = spread(
        [
            layer([heading], w=fr(1), h=fr(1)),
            layer([panels], w=fr(3), h=fr(1), minimize=LARGEST),
        ],
        dir="x",
        spacing=24,
        alignment="start",
    )
    return layer([best_fit([above, beside])])


def story_poster_banner():
    return (_poster(), {"w": 900, "h": 190, "legend": False})


def story_poster_page():
    return (_poster(), {"w": 400, "h": 610, "legend": False})


def story_poster_phone():
    return (_poster(), {"w": 300, "h": 540, "legend": False})


def story_poster_card():
    return (_poster(), {"w": 480, "h": 226, "legend": False})


# ─── Rows of fish ────────────────────────────────────────────────────────

SPECIES_COLOR = {
    "Bass": "#33658a",
    "Trout": "#7fb5d1",
    "Catfish": "#6f8a4a",
    "Perch": "#e5a11f",
    "Salmon": "#de5b23",
}


def _fish(color):
    svg = f'<svg xmlns="http://www.w3.org/2000/svg" width="60" height="30"><path fill="{color}" d="M2 15C10 4 26 1 40 11L56 3C53 11 53 19 56 27L40 19C26 29 10 26 2 15Z"/><circle cx="12" cy="13" r="2" fill="white"/></svg>'
    return "data:image/svg+xml," + quote(svg, safe="")


LAKES = list(dict.fromkeys(d["lake"] for d in SEAFOOD))


def _legend():
    font = {"size": 11}
    gray = "#6b645d"
    species = [
        spread(
            [
                image(href=_fish(color), w=20, h=10),
                text(text=name, font=font, fill=gray),
            ],
            dir="x",
            spacing=4,
            alignment="middle",
        )
        for name, color in SPECIES_COLOR.items()
    ]
    note = text(text="One fish is about five caught", font=font, fill=gray)
    return spread([*species, note], dir="x", spacing=12, wrap=True)


def _lake(lake):
    caught = [
        image(href=_fish(SPECIES_COLOR[d["species"]]), w=fr(1), aspect_ratio=2)
        for d in SEAFOOD
        if d["lake"] == lake
        for _ in range(round(d["count"] / 5))
    ]
    return spread(
        [
            text(text=lake, font={"size": 12, "weight": 700}, fill=INK),
            spread(caught, dir="x", spacing=0, wrap=True),
        ],
        dir="y",
        spacing=2,
        alignment="start",
    )


def _catches():
    return spread(
        [_legend(), *[_lake(lake) for lake in LAKES]],
        dir="y",
        spacing=10,
        alignment="start",
    )


def story_fish_wide():
    return (_catches(), {"w": 760, "h": 270, "legend": False})


def story_fish_narrow():
    return (_catches(), {"w": 320, "h": 474, "legend": False})
