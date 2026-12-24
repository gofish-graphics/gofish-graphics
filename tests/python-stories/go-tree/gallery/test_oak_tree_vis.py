"""Equivalent of gofish-gotree/stories/gallery/OakTreeVis.stories.tsx."""

import math

from gofish import Coord, Curve, circle, fr
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES


def node(d):
    return circle(
        r=8,
        fill=GOTREE_BLUES[min(d["depth"], 2)],
        stroke="white",
        stroke_width=1,
    )


def story_oak_tree_vis():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link={
                "curve": Curve.orthogonal(turn="start", bend="x"),
                "stroke": "#5f5f5f",
                "stroke_width": 1.5,
            },
            # GoTree's X is the radius here and its Y the angle, so they are
            # written as y and x. The root is at the rim.
            parent_child=combine(
                x="align",
                y={"kind": "align", "alignment": "end"},
            ),
            sibling=combine(
                x={"kind": "distribute", "slot": fr(1)},
                y={"kind": "distribute", "slot": fr(1), "order": "reverse"},
            ),
            coord=Coord.clock(direction=1, baseline_angle=math.pi / 2),
        ),
        {"w": 500, "h": 500},
    )
