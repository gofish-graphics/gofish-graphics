"""Equivalent of gofish-gotree/stories/gallery/Dendrogram.stories.tsx."""

from gofish import Curve, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS


# Hidden nodes: only the bracket links show.
def node(d):
    if d["height"] == 0:
        return rect(w=1, h=1, fill="transparent", stroke_width=0)
    return rect(h=1, fill="transparent", stroke_width=0)


def story_dendrogram():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link={"curve": Curve.orthogonal(), "stroke": "#555555", "stroke_width": 3},
            parent_child=combine(
                x={"kind": "nest", "pad": 0},
                y={"kind": "distribute", "spacing": 280},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 20},
                y={"kind": "align", "alignment": "end"},
            ),
        ),
        {},
    )
