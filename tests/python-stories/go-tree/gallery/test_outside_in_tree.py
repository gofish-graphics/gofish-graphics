"""Equivalent of gofish-gotree/stories/gallery/OutsideInTree.stories.tsx."""

import math

from gofish import Coord, datum, percent, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES


def node(d):
    return rect(
        w=datum(1) if d["height"] == 0 else None,
        h=datum(1),
        fill=GOTREE_BLUES[d["depth"]],
        stroke="white",
        stroke_width=2,
    )


def story_outside_in_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x="nest", y={"kind": "distribute", "order": "reverse"}
            ),
            sibling=combine(x="distribute", y={"kind": "align", "alignment": "end"}),
            coord=Coord.polar(baseline_angle=math.pi / 2, inner_radius=percent(46)),
        ),
        {"w": 520, "h": 520},
    )
