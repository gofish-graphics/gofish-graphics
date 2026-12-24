"""
The built-in themes: plain ``scales`` records a chart spreads into its own,
``chart(d, scales={**Theme.dark, "species": {...}})``. There is no ``theme``
option. A render with no ``scales`` draws in ``light``. Mirrors JS
``ast/theme.ts``; the package binds this module as ``Theme``.
"""

from .ast import em
from .color import gradient, palette
from .font import styles

# The text styles, in em of one base size, so a base size rescales them all.
_text_style = {
    "font": styles(
        {
            "base": {"size": 12, "family": "system-ui, sans-serif"},
            "caption": {"size": em(10 / 12)},
            "label": {"size": em(11 / 12)},
            "dataLabel": {"size": em(11 / 12), "family": "source-sans-pro, sans-serif"},
            "fieldTitle": {"size": em(11 / 12), "weight": 600},
            "body": {"size": em(1)},
            "legendTitle": {"size": em(14 / 12), "weight": 600},
            "subtitle": {"size": em(14 / 12)},
            "title": {"size": em(1.5), "weight": 600},
        }
    )
}

# The categorical colors, which color every field that is not numbers and
# states no color of its own.
_discrete = {
    "color": palette(["#4190c5", "#f2cf57", "#a181c8", "#ff9666", "#43b780", "#d45e83"])
}

__all__ = ["light", "dark"]

#: The light theme, the default. Numbers draw in the ``blues`` scheme, light
#: to dark, so a high value stands out from the white page.
light = {
    "discrete": _discrete,
    "continuous": {"color": gradient("blues")},
    "tone": {
        "color": palette(
            {"ink": "black", "muted": "gray", "accent": "#4190c5", "background": "white"}
        )
    },
    "textStyle": _text_style,
}

#: The dark theme: light ink and guides on a near-black page. Numbers draw
#: in the stops of the ``blues`` scheme run the other way, dark to light, so
#: a high value stands out from the dark page.
dark = {
    "discrete": _discrete,
    "continuous": {
        "color": gradient(["#08306b", "#3182bd", "#9ecae1", "#deebf7", "#f7fbff"])
    },
    "tone": {
        "color": palette(
            {
                "ink": "#c9c9d3",
                "muted": "#8a8a99",
                "accent": "#ffac8a",
                "background": "#16161d",
            }
        )
    },
    "textStyle": _text_style,
}
