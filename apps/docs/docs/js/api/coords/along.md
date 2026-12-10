# Coord.along

Lays a chart along a path. Inside an `along` coordinate space, `x` is length
along the path, from its start, and `y` is the distance to the path's left. A
straight path from left to right is the plain chart, and a clockwise circle
from 12 o'clock is the clock.

::: gofish example:du-bois-furniture-spiral hidden
:::

```ts
const wave = chart(points, { axes: false })
  .flow(scatter({ x: "x", y: "y" }))
  .mark(line());

chart(bars, { coord: Coord.along(wave, { width: 50 }), axes: true, grid: true })
  .flow(spread({ by: "k", dir: "x" }))
  .mark(rect({ h: "value" }));
```

## Signature

```ts
Coord.along(
  path: Mark | GoFishRef,
  options?: {
    width?: number; // pixels y reaches across the path
  }
);
```

## Parameters

::: gofish-ref along
:::

## The path is read, not drawn

`path` is a shape the space reads to build its map. It is never drawn. An
inline mark, such as a line chart or an `ellipse({})`, is laid out in the
chart's room, inside its padding; a mark with no size fills the room. A
`ref` to a mark drawn elsewhere reads that mark where it was drawn, so the
chart lands on it.

The path is the mark's first outline. A line is an open path. A closed
outline, such as an ellipse or a polygon, is read from its first point
around.

## Length and left

`x` is fitted like any axis: its data fills the path's length, and `y`'s data
fills `width`. Left is taken in a frame where `y` runs up, so a bar grows to
the left of travel. Past the ends of an open path, `x` goes on in a straight
line.

The band of the path and its width is fitted into the room with one scale
factor, so the path keeps its shape. That factor also scales a size given in
pixels, such as a bar's `h: 8`.

## Bars and strokes

A bar with one side in data and one in pixels, such as `rect({ w: "value",
h: 8 })`, is drawn as a stroke along its middle, so its ends are square to
the path. A bar sized by data on both sides is drawn as a filled shape that
follows the path.

A `width` larger than the path's radius of curvature folds the inner side of
the band over itself.

## See also

- [`clock`](./clock) — the circle as a coordinate space of its own.
- [`spiral`](./spiral) — a spiral fitted from data units.
