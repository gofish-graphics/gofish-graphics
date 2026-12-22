"""Equivalent of gofish-gotree/stories/gallery/FlowerTree.stories.tsx."""

import math

from gofish import Coord, circle, fr, percent, rect
from gofish.gotree import combine, per_depth, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES

LEAVES = 37  # flare-vis
R = 260  # the disc's radius
LEAF = (1.5 * R) / LEAVES  # a leaf's radius: its flat box is 3R / 37 wide
STROKE = 2
# The disc keeps room at its rim for the largest circle, a parent of 4.
SIZE = 2 * (R + 4 * LEAF + STROKE / 2)


# GoTree colors a node by its height: a leaf is dark at either depth.
def node(d):
    fill = GOTREE_BLUES[d["height"]]
    if d["depth"] == 0:
        return rect(w=percent(100), fill=fill)
    return circle(r=d["width"] * LEAF, fill=fill, stroke="white", stroke_width=STROKE)


def around(depth):
    return combine(
        x={"kind": "align", "alignment": "start" if depth == 0 else "middle"},
        y={"kind": "align", "alignment": "middle"},
    )


def story_flower_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=per_depth(around),
            sibling=combine(
                x={"kind": "distribute", "spacing": fr(1)},
                y={"kind": "align", "alignment": "middle"},
            ),
            coord=Coord.polar(baseline_angle=math.pi / 2 + math.pi / LEAVES),
        ),
        {"w": SIZE, "h": SIZE},
    )
