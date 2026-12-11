---
title: Pattern
---

# Pattern

The `Pattern` family holds the patterns GoFish knows. A pattern is a paint: a
value of the `fill` and `stroke` options of every mark that has them, beside a
color, and a value a [`Color.palette`](/python/api/color/palette) may hold. It
repeats a picture, the unit, across the shape it paints. The shape stays the
same mark, so its effect, tooltip and labels work as they do with a color.

```python
from gofish import Color, Pattern, chart, rect, spread, stack

rows = [
    {"lake": "Erie", "kind": "wild", "count": 30},
    {"lake": "Erie", "kind": "farmed", "count": 20},
    {"lake": "Huron", "kind": "wild", "count": 45},
    {"lake": "Huron", "kind": "farmed", "count": 35},
]

(
    chart(
        rows,
        w=240,
        h=200,
        scales={"discrete": {"color": Color.palette({"wild": Pattern.lines, "farmed": Pattern.dots(r=1.5)})}},
    )
    .flow(spread(by="lake", dir="x"), stack(by="kind", dir="y"))
    .mark(rect(h="count", fill="kind", stroke="black", stroke_width=1))
    .render()
)
```

## Signature

```python
Pattern.repeat(unit, spacing=None, angle=None, background=None, anchor=None)
Pattern.lines  # or Pattern.lines(angle=None, gap=None, width=None, color=None, background=None, anchor=None)
Pattern.cross  # or Pattern.cross(angle=None, gap=None, width=None, color=None, background=None, anchor=None)
Pattern.dots  # or Pattern.dots(gap=None, r=None, color=None, background=None, anchor=None)
Pattern.solid  # or Pattern.solid(color=None, background=None, anchor=None)
```

`Pattern.repeat` repeats any mark but text, which is an error in a unit
until the display list measures text
([#1437](https://github.com/gofish-graphics/gofish-graphics/issues/1437)). `lines`, `cross`, `dots` and `solid` are
named cases of it, and have no required option, so each is a pattern as it is,
and calling it sets options. A pattern is a plain dict,
`{"kind": ..., **params}`, for example `{"kind": "lines", "gap": 4}`. The unit
of `Pattern.repeat` crosses as its mark's IR.

A pattern's `color` and `background` may be a field name. It is read from the
rows of the mark the pattern paints and mapped through the color scale, as the
mark's own `fill` is. A pattern in a palette is built with no rows, so there a
field name does not read a field.

The unit is laid out once. Its ink, strokes included, plus its `spacing`, is
one tile, and the tile repeats with no gap. `angle` turns the tiles
counterclockwise on the screen. A pattern is anchored to the page by default,
so it runs unbroken across neighboring shapes that share it; `anchor="box"`
starts it at the corner of the box each shape draws, inside its `inset`,
instead. A coordinate transform
bends the shape but not the pattern. A label on a patterned shape picks its
color against the pattern's `background`, or against the paper when it has
none.

The family is also a module of its own:

```python
from gofish import Pattern
from gofish.pattern import lines  # the same value as Pattern.lines
```

## Members

| Member                 | What it draws                      |
| ---------------------- | ---------------------------------- |
| `Pattern.repeat(unit)` | Copies of `unit`, in a grid.       |
| `Pattern.lines()`      | Parallel lines.                    |
| `Pattern.cross()`      | Two sets of lines at right angles. |
| `Pattern.dots()`       | Dots in a square grid.             |
| `Pattern.solid()`      | One color over the whole shape.    |

## `Pattern.repeat()`

::: gofish-ref Pattern.repeat
:::

## `Pattern.lines()`

::: gofish-ref Pattern.lines
:::

## `Pattern.cross()`

::: gofish-ref Pattern.cross
:::

## `Pattern.dots()`

::: gofish-ref Pattern.dots
:::

## `Pattern.solid()`

::: gofish-ref Pattern.solid
:::

## See also

Prior work on pattern fills: [textures.js](https://riccardoscalco.it/textures/)
(Riccardo Scalco), [Patternomaly](https://github.com/ashiguruma/patternomaly),
[Highcharts pattern fills](https://www.highcharts.com/docs/chart-design-and-style/pattern-fills),
rough.js [`fillStyle`](https://github.com/rough-stuff/rough/wiki#fillstyle),
[ggpattern](https://coolbutuseless.github.io/package/ggpattern/), and the
discussions in [observablehq/plot#903](https://github.com/observablehq/plot/issues/903)
and [vega/vega#1372](https://github.com/vega/vega/issues/1372).
