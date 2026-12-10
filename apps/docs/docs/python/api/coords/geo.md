# Coord.geo

Projects longitude and latitude onto the plane. Inside a `geo` coordinate
space, `x` is longitude in degrees and `y` is latitude in degrees, so a mark
positioned by `x="lon"` and `y="lat"` lands where it belongs on a map.

::: gofish example:bird-migration-a-static hidden
:::

```python
from gofish import chart, polygon, Coord

chart(world110m, coord=Coord.geo("equalEarth", lon=(-170, -30), lat=(-60, 75))) \
    .mark(polygon(points="ring", fill="#f7f7f7", stroke="#aaa"))
```

## Signature

```python
Coord.geo(
    projection: str,                         # "equalEarth", "mercator", "lemon", "hotDog" or "egg"
    /,
    *,
    lon: tuple[float, float] | None = None,  # longitude window in degrees
    lat: tuple[float, float] | None = None,  # latitude window in degrees
    spin: float | None = None,               # solids only, degrees
    tilt: float | None = None,               # solids only, degrees
    roll: float | None = None,               # solids only, degrees
    axis: tuple[float, float] | None = None, # solids only, (lon, lat)
) -> Coord
```

## Parameters

::: gofish-ref geo
:::

Python names a projection by its string. The JavaScript `Coord.geo` also takes
a function `[lon, lat] => [x, y]`, such as a d3-geo projection, or an object
that describes a solid, but neither can cross from Python to the renderer.
`spin`, `tilt`, `roll` and `axis` are an error with a projection that is not a
solid.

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
still drawn whole and hangs over the frame.

## Degrees stay degrees

Position scales under a `geo` space are the identity in degrees. There is no
nicing, no zero included in the domain, and no padding: a longitude of −100 is
100 degrees west, and the projection is what turns it into a pixel.

## Axis names

`x` and `y` always work, and inside a `geo` space they mean longitude and
latitude. The space also declares the names `lon` and `lat`, which you can use
wherever an axis is named: as a key of a mark's or a scatter's `dims` keyword,
as an operator's `dir`, and as a key of the chart's `axes` and `grid` keywords.

```python
chart(cities, coord=Coord.geo("equalEarth")) \
    .flow(scatter(by="name", dims={"lon": "lon", "lat": "lat"})) \
    .mark(circle(r=3))
```

This places each city exactly as `scatter(by="name", x="lon", y="lat")` does.
The names only work inside a `geo` space. Anywhere else, `lon` raises an error
that lists the names you can use there.

## Layering over a basemap

A chart's `coord` applies to every tier of a `.layer(...)` stack, not only to
the tier that declares it. So a basemap and the paths drawn over it share one
projection:

```python
chart(
    world110m,
    coord=Coord.geo("equalEarth", lon=(-170, -30), lat=(-60, 75)),
    legend=False,
) \
    .mark(polygon(points="ring", fill="#f7f7f7", stroke="#aaa")) \
    .layer(
        chart(birds)
        .flow(group(by="species"), scatter(by="day", x="lon", y="lat"))
        .mark(line(stroke="species", stroke_width=1, opacity=0.5))
    ) \
    .render(w=600, h=600)
```

## Solids

`"lemon"`, `"hotDog"` and `"egg"` draw the globe on a solid seen from one
side, after Ágnes Dénes's map projections. Only the side that faces the reader
is drawn. A line is cut where the surface turns away, a shape across that edge
is closed along it, and a mark placed at a point on the far side is not drawn.
With `grid`, the chart also draws the solid's outline. Leave `lon` and `lat`
out and the window is the whole globe.

::: gofish example:the-world-on-an-egg hidden
:::

```python
chart(world110m, coord=Coord.geo("egg", spin=10, tilt=25, roll=-12), grid=True) \
    .mark(polygon(points="ring", fill="#e4dcc8", stroke="#1a1a1a", stroke_width=0.8))
```

## See also

- [`polygon`](../marks/polygon) — a mark whose `points` can read one ring per
  data row, which is how a basemap is drawn.
- [`polar`](./polar) — the other family of coordinate spaces.
