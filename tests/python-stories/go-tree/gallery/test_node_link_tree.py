"""Equivalent of gofish-gotree/stories/gallery/NodeLinkTree.stories.tsx."""

from gofish import Curve, circle
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


def node(d):
    return circle(r=6, fill=by_depth(GOTREE_BLUES)(d))


def story_node_link_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link={"curve": Curve.linear(), "stroke": "#555", "stroke_width": 1},
            parent_child=combine(
                x={"kind": "align", "alignment": "middle"},
                y={"kind": "distribute", "spacing": 260},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 10},
                y={"kind": "align", "alignment": "start"},
            ),
        ),
        {},
    )
