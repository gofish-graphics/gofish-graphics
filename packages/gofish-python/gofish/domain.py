"""
The ``Domain`` family: what a unit's values are, a unit definition's
``domain``: ``Unit(domain=Domain.discrete(["low", "mid", "high"]))``.
A domain says only which values exist. Everything else about them (an
order, a midpoint, a sum) is a trait, listed in the unit's ``traits``.

The package binds this module as ``Domain``, so ``Domain.discrete(levels)``
and ``from gofish.domain import discrete`` reach the same function. A domain
never reaches the wire as itself: ``Unit`` turns it into the trait it
declares, ``HasLevels``. Mirrors JS ``gofish-graphics/domain``.

- ``discrete(levels)``: a finite set of levels. The levels are unordered
  (nominal) unless the unit lists ``Trait.ordered()``.

A chart's ``scales`` entry states a field's domain in the chart
(``scales={"v": {"domain": Domain.extent()}}``), and that crosses the wire
as it is, a plain ``{"kind": "extent", "rounded"?}`` dict:

- ``extent()``: the values the field's marks occupy under the chart that
  states it, on every channel. ``.nice()`` on it rounds them outward.

A domain that is an interval of numbers (``Domain.continuous``) comes later;
a ``scales`` entry states one as a pair, ``"domain": [0, 100]``.
"""

import json
from typing import Any, Dict, List, Sequence

__all__ = ["discrete", "extent"]


class Extent(dict):
    """``Domain.extent()``: the plain dict ``{"kind": "extent"}``, with
    ``.nice()``, which rounds it."""

    def __init__(self) -> None:
        super().__init__(kind="extent")

    def nice(self) -> Dict[str, Any]:
        """The same extent, rounded outward (D3's ``scale.nice()``): to the
        ticks of an axis drawn over it, or to about 10 ticks."""
        return {"kind": "extent", "rounded": True}


def extent() -> Extent:
    """The values a field's marks occupy under the chart whose ``scales``
    entry states it, on every channel, not rounded:
    ``scales={"v": {"domain": Domain.extent()}}``. The chart owns the
    field's scale, as ``"domain": "independent"`` does. ``.nice()`` rounds
    it outward. Mirrors JS ``Domain.extent()``."""
    return Extent()


def discrete(levels: Sequence[Any]) -> Dict[str, Any]:
    """A finite set of levels: the values a column in the unit takes, listed
    in the order to lay them out in, with at least one level and no level
    listed twice. JS ``Domain.discrete`` raises the same messages, with
    code spelled in Python."""
    if not isinstance(levels, (list, tuple)):
        raise TypeError(
            "Domain.discrete: levels must be a list, e.g. "
            f'Domain.discrete(["low", "mid", "high"]), got {levels!r}.'
        )
    if len(levels) == 0:
        raise ValueError(
            "Domain.discrete: levels must list at least one level, e.g. "
            'Domain.discrete(["low", "mid", "high"]).'
        )
    seen: List[Any] = []
    for level in levels:
        if level in seen:
            raise ValueError(
                "Domain.discrete: the level "
                f"{json.dumps(level, ensure_ascii=False)} is listed twice. "
                "Each level is listed once, in its place."
            )
        seen.append(level)
    return {"kind": "discrete", "levels": list(levels)}
