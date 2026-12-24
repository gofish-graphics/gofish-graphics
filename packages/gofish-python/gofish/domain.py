"""
The ``Domain`` family: what a unit's values are, a unit definition's
``domain``: ``Unit(domain=Domain.discrete(["low", "mid", "high"]))``.
A domain says only which values exist. Everything else about them (an
order, a midpoint, a sum) is a trait, listed in the unit's ``traits``.

The package binds this module as ``Domain``, so ``Domain.discrete(levels)``
and ``from gofish.domain import discrete`` reach the same function. A domain
never reaches the wire as itself: ``Unit`` turns it into the trait it
declares, ``HasLevels`` or ``HasEnds``. Mirrors JS ``gofish-graphics/domain``.

- ``discrete(levels)``: a finite set of levels. The levels are unordered
  (nominal) unless the unit lists ``Trait.ordered()``.
- ``continuous(min=None, max=None)``: the numbers between two ends. A value
  outside them is an error, and with both ends an axis over the unit runs from
  one to the other. A column's record takes one too, beside its ``unit``.

A chart's ``scales`` entry states a field's domain in the chart
(``scales={"v": {"domain": Domain.extent()}}``), and that crosses the wire
as it is, a plain ``{"kind": "extent", "rounded"?}`` dict:

- ``extent()``: the values the field's marks occupy under the chart that
  states it, on every channel. ``.nice()`` on it rounds them outward.

A ``scales`` entry states an interval as a pair, ``"domain": [0, 100]``: where
a chart draws the unit from and to, which is not a claim about its values.
"""

import json
import math
from typing import Any, Dict, List, Optional, Sequence, Union

__all__ = ["continuous", "discrete", "extent"]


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


def continuous(
    *,
    min: Optional[Union[int, float]] = None,
    max: Optional[Union[int, float]] = None,
) -> Dict[str, Any]:
    """The numbers from ``min`` to ``max``, both included: the ends of the
    space the unit's values live in. Leave an end out when there is none on
    that side: a length has a ``min`` of 0 and no ``max``. The ends are finite
    numbers, and ``min`` is below ``max``. JS ``Domain.continuous`` raises the
    same messages, with code spelled in Python."""
    if min is None and max is None:
        raise TypeError(
            "Domain.continuous: give at least one end, e.g. "
            "Domain.continuous(min=0). A unit of numbers with no ends needs no "
            "domain."
        )
    ends = {
        name: end for name, end in (("min", min), ("max", max)) if end is not None
    }
    for name, end in ends.items():
        if (
            isinstance(end, bool)
            or not isinstance(end, (int, float))
            or not math.isfinite(end)
        ):
            raise ValueError(
                f"Domain.continuous: {name} must be a finite number, got "
                f"{end!r}. Leave it out when there is no end on that side."
            )
    if min is not None and max is not None and not min < max:
        raise ValueError(
            f"Domain.continuous: min must be below max, got min {min!r} and "
            f"max {max!r}."
        )
    return {"kind": "continuous", **ends}
