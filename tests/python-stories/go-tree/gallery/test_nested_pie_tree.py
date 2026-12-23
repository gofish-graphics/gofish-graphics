"""Equivalent of gofish-gotree/stories/gallery/NestedPieTree.stories.tsx."""

import math

from gofish import Coord, datum, rect
from gofish.gotree import alternate, combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


def total(n):
    children = n.get("children")
    return sum(total(c) for c in children) if children else n["value"]


SLICE = combine(
    x={"kind": "distribute", "spacing": 0},
    y={"kind": "align", "alignment": "start"},
)
DICE = combine(
    x={"kind": "align", "alignment": "middle"},
    y={"kind": "distribute", "spacing": 4},
)


# The root's children are sliced, theirs diced, and so on (`alternate` below),
# so a node at an odd depth sits in a slice and one at an even depth in a dice.
def node(d):
    style = {
        "fill": by_depth(GOTREE_BLUES)(d),
        "stroke": "white",
        "stroke_width": 1.5,
    }
    if d["depth"] == 0:
        return rect(**style)
    value = datum(total(d["data"]))
    if d["depth"] % 2 == 1:
        return rect(w=value, **style)
    return rect(h=value, **style)


def story_nested_pie_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "nest", "pad": 0},
                y={"kind": "nest", "pad": 0},
            ),
            sibling=alternate([SLICE, DICE]),
            coord=Coord.polar(baseline_angle=math.pi / 2),
        ),
        {"w": 520, "h": 520},
    )
