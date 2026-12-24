"""Equivalent of gofish-gotree/stories/gallery/BarcodeTree.stories.tsx."""

from gofish import datum, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, by_depth

GRAYS = ["#070707", "#4d4e50", "#929598"]
LEVELS = 3  # flare-vis: root + 2 levels


def node(d):
    if d["height"] == 0:
        return rect(w=datum(LEVELS - d["depth"]), h=40, fill=by_depth(GRAYS)(d))
    return rect(w=datum(LEVELS - d["depth"]), fill=by_depth(GRAYS)(d))


def story_barcode_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "distribute", "spacing": 4},
                y={"kind": "nest", "pad": 0},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 4},
                y={"kind": "align", "alignment": "middle"},
            ),
        ),
        {"w": 800},
    )
