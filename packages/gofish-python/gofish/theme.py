"""
The built-in themes: plain ``scales`` records a chart spreads into its own,
``chart(d, scales={**Theme.dark, "species": {...}})``. There is no ``theme``
option. A render with no ``scales`` draws in ``light``. Mirrors JS
``ast/theme.ts``; the package binds this module as ``Theme``.
"""

from .color import palette

__all__ = ["light", "dark"]

#: The light theme, the default.
light = {
    "tone": {
        "color": palette(
            {"ink": "black", "muted": "gray", "accent": "#4190c5", "paper": "white"}
        )
    }
}

#: The dark theme: light ink and guides on a near-black page.
dark = {
    "tone": {
        "color": palette(
            {
                "ink": "#c9c9d3",
                "muted": "#8a8a99",
                "accent": "#ffac8a",
                "paper": "#16161d",
            }
        )
    }
}
