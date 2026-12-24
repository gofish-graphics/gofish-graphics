"""Equivalent of gofish-gotree/stories/gallery/CartesianDeepTree.stories.tsx."""

from gofish import Curve, circle
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


def node(d):
    return circle(r=5, fill=by_depth(GOTREE_BLUES)(d))


# A link is as wide as its parent's depth reads.
LINK_WIDTHS = [6, 3]


def link(source, _target):
    return {
        "curve": Curve.bezier(),
        "stroke": "#606060",
        "stroke_width": LINK_WIDTHS[source["depth"]],
    }


def story_cartesian_deep_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link=link,
            parent_child=combine(
                x={"kind": "nest", "pad": 0},
                y={"kind": "distribute", "spacing": 104, "order": "reverse"},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 8},
                y={"kind": "align", "alignment": "end"},
            ),
        ),
        {},
    )
