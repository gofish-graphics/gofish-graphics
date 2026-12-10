"""Equivalent of CoordSolids.stories.tsx — Forward Syntax/Coord Solids."""

from gofish import chart, polygon, Coord
from python_stories.bird_data import WORLD_110M


def _land():
    return polygon(points="ring", fill="#e4dcc8", stroke="#1a1a1a", stroke_width=0.8)


def story_lemon():
    return (
        chart(
            WORLD_110M,
            coord=Coord.geo("lemon", spin=20, tilt=18),
            grid=True,
            w=420,
            h=420,
        ).mark(_land()),
        {},
    )


def story_hot_dog():
    return (
        chart(
            WORLD_110M,
            coord=Coord.geo("hotDog", axis=(90, 0), spin=110, tilt=12, roll=-90),
            grid=True,
            w=420,
            h=420,
        ).mark(_land()),
        {},
    )


def story_egg():
    return (
        chart(
            WORLD_110M,
            coord=Coord.geo("egg", spin=10, tilt=25, roll=-12),
            grid=True,
            w=420,
            h=420,
        ).mark(_land()),
        {},
    )
