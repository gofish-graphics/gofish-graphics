"""Equivalent of Canvas.stories.tsx — Forward Syntax/Canvas."""

from gofish import chart, circle, layer, line, scatter, text


def _rows(n):
    """The rows of the JS story, from the same random numbers."""
    seed = 7

    def next_():
        nonlocal seed
        seed = (seed * 16807) % 2147483647
        return seed / 2147483647

    walk = 0
    rows = []
    for i in range(n):
        walk += next_() - 0.5
        rows.append(
            {
                "step": i,
                "walk": walk,
                "x": (next_() + next_()) / 2,
                "y": (next_() + next_()) / 2,
                "kind": "abcd"[i % 4],
            }
        )
    return rows


def story_dots():
    return (
        layer(
            [
                chart(_rows(8000))
                .flow(scatter(x="x", y="y"))
                .mark(circle(r=3, fill="kind", fill_opacity=0.4)),
                chart([{"x": 0.5, "y": 0.5, "word": "over the dots"}])
                .flow(scatter(x="x", y="y"))
                .mark(text(text="word", font={"size": 32}, fill="black")),
            ]
        ),
        {"w": 500, "h": 400, "axes": True},
    )


def story_line():
    return (
        chart(_rows(6000), axes=True).mark(line(x="step", y="walk")),
        {"w": 600, "h": 300},
    )
