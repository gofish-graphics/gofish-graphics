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


def leaf_count(d):
    return sum(map(leaf_count, d["children"])) if d.get("children") else 1


# Half of one leaf's share of the turn: GoTree sets each leaf in the middle of
# its share, which puts the trunk on the vertical through the pole.
HALF_LEAF = math.pi / leaf_count(FLARE_VIS)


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
                x="nest",
                y={"kind": "align", "alignment": "end"},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": fr(1)},
                y={"kind": "distribute", "spacing": fr(1), "order": "reverse"},
            ),
            coord=Coord.clock(direction=1, baseline_angle=math.pi / 2 + HALF_LEAF),
        ),
        {"w": 500, "h": 500},
    )
