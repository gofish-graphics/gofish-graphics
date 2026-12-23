"""Equivalent of gofish-gotree/stories/gallery/FlowerTree.stories.tsx."""

import math

from gofish import Coord, Unit, circle, fr, layer, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES

Leaves = Unit("leaves")


# GoTree colors a node by its height: a leaf is dark at either depth.
def node(d):
    fill = GOTREE_BLUES[d["height"]]
    if d["depth"] == 0:
        return rect(fill=fill)
    return circle(r=Leaves(d["width"]), fill=fill, stroke="white", stroke_width=2)


def story_flower_tree():
    return (
        layer(
            [
                tree(
                    FLARE_VIS,
                    node=node,
                    link="none",
                    parent_child=combine(x="align", y="align"),
                    sibling=combine(
                        x={"kind": "distribute", "slot": fr(1)}, y="align"
                    ),
                    coord=Coord.polar(baseline_angle=math.pi / 2),
                )
            ],
            scales={"leaves": {"size": 84}},
        ),
        {"w": 606, "h": 606},
    )
