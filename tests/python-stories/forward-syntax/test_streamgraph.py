"""Equivalent of Streamgraph.stories.tsx — Forward Syntax/Streamgraph."""

from gofish import chart, stack, ribbon, Baseline, Unit, typed
from python_stories.data import UNEMPLOYMENT

# The six industries with the most unemployment over the decade, one for
# each color of the default palette.
LARGEST = [
    "Wholesale and Retail Trade",
    "Manufacturing",
    "Leisure and hospitality",
    "Business services",
    "Construction",
    "Education and Health",
]
AXES = {"x": {"title": False}}
# TODO(#1322): `Legend.bracket(title=...)` once the Legend family is in
# Python; until then the member is written as its wire form.
SCALES = {"count": {"legend": {"kind": "bracket", "title": "unemployed (thousands)"}}}


def story_default():
    return (
        chart(
            typed(
                [d for d in UNEMPLOYMENT if d["series"] in LARGEST],
                values={"date": Unit.time()},
            ),
            w=560,
            h=400,
            axes=AXES,
            scales=SCALES,
        )
        .flow(stack(by="series", dir="y", baseline=Baseline.wiggle()))
        .mark(ribbon(x="date", h="count", fill="series")),
        {},
    )
