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

`x` is fitted like any axis: its data fills the shortest lane in the band
(below), and `y`'s data fills `width`. Left is taken in a frame where `y` runs
up, so a bar grows to the left of travel. Past the ends of an open path, `x`
goes on in a straight line.

A line of constant `x` is the path's normal, so a bar of data height stands
square on the path, and along a clockwise circle `along` is the clock.

## Lanes

A mark placed across the path only by pixels, with no data on `y` from it up
to the chart, such as a bar `h: 8` in a `spread` with pixel `spacing`, is in a
lane: a copy of the path moved that far to its left. A lane keeps the path's
measure, length, so a unit of `x` is the same length on the page in every
lane. A lane on the outside of a turn is longer than the path and one on the
inside is shorter, so along a circle a lane farther out covers a smaller angle
for the same value. A label sits in its mark's lane. Grid lines and axes are
drawn in coordinates.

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
