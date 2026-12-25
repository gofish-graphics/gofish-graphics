# Coord.ternary

Places points by three shares of a whole in an equilateral triangle: `a` at
the top corner, `b` at the bottom left and `c` at the bottom right. A point
is written in all three coordinates, and its shares are divided by their
sum, so they add to 100 percent.

::: gofish example:soil-texture-triangle hidden
:::

```python
from gofish import chart, circle, scatter, Coord

chart(soils, coord=Coord.ternary(), axes=True, grid=True) \
    .flow(scatter(dims={"a": "clay", "b": "sand", "c": "silt"})) \
    .mark(circle(r=3, fill="texture"))
```

## Signature

```python
Coord.ternary() -> Coord
```

## Parameters

::: gofish-ref ternary
:::

## Shares of a whole

A point names `a`, `b` and `c` together, as keys of a scatter's or a mark's
`dims`. Each is divided by the sum of the three, so percents, fractions and
raw counts all work: `{"a": 2, "b": 1, "c": 1}` lands where
`{"a": 50, "b": 25, "c": 25}` does. A point that names only some of them is
an error, and so is a point with a share below 0, or whose shares add to 0.

The box under a `ternary` space has two axes: `x` is `a` and `y` is `b`, in
percent, and `c` is 100 less them. `x` and `y` still work as they do in every
space, but `a`, `b` and `c` are not axes on their own, so a `dir` or a single
`dims` entry cannot name one. A size on `x` or `y` is a share, so a negative
one is an error.

A data-bound `polygon` ring may list its vertices as `[a, b, c]`, divided by
their sum as a point's are.

## The triangle is the frame

The triangle is fitted into the chart's width and height with one scale
factor, so it stays equilateral. Each coordinate runs from 0 to 100, and the
triangle is the whole window: no data range is fitted to it.

## Axes and grid

`axes` and `grid` take the keys `a`, `b` and `c`. The axis of `a` is the left
side, the axis of `b` the bottom and the axis of `c` the right side. A grid
line holds one coordinate constant, and a tick continues its grid line out of
the triangle.

```python
chart(
    soil_classes,
    coord=Coord.ternary(),
    axes={
        "a": {"title": "Clay (%)"},
        "b": {"title": "Sand (%)"},
        "c": {"title": "Silt (%)"},
    },
    grid=True,
)
```

## See also

- [`scatter`](../operators/scatter) — places each row by its `dims`.
- [`polygon`](../marks/polygon) — a mark whose `points` can read one ring per
  data row.
- [`geo`](./geo) — another space that frames its own window.
