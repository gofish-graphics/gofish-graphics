"""Equivalent of gofish-gotree/stories/gallery/ViolinTree.stories.tsx."""

import math

from gofish import Coord, datum, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


def node(d):
    style = {
        "fill": by_depth(GOTREE_BLUES)(d),
        "stroke": "white",
        "stroke_width": 1,
    }
    if d["height"] == 0:
        return rect(w=datum(1), h=datum(1), **style)
    return rect(w=datum(1), **style)


def story_violin_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "distribute", "spacing": 0, "order": "reverse"},
                y={"kind": "nest", "pad": 0},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 0},
                y={"kind": "distribute", "spacing": 0, "order": "reverse"},
            ),
            coord=Coord.polar(baseline_angle=math.pi / 2),
        ),
        {"w": 540, "h": 540},
    )
