"""Non-finite numbers in the IR.

JSON has no ``Infinity``, ``-Infinity`` or ``NaN``. ``json.dumps`` writes them
as bare ``Infinity`` / ``NaN``, which JavaScript's ``JSON.parse`` rejects. So
the IR carries each non-finite float as a tagged object, the way MongoDB
Extended JSON does::

    math.inf   -> {"$numberDouble": "Infinity"}
    -math.inf  -> {"$numberDouble": "-Infinity"}
    math.nan   -> {"$numberDouble": "NaN"}

Mirrors gofish-ir's ``frontend/nonFinite.ts``: the writer encodes the whole
IR document once, at its top (``_json_value`` in ``ast.py``, through which
every document is written), and the JS reader decodes the tags where the JSON
encoding put them (``Serialize.readIR``) before rebuilding the chart. The validator accepts the
tagged infinities wherever a number is expected and rejects a tagged NaN
there.
"""

import math
from typing import Any, Callable

NON_FINITE_KEY = "$numberDouble"


def encode_number(x: float) -> Any:
    """The tagged form of a non-finite float; a finite one is unchanged."""
    if math.isfinite(x):
        return x
    if math.isnan(x):
        return {NON_FINITE_KEY: "NaN"}
    return {NON_FINITE_KEY: "Infinity" if x > 0 else "-Infinity"}


KEEP = object()
"""Returned by a `walk` swap to mean "not this one, look inside"."""


def walk(value: Any, swap: Callable[[Any], Any]) -> Any:
    """Rebuild `value` bottom-up, replacing each part `swap` answers for.

    `swap(v)` returns `KEEP` to leave `v` to the walk, which then looks inside
    a dict, list or tuple; anything else replaces `v` (return `v` itself to
    keep it as a leaf). Returns `value` itself when nothing in it changed and
    shares every unchanged part otherwise; a changed list or tuple keeps its
    type, and a changed dict is a plain dict.

    The walk uses an explicit stack so deeply nested documents do not hit
    Python's recursion limit.
    """
    swapped = swap(value)
    if swapped is not KEEP:
        return swapped
    if isinstance(value, dict):
        root: list = [value, "dict", list(value.keys()), list(value.values()), 0, None]
    elif isinstance(value, (list, tuple)):
        root = [
            value,
            "list" if isinstance(value, list) else "tuple",
            None,
            list(value),
            0,
            None,
        ]
    else:
        return value

    stack = [root]

    def accept(frame: list, original: Any, replacement: Any) -> None:
        if replacement is original:
            return
        if frame[5] is None:
            if frame[1] == "dict":
                frame[5] = dict(frame[0])
            else:
                frame[5] = list(frame[3])
        index = frame[4] - 1
        if frame[1] == "dict":
            frame[5][frame[2][index]] = replacement
        else:
            frame[5][index] = replacement

    while stack:
        frame = stack[-1]
        if frame[4] < len(frame[3]):
            original = frame[3][frame[4]]
            frame[4] += 1
            replacement = swap(original)
            if replacement is not KEEP:
                accept(frame, original, replacement)
            elif isinstance(original, (dict, list, tuple)):
                if isinstance(original, dict):
                    stack.append(
                        [
                            original,
                            "dict",
                            list(original.keys()),
                            list(original.values()),
                            0,
                            None,
                        ]
                    )
                else:
                    stack.append(
                        [
                            original,
                            "list" if isinstance(original, list) else "tuple",
                            None,
                            list(original),
                            0,
                            None,
                        ]
                    )
        else:
            stack.pop()
            frame_value = frame[0]
            if frame[5] is None:
                replacement = frame_value
            elif frame[1] == "tuple":
                replacement = type(frame_value)(frame[5])
            else:
                replacement = frame[5]
            if stack:
                parent = stack[-1]
                accept(parent, frame_value, replacement)
            else:
                return replacement
    return value
