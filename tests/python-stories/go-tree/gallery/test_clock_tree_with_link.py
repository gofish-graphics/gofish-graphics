"""Equivalent of gofish-gotree/stories/gallery/ClockTreeWithLink.stories.tsx."""

import math

from gofish import Coord, Curve, datum, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth

LEVELS = 3  # flare-vis: root + 2 levels


def node(d):
    return rect(
        w=datum(1),
        h=datum(LEVELS - d["depth"]),
        fill=by_depth(GOTREE_BLUES)(d),
        stroke="white",
        stroke_width=1.5,
    )


def story_clock_tree_with_link():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link={
                "curve": Curve.orthogonal(turn="start"),
                "dir": "x",
                "stroke": "#5f5f5f",
                "stroke_width": 1,
            },
            parent_child=combine(
                x={"kind": "distribute", "spacing": 0, "order": "reverse"},
                y={"kind": "align", "alignment": "end"},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 0},
                y={"kind": "align", "alignment": "end"},
            ),
            coord=Coord.polar(baseline_angle=math.pi / 2, inner_radius=0.79),
        ),
        {"w": 520, "h": 520},
    )
