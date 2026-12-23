"""Equivalent of gofish-gotree/stories/gallery/TreemapSlice.stories.tsx."""

from gofish import datum, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth

LEAF_H = 100
PAD_Y = 10


# A childless child of the root is as tall as a grandchild plus its parent's
# padding, so the root's children line up.
def node(d):
    style = {
        "fill": by_depth(GOTREE_BLUES)(d),
        "stroke": "white",
        "stroke_width": 1,
    }
    if d["height"] > 0:
        return rect(**style)
    h = LEAF_H + 2 * PAD_Y if d["depth"] == 1 else LEAF_H
    return rect(w=datum(d["data"]["value"]), h=h, **style)


def story_treemap_slice():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "nest", "pad": 6},
                y={"kind": "nest", "pad": PAD_Y},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 10},
                y={"kind": "align", "alignment": "middle"},
            ),
        ),
        {"w": 800},
    )
