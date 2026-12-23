"""Equivalent of gofish-gotree/stories/gallery/IndentedTree.stories.tsx."""

from gofish import datum, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth

LEVELS = 3  # flare-vis: root + 2 levels


# A column's width is one unit and its height its reverse depth, both as
# weights that the layout fits to the render size.
def node(d):
    return rect(
        w=datum(1),
        h=datum(LEVELS - d["depth"]),
        fill=by_depth(GOTREE_BLUES)(d),
        stroke="white",
        stroke_width=1,
    )


LAYOUT = combine(
    x={"kind": "distribute", "spacing": 0},
    y={"kind": "align", "alignment": "start"},
)


def story_indented_tree():
    return (
        tree(FLARE_VIS, node=node, link="none", parent_child=LAYOUT, sibling=LAYOUT),
        {"w": 800, "h": 160},
    )
