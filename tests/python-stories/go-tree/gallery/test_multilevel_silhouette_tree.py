"""Equivalent of
gofish-gotree/stories/gallery/MultilevelSilhouetteTree.stories.tsx."""

import math

from gofish import (
    Constraint,
    Coord,
    Curve,
    blank,
    circle,
    datum,
    layer,
    normalize,
    rect,
)
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES

FANS = ["heap", "math", "palette", "Strings"]


# `value` is a node's share of the turn: 1 for each of the root's children,
# which the leaves of a wedge divide by their values. A fan's leaf takes 1/3.
def template(child):
    fan = child["name"] in FANS
    leaves = child.get("children") or []
    return {
        **child,
        "fan": fan,
        "value": 1,
        "children": (
            [{**leaf, "fan": fan, "value": 1 / 3} for leaf in leaves]
            if fan
            else normalize(leaves, "value")
        ),
    }


SILHOUETTE = {**FLARE_VIS, "children": [template(c) for c in FLARE_VIS["children"]]}


def node(d):
    cell = {"w": datum(d["data"]["value"]) if d["height"] == 0 else None, "h": datum(1)}
    fill = GOTREE_BLUES[d["depth"]]
    if not d["data"].get("fan"):
        return rect(**cell, fill=fill, stroke="white", stroke_width=3)
    return layer(
        [
            blank(**cell).name("cell"),
            circle(r=12, fill=fill, stroke="white", stroke_width=2).name("dot"),
        ]
    ).relate(lambda cell, dot: [Constraint.align([cell, dot], x="middle", y="middle")])


# A wedge has no link.
def link(source, target):
    if not target["data"].get("fan"):
        return None
    return {"curve": Curve.linear(), "stroke": "#5f5f5f", "stroke_width": 2}


def story_multilevel_silhouette_tree():
    return (
        tree(
            SILHOUETTE,
            node=node,
            link=link,
            parent_child=combine(x="nest", y="distribute"),
            sibling=combine(x="distribute", y={"kind": "align", "alignment": "start"}),
            coord=Coord.polar(baseline_angle=math.pi / 2),
        ),
        {"w": 660, "h": 660},
    )
