"""Equivalent of gofish-gotree/stories/gallery/RadialPhylogeneticTree.stories.tsx."""

from gofish import Coord, Curve, circle, fr
from gofish.gotree import combine, tree
from python_stories.gotree_data import FLARE_VIS


def story_radial_phylogenetic_tree():
    return (
        tree(
            FLARE_VIS,
            node=lambda d: circle(r=0),
            link={"curve": Curve.linear(), "stroke": "#5f5f5f", "stroke_width": 1.1},
            parent_child=combine(
                x="nest",
                y={"kind": "distribute", "spacing": fr(1)},
            ),
            sibling=combine(
                x={"kind": "distribute", "spacing": fr(1)},
                y={"kind": "align", "alignment": "start"},
            ),
            coord=Coord.clock(),
        ),
        {"w": 500, "h": 500},
    )
