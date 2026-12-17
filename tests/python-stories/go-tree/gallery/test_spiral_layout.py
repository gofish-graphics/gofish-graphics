"""Equivalent of gofish-gotree/stories/gallery/SpiralLayout.stories.tsx."""

from gofish import Coord, Curve, Spacing, circle, fr
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES

AROUND = {"kind": "distribute", "spacing": fr(1), "order": "reverse"}
# A share out from center to center: the nodes' pixel sizes would sum past the
# radius along a chain of 48 siblings, so they are not stacked edge to edge.
OUT = {"kind": "distribute", "spacing": Spacing.pitch(fr(1), at="middle")}


def node(d):
    return circle(
        r=9,
        fill=GOTREE_BLUES[min(d["depth"], 2)],
        stroke="white",
        stroke_width=1,
    )


def story_spiral_layout():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link={"curve": Curve.linear(), "stroke": "#5f5f5f", "stroke_width": 1},
            parent_child=combine(x=AROUND, y=OUT),
            sibling=combine(x=AROUND, y=OUT),
            coord=Coord.clock(),
        ),
        {"w": 500, "h": 500},
    )
