"""Equivalent of gofish-gotree/stories/gallery/RadialTreeIncline.stories.tsx."""

from gofish import Coord, Curve, Spacing, circle, fr
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES


def node(d):
    return circle(
        r=9.5,
        fill=GOTREE_BLUES[min(d["depth"], 2)],
        stroke="white",
        stroke_width=1,
    )


def story_radial_tree_incline():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link={"curve": Curve.linear(), "stroke": "#5f5f5f", "stroke_width": 1.6},
            parent_child=combine(
                x={"kind": "distribute", "slot": fr(1)},
                y={"kind": "distribute", "spacing": Spacing.pitch(fr(1))},
            ),
            sibling=combine(
                x={"kind": "distribute", "slot": fr(1)},
                y={"kind": "align", "alignment": "baseline"},
            ),
            coord=Coord.clock(),
        ),
        {"w": 500, "h": 500},
    )
