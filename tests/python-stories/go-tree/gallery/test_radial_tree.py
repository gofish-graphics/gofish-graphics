"""Equivalent of gofish-gotree/stories/gallery/RadialTree.stories.tsx."""

from gofish import Coord, Curve, circle
from gofish.gotree import tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES


def node(d):
    return circle(
        r=13,
        fill=GOTREE_BLUES[min(d["depth"], 2)],
        stroke="white",
        stroke_width=1.3,
    )


def story_radial_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link={"curve": Curve.linear(), "stroke": "#5f5f5f", "stroke_width": 1.9},
            coord=Coord.clock(),
        ),
        {"w": 500, "h": 500},
    )
