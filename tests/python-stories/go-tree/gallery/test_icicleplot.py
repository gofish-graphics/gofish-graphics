"""Equivalent of gofish-gotree/stories/gallery/IciclePlot.stories.tsx."""

from gofish import datum, rect
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES, by_depth

BAND_HEIGHT = 120  # one depth band


def node(d):
    style = {
        "fill": by_depth(GOTREE_BLUES)(d),
        "stroke": "white",
        "stroke_width": 2,
    }
    if d["height"] == 0:
        return rect(w=datum(d["data"]["value"]), h=BAND_HEIGHT, **style)
    return rect(h=BAND_HEIGHT, **style)


def story_icicle_plot():
    return (
        tree(
            FLARE_VIS,
            node=node,
            link="none",
            parent_child=combine(
                x={"kind": "nest", "pad": 0},
                y={"kind": "distribute", "spacing": 0},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": 0},
                y={"kind": "align", "alignment": "start"},
            ),
        ),
        {"w": 640},
    )
