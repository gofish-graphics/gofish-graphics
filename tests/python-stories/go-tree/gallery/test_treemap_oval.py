"""Equivalent of gofish-gotree/stories/gallery/TreemapOval.stories.tsx."""

from gofish import datum, ellipse
from gofish.gotree import alternate, combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth


# A leaf is as wide and as tall as its value: the width a weight the layout
# fits to the render width, the height at a scale chosen for flare-vis.
def node(d):
    style = {
        "fill": by_depth(GOTREE_BLUES)(d),
        "stroke": "white",
        "stroke_width": 1.5,
    }
    if d["height"] > 0:
        return ellipse(**style)
    value = d["data"]["value"]
    return ellipse(w=datum(value), h=value * 0.025, **style)


DICE = combine(
    x={"kind": "align", "alignment": "middle"},
    y={"kind": "distribute", "spacing": 0},
)
SLICE = combine(
    x={"kind": "distribute", "spacing": 0, "order": "reverse"},
    y={"kind": "align", "alignment": "middle"},
)


def story_treemap_oval():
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
        ),
        {"w": 800},
    )
