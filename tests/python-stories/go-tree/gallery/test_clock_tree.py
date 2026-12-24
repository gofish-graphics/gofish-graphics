"""Equivalent of gofish-gotree/stories/gallery/ClockTree.stories.tsx."""

import math

from gofish import Coord, datum, percent, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth

LEVELS = 3  # flare-vis: root + 2 levels


def node(d):
    return rect(
        w=datum(1),
        h=datum(LEVELS - d["depth"]),
        fill=by_depth(GOTREE_BLUES)(d),
        stroke="white",
        stroke_width=1.5,
    )


def story_clock_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "distribute", "spacing": 0, "order": "reverse"},
                y={"kind": "align", "alignment": "end"},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 0},
                y={"kind": "align", "alignment": "end"},
            ),
            coord=Coord.polar(baseline_angle=math.pi / 2, inner_radius=percent(72)),
        ),
        {"w": 540, "h": 540},
    )
