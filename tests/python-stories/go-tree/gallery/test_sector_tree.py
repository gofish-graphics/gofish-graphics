"""Equivalent of gofish-gotree/stories/gallery/SectorTree.stories.tsx."""

from gofish import Coord, datum, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth

LEVELS = 3  # flare-vis: root + 2 levels


# Thin arc: the angular extent is the reverse depth, the radial extent one unit.
def node(d):
    return rect(
        w=datum(LEVELS - d["depth"]),
        h=datum(1),
        fill=by_depth(GOTREE_BLUES)(d),
        stroke="white",
        stroke_width=1,
    )


def story_sector_tree():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "align", "alignment": "middle"},
                y={"kind": "distribute", "spacing": 0, "order": "reverse"},
            ),
            sibling=combine(
                x={"kind": "align", "alignment": "middle"},
                y={"kind": "distribute", "spacing": 0},
            ),
            coord=Coord.clock(),
        ),
        {"w": 540, "h": 540},
    )
