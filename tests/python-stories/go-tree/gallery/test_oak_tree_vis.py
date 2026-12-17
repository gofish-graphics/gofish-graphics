"""Equivalent of gofish-gotree/stories/gallery/OakTreeVis.stories.tsx."""

from gofish import Coord, Curve, Spacing, circle, fr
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
                "curve": Curve.orthogonal(turn="start"),
                "dir": "x",
                "stroke": "#5f5f5f",
                "stroke_width": 1.5,
            },
            parent_child=combine(
                x={"kind": "align", "alignment": "start"},
                y="nest",
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": fr(1)},
                # A share out from center to center, so the nodes' pixel
                # sizes do not sum along a level's 16 siblings.
                y={"kind": "distribute", "spacing": Spacing.pitch(fr(1), at="middle")},
            ),
            coord=Coord.clock(),
        ),
        {"w": 500, "h": 500},
    )
