"""Equivalent of gofish-gotree/stories/gallery/Iptp.stories.tsx."""

from gofish import rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


def node(d):
    return rect(w=16, h=64, fill=by_depth(GOTREE_BLUES)(d))


def story_iptp():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "distribute", "spacing": 1},
                y={"kind": "distribute", "spacing": 2},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 1},
                y={"kind": "align", "alignment": "start"},
            ),
        ),
        {},
    )
