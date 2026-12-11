"""Equivalent of lowlevel/CircleTreemap.stories.tsx — same shape as Treemap
but with circles instead of rects.
"""

from gofish import chart, circle, field, tile
from python_stories.vega_data_urls import read_json

GRAY = "#D1D9E2"


def story_default():
    # A few titles are numbers (1776, 2012): give the column one type.
    movies_raw = read_json("movies.json").astype({"Title": str})

    return (
        chart(movies_raw, axes=False, w=700, h=420)
        .flow(
            tile(
                by=field("Major Genre").drop_nulls(),
                size="Worldwide Gross",
                spacing=2,
                padding=2,
                round=True,
            )
        )
        .mark(
            circle(fill="Major Genre", stroke=GRAY, stroke_width=1).label(
                "Major Genre", placement="center", color="white", font={"size": 12}
            )
        ),
        {},
    )
