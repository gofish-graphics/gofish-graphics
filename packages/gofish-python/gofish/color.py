"""
The ``Color`` family: the color scales of a chart's ``color`` option.

The package binds this module as ``Color``, so ``Color.palette("tableau10")``
and ``from gofish.color import palette`` reach the same function. Each scale
is a plain dict on the wire, tagged by ``_tag``. Mirrors JS
``gofish-graphics/color``.
"""

import math
from typing import Any, List, Optional, Union

__all__ = ["palette", "gradient"]


def palette(values: Any) -> dict:
    """
    Create a palette color configuration.

    Args:
        values: Palette name (e.g. "tableau10") or list of color strings

    Returns:
        Color config dict for use in chart options
    """
    return {"_tag": "palette", "values": values}


def gradient(
    stops: Union[str, List[str]], *, midpoint: Optional[float] = None
) -> dict:
    """
    Create a gradient color configuration.

    Args:
        stops: Color stop(s) - a scheme name or a list of color strings
        midpoint: The value the middle stop sits at. Each side takes the
            same change of color per unit of data, so the side reaching
            farther from the midpoint ends at its end stop and the other
            stops short. Omitted, the stops are spread evenly over the
            domain.

    Returns:
        Color config dict for use in chart options
    """
    if midpoint is None:
        return {"_tag": "gradient", "stops": stops}
    if (
        isinstance(midpoint, bool)
        or not isinstance(midpoint, (int, float))
        or not math.isfinite(midpoint)
    ):
        raise ValueError(
            f"Color.gradient: midpoint must be a finite number, got {midpoint!r}."
        )
    return {"_tag": "gradient", "stops": stops, "midpoint": midpoint}
