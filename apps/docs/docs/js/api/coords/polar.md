---
order: 10
---

# Coord.polar

Transforms Cartesian coordinates into a polar coordinate system. The x-axis maps to angle (theta) and the y-axis maps to radius. Angles follow the math convention: θ = 0 points right (3 o'clock) and angles increase counter-clockwise.

::: gofish

```js
gf.chart(seafood, { coord: gf.Coord.polar() })
  .flow(gf.stack({ by: "species", dir: "x" }))
  .mark(gf.rect({ w: "count", fill: "species" }))
  .render(root, {
    w: 400,
    h: 300,
    transform: { x: 200, y: 150 },
  });
```

:::

## Signature

```ts
Coord.polar(options?: {
  innerRadius?: number | LengthValue; // pixels or percent(n) of the outer radius. Default 0
  centralAngle?: number; // total sweep in radians. Default 2π
  baselineAngle?: number; // angle (radians) where θ's 0 sits, from 3 o'clock. Default 0
  direction?: 1 | -1; // +1 CCW, -1 CW. Default 1 (counter-clockwise)
  center?: [number, number]; // screen-space center offset. Default [0, 0]
});
```

## Parameters

All optional; the defaults give a centered, full-circle disc starting at 3
o'clock and going counter-clockwise. [`Coord.clock()`](/js/api/coords/clock) is
the same transform with 0 at 12 o'clock, going clockwise.

The number 0 on the angular axis always sits at `baselineAngle`, whatever
the θ range and `centralAngle`. A range that starts at 0, like a pie's, starts at
`baselineAngle`. A stack centered on 0 (a column typed
`Unit({ domain: ..., traits: [Trait.diverging(...)] })`) is centered on `baselineAngle`, and its negative half runs back past it.

::: gofish-ref polar
:::

## Axis names

In every coordinate space, `x`, `y`, `w`, and `h` refer to the first and
second axis. Under polar, the first axis is the angle and the second is the
radius, so `w` is an angular extent and `h` is a radial one.

Polar also declares its own names for the two axes: `theta` for the angle and
`r` for the radius. You can use them in three places:

- in a mark's `dims` option, which is keyed by axis name. A plain value is a
  position, like `x`. An object names the parts of the axis you want to set:
  `min`, `center`, `max`, `size`, and `embedded`.
- in an operator's `dir`, as in `stack({ dir: "theta" })`.
- as keys of the chart's `axes` and `grid` options, as in
  `axes: { theta: { at: "end" }, r: { at: 0 } }`. See
  [chart](/js/api/core/chart).

This chart is the one at the top of the page, written with the polar names:

::: gofish

```js
gf.chart(seafood, { coord: gf.Coord.polar() })
  .flow(gf.stack({ by: "species", dir: "theta" }))
  .mark(gf.rect({ dims: { theta: { size: "count" } }, fill: "species" }))
  .render(root, {
    w: 400,
    h: 300,
    transform: { x: 200, y: 150 },
  });
```

:::

The names only work inside a coordinate space that declares them. Outside
polar, `theta` throws an error that lists the names you can use there. A
coordinate space nested inside polar that declares no names, such as
`Coord.wavy()`, hides them too.

Each part of an axis can be set once. `w: 0.4` together with
`dims: { theta: { size: 0.4 } }` is an error, because both set the angular
size. `x: 0` together with `dims: { theta: { size: 0.4 } }` is fine, because
one sets the start and the other sets the size.

A circle's own `r` option is still its radius. The polar `r` axis only appears
as a key inside `dims`, so the two do not collide:

```ts
chart(trips, { coord: Coord.polar() })
  .flow(scatter({ by: "id", dims: { theta: "bearing", r: "distance" } }))
  .mark(circle({ r: 4 }));
```

## Units

A position and a gap are in the axis's own unit: radians on the angle, pixels
on the radius. `x: 1.2` is 1.2 radians, and `spacing: 0.1` along the angle is
a gap of 0.1 radians. `fr(k)` and `percent(n)` work on the angle too, where a
percent is of the whole sweep. Gaps that need more than the sweep give a
warning. On a full turn, a gap, or a pitch that is a share, is also kept between
the last mark and the first.

The radius ends at the center, so it holds nothing below 0. A negative value
that a mark's radial size reads (`h: "profit"`) is an error that names the
column and the value. A position is fitted to the radius, so it may be
negative, and so may an angular size, since an angle turns both ways.

A mark that covers a full turn is a ring or a disc, and its stroke has no line
where the turn starts and ends.

A mark's plain size is pixels, and pixels are not a length of the angle. What
the space does with a mark sized in pixels, such as `circle({ r: 6 })` or a text,
follows from the relation that places it.

| What places the mark on an axis                       | On the angle | On the radius                       |
| ----------------------------------------------------- | ------------ | ----------------------------------- |
| A position, or an alignment or pitch at the middle    | a point      | a point                             |
| An alignment or pitch at the baseline, or no relation | a point      | a point                             |
| A gap between edges, a stack, a nest, an edge         | an error     | it takes its size in pixels as room |

The nearest relation around the mark that reads it decides. A point takes no
room, and the mark is drawn at its size around it. To put circles around a
turn, space their middles, as with
`Spacing.pitch(fr(1), { at: "middle" })`, or give them a size in the
space.

```ts
spread(
  { dir: "theta", spacing: Spacing.pitch(fr(1), { at: "middle" }), y: 100 },
  circles
);
```

A data size is pixels too when the unit's scale states a `size`, as in
`{ Population: { size: 60 } }`. Without one it is a length of the
space, and the mark bends with it.

A mark with one size in the space
and one in pixels, such as an arc 12 pixels thick, takes its thickness on the
radius. A group with a size of its own, such as
`layer({ w: 40, h: 40 }, ...)`, is not a point: its width is 40 radians and its
height is 40 pixels of the radius.

[`offset`](/js/api/operators/offset) moves a mark in pixels on the screen, and
[`enclose`](/js/api/operators/enclose) goes outside the space, over refs to the
marks inside it.

## Usage

Pass the coordinate transform to `chart()` via the `coord` option:

```ts
chart(data, { coord: Coord.polar() })
  .flow(...)
  .mark(...)
  .render(container, opts);
```

## Coordinate Mapping

| Cartesian | Polar                                                 |
| --------- | ----------------------------------------------------- |
| x         | angle (theta), 0 to 2π, 0 at right, counter-clockwise |
| y         | radius from center                                    |

## Examples

```ts
// Basic polar chart
chart(data, { coord: Coord.polar() })
  .flow(stack({ by: "category", dir: "x" }))
  .mark(rect({ w: "value" }));

// Polar with spread for radial segments
chart(data, { coord: Coord.polar() })
  .flow(spread({ by: "month", dir: "x" }))
  .mark(rect({ w: 1, h: "value" }));

// Donut: a hollow center (inner radius = 50% of the outer radius)
chart(data, { coord: Coord.polar({ innerRadius: percent(50) }) })
  .flow(stack({ by: "category", dir: "x" }))
  .mark(rect({ w: "value" }));

// Partial fan: a 270° sweep instead of the full circle
chart(data, { coord: Coord.polar({ centralAngle: (3 * Math.PI) / 2 }) })
  .flow(spread({ by: "month", dir: "x" }))
  .mark(rect({ w: 1, h: "value" }));
```

## See Also

- [clock](/js/api/coords/clock) — The same transform with 0° at 12 o'clock, going clockwise
