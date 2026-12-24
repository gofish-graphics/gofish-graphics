"""Equivalent of Circos.stories.tsx — Forward Syntax/Circos.

A Circos plot of a small synthetic genome under ``Coord.clock()``: the
sectors, the rings inside them, and a tick scale on each sector.
"""

import math

from gofish import (
    Color,
    percent,
    Coord,
    chart,
    join,
    rect,
    spread,
    stack,
    typed,
)


def _round(x):
    """JS ``Math.round``: halves round up."""
    return math.floor(x + 0.5)


def _random(seed):
    """The story's small deterministic random source."""
    state = [seed]

    def next_value():
        state[0] = (state[0] * 1664525 + 1013904223) % 4294967296
        return state[0] / 4294967296

    return next_value


CHROMOSOMES = [
    {"chrom": "chr1", "length": 248},
    {"chrom": "chr2", "length": 242},
    {"chrom": "chr3", "length": 198},
    {"chrom": "chr4", "length": 190},
    {"chrom": "chr5", "length": 181},
    {"chrom": "chr6", "length": 171},
    {"chrom": "chr7", "length": 159},
    {"chrom": "chr8", "length": 145},
]


def _bands():
    out = []
    stains = ["gneg", "gpos25", "gneg", "gpos75", "gneg", "gpos50"]
    for c, row in enumerate(CHROMOSOMES):
        chrom, length = row["chrom"], row["length"]
        nxt = _random(11 + c)
        centromere = _round(length * (0.35 + 0.1 * nxt()))
        start, i = 0, 0
        while start < length:
            end = min(length, start + 6 + _round(14 * nxt()))
            stain = (
                "acen"
                if start <= centromere < end
                else stains[(i + c) % len(stains)]
            )
            out.append({"chrom": chrom, "start": start, "size": end - start, "stain": stain})
            start = end
            i += 1
    return out


def _bins():
    """Two measurements in 5 Mb bins that tile each chromosome: a ``value``
    that swells smoothly along it, for the bars, and a ``density`` that
    swells on a longer period, for the heat map."""
    out = []
    for c, row in enumerate(CHROMOSOMES):
        chrom, length = row["chrom"], row["length"]
        nxt = _random(101 + c)
        nxt_density = _random(201 + c)
        for start in range(0, length, 5):
            out.append(
                {
                    "chrom": chrom,
                    "start": start,
                    "size": min(length, start + 5) - start,
                    "value": _round(
                        100 * (0.5 + 0.3 * math.sin(start / 17 + c) + 0.2 * nxt())
                    )
                    / 100,
                    "density": _round(
                        100
                        * (0.5 + 0.4 * math.cos(start / 31 + 2 * c) + 0.1 * nxt_density())
                    )
                    / 100,
                }
            )
    return out


BANDS = _bands()
BINS = _bins()

VALUES = {"length": "Mb", "size": "Mb"}

CHROMS = Color.palette(
    {
        "chr1": "#e15759",
        "chr2": "#f28e2b",
        "chr3": "#edc948",
        "chr4": "#59a14f",
        "chr5": "#76b7b2",
        "chr6": "#4e79a7",
        "chr7": "#b07aa1",
        "chr8": "#9c755f",
    }
)
STAINS = Color.palette(
    {
        "gneg": "#f4f4f4",
        "gpos25": "#c8c8c8",
        "gpos50": "#969696",
        "gpos75": "#5a5a5a",
        "acen": "#d1495b",
    }
)
HEAT = Color.gradient(["#fff5eb", "#fd8d3c", "#7f2704"])


def story_sectors():
    return (
        chart(
            CHROMOSOMES,
            coord=Coord.clock(inner_radius=percent(60)),
            scales={"discrete": {"color": CHROMS}},
            axes=False,
            legend=False,
            w=520,
            h=520,
        )
        .flow(spread(by="chrom", dir="theta", spacing=0.02))
        .mark(rect(w="length", h=14, fill="chrom").label("chrom", placement="outset")),
        {},
    )


def _tiles():
    return stack(by="start", dir="theta")


# A ring of scattered dots waits on a rule for pixel-sized dots on an
# angle: today a dot's pixel size is read in the clock's units (radians),
# which squashes the sectors.


def _heat_ring():
    return (
        chart(scales={"density": {"color": HEAT}})
        .flow(join(BINS, on="chrom"), _tiles())
        .mark(rect(w="size", h=10, fill="density"))
    )


def _bar_ring():
    return (
        chart()
        .flow(join(BINS, on="chrom"), _tiles())
        .mark(rect(w="size", h="value", fill="#4a6fa5"))
    )


def _ideogram(axes=None):
    opts = {} if axes is None else {"axes": axes}
    return (
        chart(scales={"discrete": {"color": STAINS}}, **opts)
        .flow(join(BANDS, on="chrom"), _tiles())
        .mark(rect(w="size", h=12, fill="stain"))
    )


def _sector(rings):
    return spread(rings, dir="r", spacing=4, w="length")


def _genome():
    return chart(
        typed(CHROMOSOMES, values=VALUES),
        coord=Coord.clock(inner_radius=percent(35)),
        axes=False,
        legend=False,
        w=560,
        h=560,
    ).flow(spread(by="chrom", dir="theta", spacing=0.02))


def story_rings():
    return (
        _genome().mark(_sector([_heat_ring(), _bar_ring(), _ideogram()])),
        {},
    )


def story_circos():
    return (
        _genome().mark(
            _sector(
                [
                    _heat_ring(),
                    _bar_ring(),
                    _ideogram({"theta": {"at": "end"}}),
                ]
            )
        ),
        {},
    )
