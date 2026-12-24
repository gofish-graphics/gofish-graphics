"""Equivalent of gofish-gotree/stories/gallery/GardenLayout.stories.tsx."""

from gofish import Curve, circle
from gofish.gotree import combine, per_depth, tree
from python_stories.gotree_data import FLARE_VIS

# ColorBrewer Paired, one color per class.
CLASS_COLORS = {
    "O": "#a6cee3",
    "B": "#1f78b4",
    "C": "#b2df8a",
    "D": "#33a02c",
    "E": "#fb9a99",
    "F": "#e31a1c",
    "G": "#fdbf6f",
    "H": "#ff7f00",
    "I": "#cab2d6",
    "J": "#6a3d9a",
}


def node(d):
    return circle(r=7, fill=CLASS_COLORS[d["data"]["class"]])


def link(source, _target):
    return {
        "curve": Curve.linear() if source["depth"] == 0 else Curve.orthogonal(),
        "stroke": "#606060",
        "stroke_width": 1,
    }


def parent_child(depth):
    if depth == 0:
        return combine(
            x={"kind": "distribute", "spacing": 4},
            y={"kind": "align", "alignment": "start"},
        )
    return combine(
        x={"kind": "align", "alignment": "middle"},
        y={"kind": "distribute", "spacing": 22},
    )


def sibling(depth):
    return combine(
        x={"kind": "distribute", "spacing": 4},
        y={"kind": "align", "alignment": "start" if depth == 0 else "middle"},
    )


def story_garden_layout():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link=link,
            parent_child=per_depth(parent_child),
            sibling=per_depth(sibling),
        ),
        {},
    )
