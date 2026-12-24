"""Equivalent of gofish-gotree/stories/gallery/RotationTree.stories.tsx."""

import math

from gofish import Coord, Curve, Spacing, circle, fr, layer
from gofish.gotree import combine, per_depth, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES

OWN_SLOT = {"kind": "distribute", "slot": fr(1)}
SAME_RING = {"kind": "align", "alignment": "baseline"}
NEXT_RING = {"kind": "distribute", "spacing": Spacing.pitch(fr(1))}


def node(d):
    return circle(
        r=12.5,
        fill=GOTREE_BLUES[min(d["depth"], 2)],
        stroke="white",
        stroke_width=2,
    )


def story_rotation_tree():
    return (
        layer(
            [
                tree(
                    FLARE_VIS,
                    node=node,
                    link={
                        "curve": Curve.arc(direction="down"),
                        "stroke": "#5f5f5f",
                        "stroke_width": 2.4,
                    },
                    parent_child=per_depth(
                        lambda depth: combine(
                            x=OWN_SLOT, y=NEXT_RING if depth == 0 else SAME_RING
                        )
                    ),
                    sibling=combine(x=OWN_SLOT, y=SAME_RING),
                    coord=Coord.polar(baseline_angle=math.pi / 2),
                )
            ],
            w=520,
            h=520,
        ),
        {},
    )
