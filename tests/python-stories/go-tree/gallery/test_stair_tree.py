"""Equivalent of gofish-gotree/stories/gallery/StairTree.stories.tsx."""

from gofish import rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


# Internal nodes are unsized on y (the nest axis), so the parent box grows to
# wrap its subtree. Sizes chosen for flare-vis: 47 steps of 14 px.
def node(d):
    if d["height"] == 0:
        return rect(w=14, h=14, fill=by_depth(GOTREE_BLUES)(d))
    return rect(w=14, fill=by_depth(GOTREE_BLUES)(d))


def story_stair_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "distribute", "spacing": 0},
                y={"kind": "nest", "pad": 0},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 0},
                y={"kind": "distribute", "spacing": 0},
            ),
        ),
        {},
    )
