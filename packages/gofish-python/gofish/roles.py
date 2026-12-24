"""
The built-in role units, ``Tone`` and ``TextStyle``, whose values name a job
instead of a look (``Tone("muted")``, ``TextStyle("title")``). They are
ordinary units, declared with ``Unit``. Mirrors JS ``ast/roles.ts``.
"""

from .ast import Unit
from .domain import discrete
from .trait import ordered

__all__ = ["Tone", "TextStyle"]

#: The tones of a figure: ``ink``, ``muted``, ``accent``, ``background``.
Tone = Unit("tone", domain=discrete(["ink", "muted", "accent", "background"]))

#: The text styles of a figure, smallest to largest.
TextStyle = Unit(
    "textStyle",
    domain=discrete(
        [
            "caption",
            "label",
            "dataLabel",
            "fieldTitle",
            "body",
            "legendTitle",
            "subtitle",
            "title",
        ]
    ),
    traits=[ordered()],
)
