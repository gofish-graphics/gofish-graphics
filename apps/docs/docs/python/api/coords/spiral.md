# Coord.spiral

Winds a chart into an Archimedean spiral. Inside a `spiral` coordinate space,
`x` runs clockwise from 12 o'clock and `y` runs out from the center, and each
turn sits farther out than the one before.

```python
from gofish import chart, datum, rect, scatter, Coord

chart(months, coord=Coord.spiral(period=12), axes=True, grid=True) \
    .flow(scatter(x="month")) \
    .mark(rect(w=datum(0.8), h="count"))
```

## Signature

```python
Coord.spiral(*, pitch: float | None = None, period: float | None = None) -> Coord
```

## Parameters

::: gofish-ref spiral
:::

## Turns in data units

`period` and `pitch` are in data units, so they are read after the chart's
scales are solved. With `period=12` over monthly data, each year is one turn
and the same month lines up on every turn. With no `period`, all of `x` is
one turn.

`pitch` is how far apart the turns are, in units of `y`. With no `pitch`, the
turns are as far apart as `y`'s whole range, so a bar on one turn reaches
just to the turn outside it.

The spiral is fitted into the chart's room with one scale factor, so it stays
round.

## See also

- [`clock`](./clock) — one turn, with no spiral.
- [`along`](./along) — any path, read from a mark.
