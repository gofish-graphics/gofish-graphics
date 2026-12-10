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
    | "equalEarth" | "mercator"            // flat maps
    | "lemon" | "hotDog" | "egg"           // solids
    | ((lonLat: [number, number]) => [number, number])
    | {
        project: (lonLat: [number, number]) => [number, number];
        facing?: (lonLat: [number, number]) => number; // > 0 where seen
        outline?: () => [number, number][];            // edge of what is seen, in degrees
      },
  options?: {
    lon?: [number, number]; // longitude window in degrees
    lat?: [number, number]; // latitude window in degrees
    spin?: number;          // solids only, degrees
    tilt?: number;          // solids only, degrees
    roll?: number;          // solids only, degrees
    axis?: [number, number]; // solids only, [lon, lat]
  }
);
```

## Parameters

::: gofish-ref geo
:::

`projection` is the first argument, and `lon` and `lat` go in the options
object. The table lists the named projections, the ones that can cross to
Python; JS also takes a function `[lon, lat] => [x, y]`, or an object with
`project`, `facing` and `outline` (see [Solids](#solids)). `spin`, `tilt`,
`roll` and `axis` are an error with a projection that is not a solid.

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

## Solids

`"lemon"`, `"hotDog"` and `"egg"` draw the globe on a solid seen from one
side, after Ágnes Dénes's map projections. Only the side that faces the reader
is drawn. A line is cut where the surface turns away, a shape across that edge
is closed along it, and a mark placed at a point on the far side is not drawn.
With `grid`, the chart also draws the solid's outline. Leave `lon` and `lat`
out and the window is the whole globe.

::: gofish example:the-world-on-an-egg hidden
:::

```ts
chart(world110m, {
  coord: Coord.geo("egg", { spin: 10, tilt: 25, roll: -12 }),
  grid: true,
}).mark(
  polygon({
    points: "ring",
    fill: "#e4dcc8",
    stroke: "#1a1a1a",
    strokeWidth: 0.8,
  })
);
```

A projection object makes any surface work the same way. `project` places a
point, `facing` is positive where the surface faces the reader and negative
where it faces away, and `outline` is the edge of the part seen, as
`[lon, lat]` points in order. `facing` needs `outline`.

## See also

- [`polygon`](../marks/polygon) — a mark whose `points` can read one ring per
  data row, which is how a basemap is drawn.
- [`polar`](./polar) — the other family of coordinate spaces.
