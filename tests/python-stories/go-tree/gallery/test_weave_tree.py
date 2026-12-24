"""Equivalent of gofish-gotree/stories/gallery/WeaveTree.stories.tsx."""

from gofish import Curve, circle
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


def node(d):
    return circle(r=4, fill=by_depth(GOTREE_BLUES)(d))


def story_weave_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link={"curve": Curve.bezier(), "stroke": "#555", "stroke_width": 1},
            parent_child=combine(
                x={"kind": "distribute", "spacing": 6},
                y={"kind": "align", "alignment": "start"},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 6},
                y={"kind": "distribute", "spacing": 2},
            ),
        ),
        {},
    )
