---
order: 20
---

# Coord.clock

A polar coordinate system oriented like a clock face. 0° is at 12 o'clock (top) and angles increase clockwise. Ideal for pie charts, donut charts, and radial visualizations.

::: gofish example:pie-chart hidden
:::

```python
from gofish import chart, stack, spread, rect, percent, Coord

chart(seafood, coord=Coord.clock()) \
    .flow(stack(by="species", dir="x")) \
    .mark(rect(w="count", fill="species")) \
    .render(w=400, h=300)
```

## Signature

```python
Coord.clock(
    *,
    inner_radius: float | LengthValue | None = None,
    central_angle: float | None = None,
    baseline_angle: float | None = None,
    direction: int | None = None,
    center: tuple[float, float] | None = None,
) -> Coord
```

## Parameters

::: gofish-ref clock
:::

`Coord.clock()` is the [`Coord.polar()`](/python/api/coords/polar) transform and accepts the same
options — `inner_radius`, `central_angle`, `baseline_angle`, `direction`, `center`.
Only the `baseline_angle` and `direction` defaults differ: 0° at 12 o'clock,
clockwise. See
[polar's Parameters](/python/api/coords/polar#parameters). As in polar, the number 0
on the angular axis always sits at `baseline_angle`.

## Usage

Pass the coordinate transform to [`chart`](/python/api/core/chart) via the
`coord` keyword:

```python
chart(data, coord=Coord.clock()) \
    .flow(...) \
    .mark(...) \
    .render(w=400, h=300)
```

## Coordinate Mapping

| Cartesian | Clock                               |
| --------- | ----------------------------------- |
| x         | angle (theta), 0° at top, clockwise |
| y         | radius from center                  |

## Examples

```python
import math

# Pie chart
chart(data, coord=Coord.clock()) \
    .flow(stack(by="category", dir="x")) \
    .mark(rect(w="value", fill="category"))

# Donut chart (hollow center via inner radius)
chart(data, coord=Coord.clock(inner_radius=percent(60))) \
    .flow(stack(by="category", dir="x")) \
    .mark(rect(w="value", fill="category"))

# Rose chart (radial bar chart)
chart(data, coord=Coord.clock()) \
    .flow(spread(by="month", dir="x", spacing=0)) \
    .mark(rect(w=(math.pi * 2) / 12, em_x=True, h="value"))
```

## See Also

- [polar](/python/api/coords/polar) — The same transform with 0° at right, going counter-clockwise
