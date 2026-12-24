"""Equivalent of gofish-gotree/stories/gallery/DeepTree.stories.tsx."""

from gofish import Curve, circle
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


def node(d):
    return circle(
        r=8,
        fill=by_depth(GOTREE_BLUES)(d),
        stroke="white",
        stroke_width=2,
    )


# A link is as wide as its parent's depth reads.
LINK_WIDTHS = [9, 6]


def link(source, _target):
    return {
        "curve": Curve.bezier(),
        "stroke": "#606060",
        "stroke_width": LINK_WIDTHS[source["depth"]],
    }


def story_deep_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link=link,
            parent_child=combine(
                x={"kind": "nest", "pad": 0},
                y={"kind": "distribute", "spacing": 180},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 4},
                y={"kind": "align", "alignment": "start"},
            ),
        ),
        {},
    )
