"""Equivalent of shapes/StrokeAlign.stories.tsx — Shapes/Stroke Align."""

from gofish import circle, rect, spread

PAINT = {"fill": "#bfdbfe", "stroke": "#1e3a8a", "stroke_width": 8}


def story_inside():
    return (
        spread(
            [
                rect(h=60, **PAINT),
                rect(h=60, **PAINT),
                rect(h=60, **PAINT),
                rect(h=60, **PAINT),
            ],
            dir="x",
            spacing=0,
        ),
        {"w": 320},
    )


def story_center():
    return (
        spread(
            [
                rect(h=60, **PAINT, stroke_align="center"),
                rect(h=60, **PAINT, stroke_align="center"),
                rect(h=60, **PAINT, stroke_align="center"),
                rect(h=60, **PAINT, stroke_align="center"),
            ],
            dir="x",
            spacing=0,
        ),
        {"w": 320},
    )


def story_rings():
    ring = {**PAINT, "fill": "none"}
    return (
        spread(
            [
                circle(r=30, **ring),
                circle(r=30, **ring, stroke_align="center"),
            ],
            dir="x",
            spacing=24,
            alignment="middle",
        ),
        {},
    )
