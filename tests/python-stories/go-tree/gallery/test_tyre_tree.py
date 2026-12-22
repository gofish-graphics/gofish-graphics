"""Equivalent of gofish-gotree/stories/gallery/TyreTree.stories.tsx."""

import math

from gofish import Coord, datum, percent, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth

LEVELS = 3  # flare-vis: root + 2 levels


# Reverse depth: the root spans every level, a leaf one.
def rdepth(d):
    return LEVELS - d["depth"]


def node(d):
    style = {
        "fill": by_depth(GOTREE_BLUES)(d),
        "stroke": "white",
        "stroke_width": 2,
    }
    if d["height"] == 0:
        return rect(w=datum(d["data"]["value"]), h=datum(rdepth(d)), **style)
    return rect(h=datum(rdepth(d)), **style)


def story_tyre_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "nest", "pad": 0},
                y={"kind": "align", "alignment": "middle"},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 0},
                y={"kind": "align", "alignment": "middle"},
            ),
            coord=Coord.polar(baseline_angle=math.pi / 2, inner_radius=percent(25)),
        ),
        {"w": 560, "h": 560},
    )
