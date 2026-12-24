"""
The ``Color`` family: the color scales of a chart's ``color`` option.

The package binds this module as ``Color``, so ``Color.palette("tableau10")``
and ``from gofish.color import palette`` reach the same function. Each scale
is a plain dict on the wire, tagged by ``_tag``. Mirrors JS
``gofish-graphics/color``.
"""

from typing import Any, List, Union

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


def gradient(stops: Union[str, List[str]], *removed: Any, **options: Any) -> dict:
    """
    Create a gradient color configuration.

    Args:
        stops: Color stop(s) - a scheme name or a list of color strings

    Where a field diverges from a value is a fact about the field, so it is
    stated on its type, not here:
    ``typed(rows, values={"anomaly": Unit(traits=[Trait.diverging(0)])})``. A gradient
    over the field then puts its middle stop there. JS ``Color.gradient``.

    Returns:
        Color config dict for use in chart options
    """
    if removed or options:
        given = removed[0] if removed else options
        raise TypeError(
            f"Color.gradient takes only its stops; it was given {given!r}. "
            "A field's midpoint is stated on its type: chart(typed(data, values="
            '{"anomaly": Unit(traits=[Trait.diverging(0)])}), scales='
            '{"anomaly": {"color": Color.gradient([...])}}).'
        )
    return {"_tag": "gradient", "stops": stops}
