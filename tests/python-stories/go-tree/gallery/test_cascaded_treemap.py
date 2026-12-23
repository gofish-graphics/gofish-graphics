"""Equivalent of gofish-gotree/stories/gallery/CascadedTreemap.stories.tsx."""

from gofish import datum, rect
from gofish.gotree import alternate, combine, tree
from python_stories.gotree_data import FLARE_VIS, by_depth

CASCADE_BLUES = ["#4a5784", "#7489ab", "#9eb8d4"]
LEAF_H = 80
P = 14  # parent -> subtree pad
G = 14  # sibling spacing
# Every child of the root is one column as tall as four leaves (the most any
# child holds), and its own children sit centered in it.
COL_H = 4 * LEAF_H + 3 * G + 2 * P


def node(d):
    size = {}
    if d["depth"] == 1:
        size["h"] = COL_H
    elif d["height"] == 0:
        size["h"] = LEAF_H
    if d["height"] == 0:
        size["w"] = datum(d["data"]["value"])
    return rect(**size, fill=by_depth(CASCADE_BLUES)(d), stroke="white", stroke_width=1)


DICE = combine(
    x={"kind": "distribute", "spacing": G},
    y={"kind": "align", "alignment": "middle"},
)
SLICE = combine(
    x={"kind": "align", "alignment": "middle"},
    y={"kind": "distribute", "spacing": G},
)


def story_cascaded_treemap():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "nest", "pad": P},
                y={"kind": "nest", "pad": P},
            ),
            sibling=alternate([DICE, SLICE]),
        ),
        {"w": 800},
    )
