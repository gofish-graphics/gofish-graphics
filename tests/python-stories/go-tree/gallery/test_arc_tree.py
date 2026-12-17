"""Equivalent of gofish-gotree/stories/gallery/ArcTree.stories.tsx."""

from gofish import Curve, circle
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


# Sizes chosen for flare-vis: 47 nodes on one 940 px line.
def node(d):
    return circle(r=6, fill=by_depth(GOTREE_BLUES)(d))


def story_arc_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link={"curve": Curve.arc(), "stroke": "#555555", "stroke_width": 2},
            parent_child=combine(
                x={"kind": "distribute", "spacing": 8},
                y={"kind": "align", "alignment": "middle"},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 8},
                y={"kind": "align", "alignment": "middle"},
            ),
        ),
        {},
    )
