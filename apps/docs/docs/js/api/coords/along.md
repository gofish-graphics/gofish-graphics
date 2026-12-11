# Coord.along

Lays a chart along a path. Inside an `along` coordinate space, `x` is length
along the path, from its start, and `y` is the distance to the path's left. A
straight path from left to right is the plain chart.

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

Left is taken in a frame where `y` runs up, so a bar grows to the left of
travel. Past the ends of an open path, `x` goes on in a straight line. `y`'s
data fills `width`.

What `x` holds picks one map for everything in the chart:

- When `x` holds positions, such as a scatter's `x` or a `spread`'s slots, `x`
  is length along the path, and a line of one `x` is square to the path. Marks
  at one `x` lie on one normal however far out they are, and along a clockwise
  circle `along` is the clock. `x`'s data fills the path.
- When `x` holds lengths, read from a size such as a bar's `w`, or a `stack`
  of them, a unit of `x` is the same distance at every distance from the path, so a line one
  pixel farther out is measured by its own length, and a line of one `x` leans
  where the path bends. `x`'s data fills the shortest of these lines in the
  band.

Lengths and positions on one `x` count as positions.

The path is the chart's plot, and nothing is scaled to fit it: the path keeps
its size and shape, a size given in pixels, such as a bar's `h: 8`, stays in
pixels, and the band beside the path takes room past it. A path with no size
of its own is sized so that it and its band fit the room.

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
