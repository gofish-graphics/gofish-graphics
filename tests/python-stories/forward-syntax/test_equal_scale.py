"""Equivalent of EqualScale.stories.tsx — Forward Syntax/Equal Scale."""

import math

from gofish import chart, circle, scatter, Color, typed

GOLDEN_ANGLE = math.pi * (3 - math.sqrt(5))  # ≈ 137.5°

SUNFLOWER = [
    {
        "x": math.sqrt(i) * math.cos(i * GOLDEN_ANGLE),
        "y": math.sqrt(i) * math.sin(i * GOLDEN_ANGLE),
        "i": i,
    }
    for i in range(500)
]


def story_sunflower():
    # Same unit on both axes ⇒ one shared data→pixel scale ⇒ a true circle
    # (#582). No aspectRatio knob.
    return (
        chart(
            typed(SUNFLOWER, values={"x": "plane", "y": "plane"}),
            scales={"continuous": {"color": Color.gradient(["#fde725", "#21918c", "#440154"])}},
            w=640,
            h=380,
        )
        .flow(scatter(x="x", y="y"))
        .mark(circle(r=4, fill="i")),
        {},
    )


def story_uncoupled():
    return (
        chart(
            SUNFLOWER,
            scales={"continuous": {"color": Color.gradient(["#fde725", "#21918c", "#440154"])}},
            w=640,
            h=380,
        )
        .flow(scatter(x="x", y="y"))
        .mark(circle(r=4, fill="i")),
        {},
    )
