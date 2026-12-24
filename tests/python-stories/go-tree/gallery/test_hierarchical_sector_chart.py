"""Equivalent of gofish-gotree/stories/gallery/HierarchicalSectorChart.stories.tsx."""

import math

from gofish import Coord, datum, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, by_depth

SECTOR_RAMP = ["#DE4006", "#E87B11", "#EFD648"]
LEVELS = 3  # flare-vis: root + 2 levels


# A leaf runs out to the rim; an internal node is as thick as its subtree.
def rings(d):
    return LEVELS - d["depth"] if d["height"] == 0 else 2 ** (d["height"] - 1)


def node(d):
    style = {
        "fill": by_depth(SECTOR_RAMP)(d),
        "stroke": "white",
        "stroke_width": 1.5,
    }
    if d["height"] == 0:
        return rect(w=datum(1), h=datum(rings(d)), **style)
    return rect(h=datum(rings(d)), **style)


def story_hierarchical_sector_chart():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "nest", "pad": 0},
                y={"kind": "distribute", "spacing": 0},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 0},
                y={"kind": "align", "alignment": "start"},
            ),
            coord=Coord.polar(baseline_angle=math.pi / 2),
        ),
        {"w": 540, "h": 540},
    )
