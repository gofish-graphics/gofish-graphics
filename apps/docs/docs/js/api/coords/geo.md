# Coord.geo

Projects longitude and latitude onto the plane. Inside a `geo` coordinate
space, `x` is longitude in degrees and `y` is latitude in degrees, so a mark
positioned by `x: "lon"` and `y: "lat"` lands where it belongs on a map.

::: gofish example:bird-migration-a-static hidden
:::

```ts
chart(world110m, {
  coord: Coord.geo("equalEarth", { lon: [-170, -30], lat: [-60, 75] }),
}).mark(polygon({ points: "ring", fill: "#f7f7f7", stroke: "#aaa" }));
```

## Signature

```ts
Coord.geo(
  projection:
    | "equalEarth" | "mercator"
    | ((lonLat: [number, number]) => [number, number])
    | {
        project: (lonLat: [number, number]) => [number, number];
        facing?: (lonLat: [number, number]) => number; // > 0 where seen
        outline?: () => [number, number][];            // edge of what is seen, in degrees
      },
  options?: {
    lon?: [number, number]; // longitude window in degrees
    lat?: [number, number]; // latitude window in degrees
  }
);
```

## Parameters

::: gofish-ref geo
:::

`projection` is the first argument, and `lon` and `lat` go in the options
object. The table lists the named projections, the ones that can cross to
Python; JS also takes a function `[lon, lat] => [x, y]`, or an object with
`project`, `facing` and `outline` (see [A surface seen from one
side](#a-surface-seen-from-one-side)).

Equal Earth and Mercator are implemented in the library, so there is no
dependency on `d3-geo`. A d3 projection object is callable with `[lon, lat]`,
so passing one as the third form works:

```ts
import { geoAlbersUsa } from "d3-geo";
chart(states, { coord: Coord.geo(geoAlbersUsa()) });
```

Mercator clamps latitude to ±85°, the usual bound, because the projection
sends the poles to infinity.

## The window is the frame

`lon` and `lat` say which part of the world the chart shows. The projected
window is fitted into the chart's width and height with a single scale factor,
so the map keeps its shape instead of being stretched to fill the box.

Leave `lon` and `lat` out and the window is the extent of the data in scope,
which is what you want for a chart whose marks are all the map there is.

Anything outside the window is left out of the picture: a shape whose box falls
entirely outside the window is not drawn. A shape that straddles an edge is
still drawn whole and hangs over the frame — cutting it would need a polygon
clipper, which GoFish does not have yet.

## Degrees stay degrees

Position scales under a `geo` space are the identity in degrees. There is no
nicing, no zero included in the domain, and no padding: a longitude of −100 is
100 degrees west, and the projection is what turns it into a pixel. This is
what lets a country outline and a bird's flight path share one frame without
either of them being re-scaled.

The axes and grid lines of a `geo` space step by degrees: 1, 2, 5, 10, 15,
30, 45 or 90 degrees, whichever gives about one tick per 30 pixels, and by
decimal steps (0.5, 0.2, 0.1, and so on) below one degree.

## Axis names

`x` and `y` always work, and inside a `geo` space they mean longitude and
latitude. The space also declares the names `lon` and `lat`, which you can use
wherever an axis is named: as a key of a mark's or a scatter's `dims` option,
as an operator's `dir`, and as a key of the chart's `axes` and `grid` options.

```ts
chart(cities, { coord: Coord.geo("equalEarth") })
  .flow(scatter({ by: "name", dims: { lon: "lon", lat: "lat" } }))
  .mark(circle({ r: 3 }));
```

This places each city exactly as `scatter({ by: "name", x: "lon", y: "lat" })`
does. The names only work inside a `geo` space. Anywhere else, `lon` throws an
error that lists the names you can use there.

## Layering over a basemap

A chart's `coord` applies to every tier of a `.layer(...)` stack, not only to
the tier that declares it. So a basemap and the paths drawn over it share one
projection:

```ts
chart(world110m, {
  coord: Coord.geo("equalEarth", { lon: [-170, -30], lat: [-60, 75] }),
})
  .mark(polygon({ points: "ring", fill: "#f7f7f7", stroke: "#aaa" }))
  .layer(
    chart(birds)
      .flow(
        group({ by: "species" }),
        scatter({ by: "day", x: "lon", y: "lat" })
      )
      .mark(line({ stroke: "species", strokeWidth: 1, opacity: 0.5 }))
  )
  .render(root, { w: 600, h: 600 });
```

## Curved edges

A straight edge in degrees is a curve on the projected plane. Shapes under a
`geo` space are adaptively resampled before they are drawn, so a country
outline follows the projection rather than joining its vertices with straight
pixels.

## A surface seen from one side

A projection object with `facing` and `outline` draws the globe on a surface
the reader sees from one side:

- `project` places a point `[lon, lat]` on the plane, x to the right and y up.
- `facing` is positive where the surface at a point faces the reader and
  negative where it faces away.
- `outline` returns the edge of the part seen, as `[lon, lat]` points in order
  around it.

Only the side that faces the reader is drawn. A line is cut where `facing`
changes sign, a shape across that edge is closed along the outline, and a mark
placed at a point that faces away is not drawn. With `grid`, the chart also
draws the outline. Leave `lon` and `lat` out and the window is the whole globe.

`facing` needs `outline`: a projection with `facing` and no `outline` is an
error. [The world on an egg](/js/examples/the-world-on-an-egg) builds one for a
solid of revolution.

## See also

- [`polygon`](../marks/polygon) — a mark whose `points` can read one ring per
  data row, which is how a basemap is drawn.
- [`polar`](./polar) — the other family of coordinate spaces.
