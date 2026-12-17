"""Equivalent of gofish-gotree/stories/gallery/Cheops.stories.tsx."""

from gofish import datum, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth

ROW_H = 150


# TODO: needs a triangle mark for cheops; rects stand in for the triangles.
def node(d):
    style = {
        "fill": by_depth(GOTREE_BLUES)(d),
        "stroke": "white",
        "stroke_width": 1,
    }
    if d["height"] == 0:
        return rect(w=datum(d["data"]["value"]), h=ROW_H, **style)
    return rect(h=ROW_H, **style)


def story_cheops():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "nest", "pad": 0},
                y={"kind": "distribute", "spacing": 2},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": -8},
                y={"kind": "align", "alignment": "start"},
            ),
        ),
        {"w": 800},
    )
