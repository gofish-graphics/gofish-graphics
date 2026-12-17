"""Equivalent of gofish-gotree/stories/gallery/OrthogonalTree.stories.tsx."""

from gofish import Curve, circle
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


def node(d):
    return circle(r=4, fill=by_depth(GOTREE_BLUES)(d))


def story_orthogonal_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link={"curve": Curve.orthogonal(), "stroke": "#555555", "stroke_width": 1},
            parent_child=combine(
                x={"kind": "distribute", "spacing": 5},
                y={"kind": "distribute", "spacing": 5},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 5},
                y={"kind": "distribute", "spacing": 5},
            ),
        ),
        {},
    )
