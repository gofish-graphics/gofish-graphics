"""Equivalent of gofish-gotree/stories/gallery/ElasticHierarchy.stories.tsx."""

from gofish import Curve, circle, rect
from gofish.gotree import combine, per_depth, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


def node(d):
    fill = by_depth(GOTREE_BLUES)(d)
    if d["depth"] == 0 or (d["depth"] == 1 and d["height"] == 0):
        return circle(r=14, fill=fill, stroke="white", stroke_width=2)
    if d["depth"] == 1:
        return rect(fill=fill)
    return rect(w=30, h=46, fill=fill, stroke="white", stroke_width=2)


def parent_child(depth):
    if depth == 0:
        return combine(
            x={"kind": "align", "alignment": "middle"},
            y={"kind": "distribute", "spacing": 60},
        )
    return combine(
        x={"kind": "nest", "pad": 11},
        y={"kind": "nest", "pad": 11},
    )


def sibling(depth):
    if depth == 0:
        return combine(
            x={"kind": "distribute", "spacing": 4, "order": "reverse"},
            y={"kind": "align", "alignment": "middle"},
        )
    return combine(
        x={"kind": "align", "alignment": "middle"},
        y={"kind": "distribute", "spacing": 8},
    )


def story_elastic_hierarchy():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link={"curve": Curve.linear(), "stroke": "#606060", "stroke_width": 2},
            parent_child=per_depth(parent_child),
            sibling=per_depth(sibling),
        ),
        {},
    )
