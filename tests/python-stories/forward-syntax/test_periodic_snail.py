"""Equivalent of PeriodicSnail.stories.tsx — Forward Syntax/Periodic Snail."""

from gofish import chart, field, rect, table, Binning, Color, Coord

# fmt: off
_SYMBOLS = [
    "H", "He", "Li", "Be", "B", "C", "N", "O", "F", "Ne",
    "Na", "Mg", "Al", "Si", "P", "S", "Cl", "Ar", "K", "Ca",
    "Sc", "Ti", "V", "Cr", "Mn", "Fe", "Co", "Ni", "Cu", "Zn",
    "Ga", "Ge", "As", "Se", "Br", "Kr", "Rb", "Sr", "Y", "Zr",
    "Nb", "Mo", "Tc", "Ru", "Rh", "Pd", "Ag", "Cd", "In", "Sn",
    "Sb", "Te", "I", "Xe", "Cs", "Ba", "La", "Ce", "Pr", "Nd",
    "Pm", "Sm", "Eu", "Gd", "Tb", "Dy", "Ho", "Er", "Tm", "Yb",
    "Lu", "Hf", "Ta", "W", "Re", "Os", "Ir", "Pt", "Au", "Hg",
    "Tl", "Pb", "Bi", "Po", "At", "Rn", "Fr", "Ra", "Ac", "Th",
    "Pa", "U", "Np", "Pu", "Am", "Cm", "Bk", "Cf", "Es", "Fm",
    "Md", "No", "Lr", "Rf", "Db", "Sg", "Bh", "Hs", "Mt", "Ds",
    "Rg", "Cn", "Nh", "Fl", "Mc", "Lv", "Ts", "Og",
]
# fmt: on


def _left_step_table():
    """The left-step table: row n + l, and in each row the f, d, p and s
    blocks from left to right, 14, 10, 6 and 2 columns wide. Elements fill
    the subshells in Madelung order, which within a row is f, d, p, s."""
    blocks = ["s", "p", "d", "f"]
    first_col = {"f": 1, "d": 15, "p": 25, "s": 31}
    rows = []
    z = 1
    row = 1
    while z <= len(_SYMBOLS):
        for l in range(3, -1, -1):
            if row - l < l + 1:
                continue  # no such subshell: n must exceed l
            block = blocks[l]
            k = 0
            while k < 4 * l + 2 and z <= len(_SYMBOLS):
                rows.append(
                    {
                        "z": z,
                        "symbol": _SYMBOLS[z - 1],
                        "block": block,
                        "row": row,
                        "col": first_col[block] + k,
                    }
                )
                k += 1
                z += 1
        row += 1
    return rows


_BLOCKS = Color.palette(
    {"s": "#f4a6a6", "p": "#f7d58b", "d": "#9ccbe8", "f": "#b8dca0"}
)


def _grid():
    return table(
        by={
            "x": field("col").bin(Binning.step(1)),
            "y": field("row").bin(Binning.step(1)),
        }
    )


# `field("block")`, not the bare "block": the table makes a cell for every
# column and row, and over a cell with no element a bare string cannot be
# told from a color name.
def _cell():
    return rect(fill=field("block"), stroke="white").label(
        "symbol", placement="center", font={"size": 9}
    )


def story_flat():
    return (
        chart(
            _left_step_table(),
            scales={"discrete": {"color": _BLOCKS}},
            axes=False,
            w=800,
            h=240,
        )
        .flow(_grid())
        .mark(_cell()),
        {},
    )


def story_spiral():
    return (
        chart(
            _left_step_table(),
            coord=Coord.spiral(pitch=1),
            scales={"discrete": {"color": _BLOCKS}},
            axes=False,
            w=600,
            h=600,
        )
        .flow(_grid())
        .mark(_cell()),
        {},
    )


def story_race_track():
    return (
        chart(
            _left_step_table(),
            coord=Coord.along(rect(w=480, h=160, rx=80), width=120),
            scales={"discrete": {"color": _BLOCKS}},
            axes=False,
            w=760,
            h=440,
        )
        .flow(_grid())
        .mark(_cell()),
        {},
    )
