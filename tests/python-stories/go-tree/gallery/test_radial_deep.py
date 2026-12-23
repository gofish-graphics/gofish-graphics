"""Equivalent of gofish-gotree/stories/gallery/RadialDeep.stories.tsx."""

from gofish import Coord, Curve, Spacing, circle, fr
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES


def node(d):
    return circle(
        r=12.5,
        fill=GOTREE_BLUES[min(d["depth"], 2)],
        stroke="white",
        stroke_width=1,
    )


def link(parent, child):
    # Thicker near the root: 4.7 px out of the root, 2.3 px below.
    return {
        "curve": Curve.bezier(bend="y"),
        "stroke": "#5f5f5f",
        "stroke_width": 4.7 if parent["depth"] == 0 else 2.3,
    }


def story_radial_deep():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link=link,
            parent_child=combine(
                x="align",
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
