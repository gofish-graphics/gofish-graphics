"""Equivalent of ScaleScopes.stories.tsx — Forward Syntax/Scale Scopes.

ZoomedInset is exempt (`tests/.python-sync-exempt`): its mark is a JS
function that picks each panel's options from its rows."""

from gofish import (
    Color,
    Coord,
    blank,
    chart,
    circle,
    field,
    join,
    rect,
    scatter,
    spread,
    stack,
)

# Rain in mm by quarter at three stations. Station C is about ten times
# drier than A and B.
RAIN = [
    {"station": station, "quarter": f"Q{q + 1}", "rain": r, "temp": t}
    for station, rains, temps in [
        ("A", [80, 62, 40, 95], [4, 12, 21, 9]),
        ("B", [70, 88, 52, 66], [2, 10, 18, 7]),
        ("C", [6, 4, 2, 8], [14, 22, 29, 17]),
    ]
    for q, (r, t) in enumerate(zip(rains, temps))
]


def _at(station):
    return [d for d in RAIN if d["station"] == station]


def story_bar_panels_shared():
    """Shared, the default: one rain domain for every panel."""
    return (
        chart(RAIN, w=520, h=160)
        .flow(spread(by="station", dir="x", spacing=40))
        .mark(chart().flow(spread(by="quarter", dir="x")).mark(rect(h="rain"))),
        {},
    )


def story_bar_panels_independent():
    """Each panel owns its rain scale, with its own y axis."""
    return (
        chart(RAIN, w=520, h=160)
        .flow(spread(by="station", dir="x", spacing=40))
        .mark(
            chart(scales={"rain": {"domain": "independent"}})
            .flow(spread(by="quarter", dir="x"))
            .mark(rect(h="rain"))
        ),
        {},
    )


def story_owned_and_shared_units():
    """Each panel owns its rain (y) and shares its temperature (x)."""
    return (
        chart(RAIN, w=720, h=160)
        .flow(spread(by="station", dir="x", spacing=40))
        .mark(
            chart(scales={"rain": {"domain": "independent"}})
            .flow(scatter(by="quarter", x="temp", y="rain", axes={"x": True}))
            .mark(circle(r=4, fill="#54a24b"))
        ),
        {},
    )


BLUES = Color.gradient(["#deebf7", "#08519c"])


def _gradient_panel(s):
    return (
        chart(_at(s), w=120, h=140, scales={"continuous": {"color": BLUES}})
        .flow(spread(by="quarter", dir="x", spacing=2))
        .mark(rect(h="rain", fill="rain"))
    )


def story_gradient_restated():
    """#1422: charts that each state one gradient share one extent."""
    return (
        spread(
            [_gradient_panel("C"), _gradient_panel("A"), _gradient_panel("B")],
            dir="x",
            spacing=40,
        ),
        {"axes": True},
    )


def story_gradient_restated_reordered():
    """The same charts in the other order draw the same colors."""
    return (
        spread(
            [_gradient_panel("A"), _gradient_panel("B"), _gradient_panel("C")],
            dir="x",
            spacing=40,
        ),
        {"axes": True},
    )


def story_independent_color_extent():
    """Each station's strip owns its temperature, which only color shows."""
    return (
        chart(RAIN, scales={"continuous": {"color": BLUES}})
        .flow(spread(by="station", dir="y", spacing=12))
        .mark(
            chart(scales={"temp": {"domain": "independent"}})
            .flow(spread(by="quarter", dir="x", spacing=2))
            .mark(rect(w=32, h=32, fill="temp"))
        ),
        {},
    )


# Where each station is on a map, in kilometers. Two blank marks at the
# map's corners keep the axes at its extent.
STATIONS = [
    {"station": "A", "east": 20, "north": 70},
    {"station": "B", "east": 55, "north": 30},
    {"station": "C", "east": 90, "north": 60},
]


def _glyph_map(glyph):
    map_extent = (
        chart([{"east": 0, "north": 0}, {"east": 110, "north": 100}])
        .flow(scatter(x="east", y="north"))
        .mark(blank())
    )
    return (
        chart(STATIONS, w=360, h=260)
        .flow(scatter(by="station", x="east", y="north"))
        .mark(glyph)
        .layer(map_extent)
    )


def story_glyphs_shared():
    """Small bar charts at each station share one domain of rain."""
    return (
        _glyph_map(
            chart(w=60, h=40)
            .flow(
                join(RAIN, on="station"),
                spread(by="quarter", dir="x", spacing=2),
            )
            .mark(rect(h="rain", fill="quarter"))
        ),
        {"axes": True},
    )


def story_glyphs_independent():
    """Each glyph owns its rain: its wettest quarter is its full height."""
    return (
        _glyph_map(
            chart(w=60, h=40, scales={"rain": {"domain": "independent"}}, axes=False)
            .flow(
                join(RAIN, on="station"),
                spread(by="quarter", dir="x", spacing=2),
            )
            .mark(rect(h="rain", fill="quarter"))
        ),
        {"axes": True},
    )


def story_pies_of_shares():
    """A pie of each station's shares, a full circle each."""
    return (
        _glyph_map(
            chart(coord=Coord.clock())
            .flow(
                join(RAIN, on="station"),
                stack(by="quarter", dir="x", h=24, size=field("rain").normalize()),
            )
            .mark(rect(fill="quarter"))
        ),
        {"axes": True},
    )


def story_pies_of_raw_values():
    """Pies of raw rain share one domain, so a dry station's is a sliver."""
    return (
        _glyph_map(
            chart(coord=Coord.clock())
            .flow(join(RAIN, on="station"), stack(by="quarter", dir="x", h=24))
            .mark(rect(w="rain", fill="quarter"))
        ),
        {"axes": True},
    )


def story_pies_of_raw_values_independent():
    """Each pie owns its rain, so each is a full circle of its own total."""
    return (
        _glyph_map(
            chart(coord=Coord.clock(), scales={"rain": {"domain": "independent"}})
            .flow(join(RAIN, on="station"), stack(by="quarter", dir="x", h=24))
            .mark(rect(w="rain", fill="quarter"))
        ),
        {"axes": True},
    )


def story_nested_legends():
    """Each panel owns its quarters' colors and draws its own legend."""
    return (
        chart(RAIN, w=440, h=140)
        .flow(spread(by="station", dir="x", spacing=40))
        .mark(
            chart(
                scales={"quarter": {"domain": "independent", "color": Color.palette("tableau10")}},
            )
            .flow(spread(by="quarter", dir="x", spacing=2))
            .mark(rect(h="rain", fill="quarter"))
        ),
        {},
    )


def story_owners_with_no_size():
    """Independent panels with no size: each maps its rain onto the default canvas."""
    return (
        chart(RAIN)
        .flow(spread(by="station", dir="x", spacing=40))
        .mark(
            chart(scales={"rain": {"domain": "independent"}})
            .flow(spread(by="quarter", dir="x"))
            .mark(rect(h="rain"))
        ),
        {},
    )


def _rain_panel(s, scales=None):
    return (
        chart(_at(s), **({"scales": scales} if scales else {}))
        .flow(spread(by="quarter", dir="x"))
        .mark(rect(h="rain"))
    )


def story_owner_beside_shared():
    """Two stations share their rain scale and the third owns its own."""
    return (
        spread(
            [
                _rain_panel("A"),
                _rain_panel("B"),
                _rain_panel("C", {"rain": {"domain": "independent"}}),
            ],
            dir="x",
            spacing=40,
        ),
        {"w": 600, "h": 180, "axes": True},
    )
