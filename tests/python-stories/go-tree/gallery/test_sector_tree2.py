"""Equivalent of gofish-gotree/stories/gallery/SectorTree2.stories.tsx."""

import math

from gofish import Coord, datum, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


def slots(d):
    return 1 if d["height"] == 0 else 2 ** (d["height"] - 1)


def node(d):
    style = {
        "fill": by_depth(GOTREE_BLUES)(d),
        "stroke": "white",
        "stroke_width": 2,
    }
    if d["height"] == 0:
        return rect(w=datum(slots(d)), h=datum(1), **style)
    return rect(w=datum(slots(d)), **style)


def story_sector_tree2():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "distribute", "spacing": 0},
                y={"kind": "nest", "pad": 0},
            ),
            sibling=combine(
                x={"kind": "align", "alignment": "start"},
                y={"kind": "distribute", "spacing": 0},
            ),
            coord=Coord.polar(baseline_angle=math.pi / 2),
        ),
        {"w": 540, "h": 540},
    )
