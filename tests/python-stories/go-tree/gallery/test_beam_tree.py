"""Equivalent of gofish-gotree/stories/gallery/BeamTree.stories.tsx."""

from gofish import rect
from gofish.gotree import alternate, combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


def node(d):
    fill = by_depth(GOTREE_BLUES)(d)
    if d["depth"] == 0:
        return rect(h=60, fill=fill)
    if d["depth"] == 1:
        if d["height"] == 0:
            return rect(w=20, h=160, fill=fill)
        return rect(w=20, fill=fill)
    return rect(w=34, h=22, fill=fill, stroke="white", stroke_width=1.5)


PARENT_CHILD = alternate(
    [
        combine(
            x={"kind": "nest", "pad": 16},
            y={"kind": "align", "alignment": "middle"},
        ),
        combine(
            x={"kind": "align", "alignment": "middle"},
            y={"kind": "nest", "pad": 16},
        ),
    ]
)
SIBLING = alternate(
    [
        combine(
            x={"kind": "distribute", "spacing": 20},
            y={"kind": "align", "alignment": "middle"},
        ),
        combine(
            x={"kind": "align", "alignment": "middle"},
            y={"kind": "distribute", "spacing": 14},
        ),
    ]
)


def story_beam_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=PARENT_CHILD,
            sibling=SIBLING,
        ),
        {},
    )
