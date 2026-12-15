"""Equivalent of CoordEnvelope.stories.tsx — Forward Syntax/Coord Envelope."""

import math
from urllib.parse import quote

from gofish import (
    chart,
    create_name,
    image,
    layer,
    polygon,
    rect,
    ref,
    spread,
    stack,
    text,
    Color,
    Coord,
)


def _smooth(a, b, h):
    t = max(0, min(1, (h - a) / (b - a)))
    return t * t * (3 - 2 * t)


def _bottle_half(h):
    """A wine bottle's half width at height `h` (0 at the bottom, 1 at the
    top), as a share of its width."""
    body = 0.44 + math.sqrt(min(1, h / 0.03)) * 0.06
    lip = 0.025 if h > 0.93 else 0
    return body + (0.14 - body) * _smooth(0.52, 0.72, h) + lip


def _bottle(w, h, n=120):
    """A `w` by `h` outline of the bottle, in pixels, y down."""
    right = []
    left = []
    for i in range(n + 1):
        t = i / n
        right.append([(0.5 + _bottle_half(t)) * w, (1 - t) * h])
        left.append([(0.5 - _bottle_half(t)) * w, (1 - t) * h])
    return right + left[::-1]


def _filled_bottle(share, measure):
    glass = create_name(f"bottle-{measure}-{share}")
    fill = [
        {"part": "wine", "amount": share},
        {"part": "air", "amount": 100 - share},
    ]
    return layer(
        [
            polygon(
                points=_bottle(80, 240),
                fill="white",
                stroke="#4a3b3b",
                stroke_width=1.5,
            ).name(glass),
            chart(
                fill,
                coord=Coord.envelope(ref(glass), y=measure),
                axes=False,
                legend=False,
                scales={
                    "discrete": {
                        "color": Color.palette({"wine": "#8c1c3a", "air": "white"})
                    }
                },
            )
            .flow(stack(by="part", dir="y"))
            .mark(rect(h="amount", fill="part")),
        ]
    )


_SHARES = [30, 60, 75, 100]


def _titled(title, parts):
    """`parts` in a row under a title."""
    return spread(
        [text(text=title, font={"size": 14}), spread(parts, dir="x", spacing=24)],
        dir="y",
        spacing=16,
        alignment="middle",
    )


def story_bottles_by_area():
    return (
        _titled(
            "Share of the bottle filled, by area",
            [_filled_bottle(s, "area") for s in _SHARES],
        ),
        {"w": 480, "h": 340, "legend": False},
    )


def story_bottles_by_length():
    return (
        _titled(
            "Share of the bottle filled, by height",
            [_filled_bottle(s, "length") for s in _SHARES],
        ),
        {"w": 480, "h": 340, "legend": False},
    )


def story_stacked_by_area():
    glass = create_name("layered")
    parts = [
        {"part": "grenadine", "amount": 20},
        {"part": "juice", "amount": 45},
        {"part": "rum", "amount": 25},
        {"part": "air", "amount": 10},
    ]
    return (
        _titled(
            "A layered drink, by area",
            [
                layer(
                    [
                        polygon(
                            points=_bottle(120, 300),
                            fill="white",
                            stroke="#4a3b3b",
                            stroke_width=1.5,
                        ).name(glass),
                        chart(
                            parts,
                            coord=Coord.envelope(ref(glass), y="area"),
                            axes=False,
                            scales={
                                "discrete": {
                                    "color": Color.palette(
                                        {
                                            "grenadine": "#b3123a",
                                            "juice": "#f2a33a",
                                            "rum": "#c9822f",
                                            "air": "white",
                                        }
                                    )
                                }
                            },
                        )
                        .flow(stack(by="part", dir="y"))
                        .mark(rect(h="amount", fill="part")),
                    ]
                )
            ],
        ),
        {"w": 320, "h": 380, "legend": False},
    )


def _bottle_grid(measure):
    """The grid of a bottle's own coordinates. The bottle is inline, inside
    the coord, where y runs up, so its points are turned over."""
    return (
        chart(
            [{"part": "bottle", "amount": 100}],
            coord=Coord.envelope(
                polygon(points=[[x, 300 - y] for x, y in _bottle(100, 300)]),
                y=measure,
            ),
            axes={"x": False, "y": {"title": f"share by {measure}"}},
            grid=True,
            w=200,
            h=340,
        )
        .flow(stack(by="part", dir="y"))
        .mark(rect(h="amount", fill="none", stroke="#4a3b3b", stroke_width=1.5))
    )


def story_grid_by_length_and_area():
    return (
        spread([_bottle_grid("length"), _bottle_grid("area")], dir="x", spacing=20),
        {"w": 440, "h": 360},
    )


def _bottle_picture():
    """The same bottle as a picture: an SVG of a glass bottle, its wall drawn
    opaque and its inside a faint tint, on a clear background."""
    def hundredths(v):
        return math.floor(v * 100 + 0.5)

    d = (
        "".join(
            f"{'M' if i == 0 else 'L'}{hundredths(x + 1.5)},{hundredths(y + 1.5)}"
            for i, (x, y) in enumerate(_bottle(77, 237))
        )
        + "Z"
    )
    svg = (
        '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="240" viewBox="0 0 80 240">'
        f'<path transform="scale(0.01)" d="{d}" fill="#cfe3d6" fill-opacity="0.15" stroke="#2f4a3a" stroke-width="300" stroke-linejoin="round"/>'
        '<path d="M14,150 L14,215" stroke="white" stroke-opacity="0.4" stroke-width="5" stroke-linecap="round"/>'
        '<rect x="28" y="1.5" width="24" height="16" rx="2" fill="#5a2a35"/>'
        "</svg>"
    )
    # The same escaping as JS's encodeURIComponent.
    return "data:image/svg+xml;charset=utf-8," + quote(svg, safe="-_.!~*'()")


_BOTTLE_PICTURE = _bottle_picture()


def _filled_picture(share):
    """The picture filled to `share` of its volume: the coord reads the
    outline traced from the picture's opaque pixels. The picture is painted
    over the wine (`z_order`)."""
    glass = create_name(f"picture-{share}")
    return layer(
        [
            image(href=_BOTTLE_PICTURE, h=240).name(glass).z_order(1),
            chart(
                [
                    {"part": "wine", "amount": share},
                    {"part": "air", "amount": 100 - share},
                ],
                coord=Coord.envelope(ref(glass), y="area"),
                axes=False,
                legend=False,
                scales={
                    "discrete": {
                        "color": Color.palette(
                            {"wine": "#8c1c3a", "air": "transparent"}
                        )
                    }
                },
            )
            .flow(stack(by="part", dir="y"))
            .mark(rect(h="amount", fill="part")),
        ]
    )


def story_picture_bottles_by_area():
    return (
        _titled(
            "Bottle pictures, filled by area",
            [_filled_picture(s) for s in _SHARES],
        ),
        {"w": 480, "h": 340, "legend": False},
    )
