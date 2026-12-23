"""Equivalent of gofish-gotree/stories/PetalTree.stories.tsx."""

from gofish import Coord, Shape, Spacing, circle, enclose, fr, layer, ref, spread
from python_stories.gotree_data import FLARE_VIS, GOTREE_BLUES

DARK, MIDDLE, LIGHT = GOTREE_BLUES

# Each child of the root with the names of its leaves: a child with no
# children is its own leaf.
PETALS = [
    [f"leaf-{i}-{j}" for j, _ in enumerate(child.get("children") or [child])]
    for i, child in enumerate(FLARE_VIS["children"])
]


def leaf(name):
    return circle(r=8, fill=DARK, stroke="white", stroke_width=1.5).name(name)


def petal(names):
    return enclose(
        [ref(name) for name in names],
        shape=Shape.oval(),
        padding=5,
        fill=MIDDLE if len(names) > 1 else LIGHT,
    ).z_order(-1)


def story_petal_tree():
    return (
        layer(
            [
                layer(
                    [
                        # Twice the gap between petals as inside one.
                        spread(
                            [
                                spread(
                                    [leaf(name) for name in names],
                                    dir="theta",
                                    spacing=Spacing.pitch(fr(1), at="middle"),
                                )
                                for names in PETALS
                            ],
                            dir="theta",
                            spacing=fr(2),
                            y=180,
                        )
                    ],
                    coord=Coord.clock(),
                    w=420,
                    h=420,
                )
            ]
        ).relate(lambda **_: [petal(names) for names in PETALS]),
        {"w": 420, "h": 420},
    )
