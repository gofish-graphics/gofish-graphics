# Coordinate transforms: one design across seven examples

Status: proposal. The guide rule, length along a path and the build order
were decided on 2026-12-09. The rule for lines and the
embedding option were decided the same day. More points were decided on
2026-12-10, including the map of `Coord.along`, which replaces the
2026-12-09 rule for length along a path. See "Decisions and forks". The
build is draft PR #1455. Every picture
marked "prototype" was drawn by the real engine with a coordinate transform
defined in the story file, and the notes under it say what was done by hand.

## Summary

Seven examples (Du Bois's bars, the equal-area bottle, warped text, the Denes
solids, the snail periodic table, Circos plots and ternary plots) need the
same five things from a coordinate transform, and today each prototype built
them by hand. This proposal gives a coordinate transform one contract with
five parts, and one rule for each part. The recommendation is to keep the
`Coord` family small (`polar`, `clock`, `spiral`, `ternary`, `geo`, plus
`along` and `envelope`, which take a shape) and to spend the effort on the
five rules, because they are what every example is missing.

## Terms

- **Coordinate transform (coord).** A map from a box of coordinates to the
  page. Under `Coord.clock()` the box is angle by radius.
- **Coordinate.** One named number a coord reads, e.g., `theta`, `r`, `lon`.
  A coord usually has two. A ternary coord has three names for a
  two-dimensional box.
- **Guide.** An axis, its ticks and tick labels, or a grid line.
- **Grid line.** The set of points where one coordinate has one value.
- **Operand.** A shape that a coord reads to build its map and never draws.
- **Placed, runs along, bent.** The three things that can happen to a mark
  inside a coord. Placed means its anchor point goes through the coord and
  the mark is drawn flat there. Runs along means its parts are each placed
  and turned to follow one coordinate. Bent means its whole outline goes
  through the coord.

## The contract

A coord answers five questions. Today the record in
`coordinateTransforms/coord.tsx` answers the first one and part of the
second.

| Part         | Question                                                      | Today                                                        | Proposed rule                                                                                                                                  |
| ------------ | ------------------------------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| Map          | Where does a point go?                                        | `transform`, chosen before the scales are solved             | Built after the scales are solved, so its options can be in data units or steps (#1400, wall 1)                                                |
| Coordinates  | What are the coordinates called, and what does each one keep? | `aliases` and `axisTraits` for two axes                      | Two or three names. Each says whether it has a zero and whether it cycles, as today. A bounded coordinate can also keep `"length"` or `"area"` |
| Shape        | What shape does the coord read?                               | Nothing. Prototypes pass points or functions                 | An operand: an inline shape, or a `ref` to a shape drawn elsewhere                                                                             |
| Guides       | How are axes and grid lines drawn?                            | Polar rings drawn by hand in `lower`. Any other coord throws | A grid line is a line of constant coordinate, drawn through the coord like any line. An axis is the grid line on an edge of the box            |
| Visible part | Where is the map defined and facing the reader?               | Nothing. A mark is drawn whole or dropped whole              | The coord gives a signed `facing` value and an outline. The engine cuts marks where `facing` changes sign                                      |

The sixth rule is about marks, not coords: a mark under a coord is placed,
runs along, or is bent. The layout infers which, and one `embed` option on
any mark or group can add to what is inferred. It is the rule the text
example needs.

## The family

| Coord                             | Made from    | Coordinates                         | Status                                                              |
| --------------------------------- | ------------ | ----------------------------------- | ------------------------------------------------------------------- |
| `Coord.polar()`, `Coord.clock()`  | options      | `theta`, `r`                        | exists                                                              |
| `Coord.spiral({ period, pitch })` | options      | `theta`, `r`                        | proposed in #1347 (snail periodic table), not signed off            |
| `Coord.ternary()`                 | options      | `a`, `b`, `c`                       | new here (#1345)                                                    |
| `Coord.geo(projection)`           | a projection | `lon`, `lat`                        | exists. The projection contract is `{ project, facing?, outline? }` |
| `Coord.along(path, options)`      | a shape      | `x` along the path, `y` to its left | name chosen by Josh on 2026-11-11 over `Coord.bend`                 |
| `Coord.envelope(shape, options)`  | a shape      | `x` across, `y` up                  | name chosen by Josh on 2026-11-07. The positional shape is new here |
| a user's own function             | a function   | any                                 | waits on #1101 (one way to extend every strategy family)            |

`Coord.wavy()` stays as it is. A log coord is out of scope here. It belongs
to the scale transforms proposal, which is still open.

## The seven examples

### 1. Du Bois

![Du Bois, assessed value of furniture, 1900](img/ref-dubois-furniture.jpg)

Reference: W.E.B. Du Bois, "Assessed value of household and kitchen
furniture owned by Georgia Negroes", 1900. Library of Congress, no known
restrictions.

![Render from draft PR #1455](img/along-furniture-spiral.png)

Render from draft PR #1455. It is a plain bar chart under a path coord.

```js
chart(furniture, { coord: Coord.along(spiral), color: years })
  .flow(spread({ by: "year", dir: "y" }))
  .mark(rect({ w: "value", h: 8, fill: "year" }));
```

```python
chart(furniture, coord=Coord.along(spiral), color=years).flow(
    spread(by="year", dir="y")
).mark(rect(w="value", h=8, fill="year"))
```

`spiral` is any open shape, here a line through computed points. With
`w: "value"`, `x` holds lengths, so one unit of `x` is the same distance at
every offset from the path. Each lane is true to length, and equal values
have equal lengths on every lap. The rule is in "Length along a path"
below. This is why the Du Bois spiral is `Coord.along` and not
`Coord.spiral`: under `Coord.spiral` a value is an angle, and the same value
is longer on an outer lap.

The folded bar plates are not a coord. The folded bars proposal recommends
`stack({ dir: "x", wrap: { at: 63012 } })` for them, and this proposal does
not change that.

![Prototype of the wrapped stack](img/dubois-wrap-occupations.png)

The same coord draws a bar that runs around the frame of the chart. The
path is an unsized rounded rectangle, which fills the coord's box.

![Prototype](img/along-air-conditioners.png)

```js
chart(airConditioners, { coord: Coord.along(rect({ rx: 24 })) })
  .flow(spread({ by: "country", dir: "y" }))
  .mark(rect({ w: "units", h: 16, fill: "#2171b5" }));
```

### 2. Equal-area bottle

![Prototype](img/envelope-bottles.png)

Prototype, drawn through a real envelope coord defined in the story. The
liquid is an ordinary `rect` with `h: "amount"`. With `y: "length"` the
level is a share of the height. With `y: "area"` the filled area is the
share, so the neck, which holds little, fills last.

```js
layer([
  polygon({ d: BOTTLE, w: 120, h: 300, fill: "none", stroke: "#555" }).name(
    "glass"
  ),
  layer({ coord: Coord.envelope(ref("glass"), { y: "area" }) }, [
    rect({ h: "amount", fill: "#2f9e44" }),
  ]),
]);
```

```python
layer([
    polygon(d=BOTTLE, w=120, h=300, fill="none", stroke="#555").name("glass"),
    layer(
        [rect(h="amount", fill="#2f9e44")],
        coord=Coord.envelope(ref("glass"), y="area"),
    ),
])
```

A stack inside the same coord still adds amounts, because the coord moves
levels and the stack never sees it.

![Prototype](img/envelope-stacked.png)

The grid lines of the two coords show the difference. Each cell on the
right holds the same area.

![y: "length"](img/envelope-grid-length.png)
![y: "area"](img/envelope-grid-area.png)

`"area"` is the same option as on the clock, where equal radial steps hold
equal areas. Its key is the coordinate's name, so it reads
`Coord.clock({ r: "area" })` and `Coord.envelope(shape, { y: "area" })`.

Done by hand in the prototype: `ref("glass")` is emulated by giving the
polygon and the coord the same outline, because a ref across a coord
boundary reads the wrong box today (#605). A coord nested below the root is
also drawn in the wrong place today, so each glass is its own render.

### 3. Warped text

Text has three behaviors under a coord, and they are the same three a
`rect` already has.

| Behavior   | A rect does this when                                                      | Text                                                 |
| ---------- | -------------------------------------------------------------------------- | ---------------------------------------------------- |
| Placed     | it has two pixel sizes                                                     | upright at the moved anchor                          |
| Runs along | it has one pixel size and one data size, and is drawn as a stroked midline | each glyph placed and turned, as SVG `textPath` does |
| Bent       | it has two data sizes                                                      | the outlines go through the coord                    |

![Placed, prototype](img/text-placed.png)
![Today](img/text-placed-today.png)

Placed. On the left the labels sit at their bars. On the right is today's
engine, where text and labels ignore the coord (#952) and pile up.

![Runs along, prototype](img/text-along-rigid.png)

Runs along. Each glyph is rigid and turned to the path.

![Bent, prototype](img/text-along-bent.png)

Bent along the same path. Letters widen on the outside of a curve.

![Bent in four envelopes, prototype](img/text-envelope.png)

Bent into an envelope between two curves. The four shapes copy Illustrator's
warp presets.

Proposed spelling. Embedding stays derived from the layout by default, and
one option on every mark and group adds to it. It names the coordinates the
mark lives in, using the coord's own names. Josh picked this direction on
2026-12-09. The word `embed` and the list form are a first guess.

```js
// Placed: the derived default for text and labels. Nothing to write.
chart(months, { coord: Coord.clock({ innerRadius: 0.25 }) })
  .flow(spread({ by: "month", dir: "theta" }))
  .mark(rect({ h: "rain" }).label("month"));

// Runs along: embedded on x under the path coord.
layer({ coord: Coord.along(ref("road")) }, [
  text({ text: "Every glyph follows the curving road", embed: ["x"] }),
]);

// Bent: embedded on both.
layer({ coord: Coord.envelope({ top: ref("upper"), bottom: ref("lower") }) }, [
  text({ text: "GOFISH", embed: ["x", "y"] }),
]);
```

The option can only add. Asking for less embedding than the layout infers
is an error that names the relation that needs it, because a child pulled
out of a row that must hold under the coord makes the layout mean nothing.
This is Josh's point, and he confirmed the rule on 2026-12-09.

The same option replaces `emX` and `emY`. A group or an outline that must
stay flat under a coord (`layer`'s `box: true`, #1280, and the `glyph` mark,
#1339) is not an embedding setting. The coord stops at that node, which is
a scope boundary, and it is left to the scale scopes proposal.

Costs. Placed needs about 15 lines and a layout fix, so a label's pixel
width is not counted in radians. Runs along needs no outlines in SVG
(`textPath`) and per-glyph advances elsewhere. Bent needs glyph outlines,
which no browser API gives, so the engine would load and parse a font file
(opentype.js is 49 KB gzipped, plus the font).

### 4. Funny coordinate systems: the lemon, the hot dog and the egg

Agnes Denes's map projections (1973 to 1979) draw the globe on a solid.
Her drawings are in copyright, so the page links to them instead of showing
them: [The Hot Dog](https://www.nga.gov/artworks/127416-map-projections-hot-dog),
[The Egg](https://www.nga.gov/artworks/127426-map-projections-egg),
[The Snail](https://whitney.org/collection/works/13878).

![The lemon, prototype](img/denes-lemon-back.png)
![The hot dog, prototype](img/denes-hotdog-back.png)
![The egg, prototype](img/denes-egg-back.png)

Prototypes through today's `Coord.geo` with a function projection. The
dashed lines are the back of the solid.

```js
const lemon = {
  project: ([lon, lat]) => [x, y], // the point on the page
  facing: ([lon, lat]) => nz, // positive when the surface faces the reader
  outline: () => points, // the edge of the visible part
};

chart(world, { coord: Coord.geo(lemon), grid: true }).mark(
  polygon({ lon: "lon", lat: "lat", fill: "none", stroke: "black" })
);
```

Done by hand in the prototype: the story cuts every line where `facing`
changes sign, computes the outline, and generates the grid lines. Land is
outlined and not filled, because filling needs the cut pieces joined along
the outline. With `facing` and `outline` in the projection contract, the
engine does all three, the way d3-geo does for the sphere with
`clipAngle(90)` and its `Sphere` outline.

Decided by Josh on 2026-12-10: the named solids (lemon, hot dog, egg) are
not built into the library. Each one is story code that gives `Coord.geo` a
projection with the contract `{ project, facing?, outline? }`. The view of
the solid is given as d3's `rotate: [λ, φ, γ]`. A degree axis on a map
steps by 1, 2, 5, 10, 15, 30, 45 or 90 degrees.

Scope. Convex solids (lemon, hot dog, egg) need only `facing`. The doughnut
and the snail also hide one part behind another, which needs depth. The
cube and the other unfolded solids need cuts along their edges. Both are
left to #1344.

### 5. Snail periodic table

![Reference: Benfey's spiral](img/ref-benfey.png)

Reference: Benfey's periodic snail, Wikimedia Commons.

![Prototype](img/periodic-spiral.png)

Prototype from the spiral periodic table proposal (#1347). The layout is
the ordinary `table`, and only the coord differs from the flat table.

```js
const grid = table({
  by: { x: field("col").bin(Bin.step(1)), y: field("row").bin(Bin.step(1)) },
});
const cell = rect({ fill: field("block") }).label("symbol", {
  position: "center",
});

chart(leftStepTable(), { coord: Coord.spiral({ pitch: 1 }) })
  .flow(grid)
  .mark(cell);
```

`pitch: 1` means the radius gains one table row per turn. It is in steps of
the row axis, which is why the map has to be built after the scales are
solved.

![Race track, prototype](img/periodic-race-track.png)

```js
chart(leftStepTable(), { coord: Coord.along(rect({ w: 480, h: 160, rx: 80 })) })
  .flow(grid)
  .mark(cell);
```

Benfey's lobes need a path made of pieces. That question is unchanged from
#1347 and is not decided here.

### 6. Circos

![Reference: pyCirclize](img/ref-pycirclize.png)

Reference: pyCirclize example, MIT license.

![Prototype](img/circos-genome.png)

Prototype under `Coord.clock()`. Every position in this picture was
computed in the story.

![Ordinary operators only](img/circos-native.png)

The same data with ordinary operators and no computed positions. The
sectors, gaps, ideogram ring, bars and heat ring work today. The sector
tick scales, the scatter ring, the links and the names do not.

Circos needs no new coord. It needs the rules.

```js
chart(genome, {
  coord: Coord.clock({ innerRadius: 0.4 }),
  scales: { theta: "independent" },
  axes: { theta: { at: "end" } },
})
  .flow(spread({ by: "chrom", dir: "theta", w: "length", spacing: 0.02 }))
  .mark(
    spread({ dir: "r" }, [
      chart()
        .flow(scatter({ dims: { theta: "pos", r: "value" } }))
        .mark(circle({ r: 1.5 })),
      chart()
        .flow(spread({ by: "bin", dir: "theta" }))
        .mark(rect({ fill: "heat" })),
      chart()
        .flow(spread({ by: "bin", dir: "theta" }))
        .mark(rect({ h: "density" })),
      rect({ fill: "chrom" }).label("chrom"),
    ])
  );

// The links are a sibling chart with no coord, in an outer layer, so they
// are drawn on the page (see Decisions).
chart(links)
  .flow(resolve(["source", "target"], { from: selectAll("anchors") }))
  .mark(line({ from: "source", to: "target", curve: Curve.bezier() }));
```

What each missing part waits on:

| Part                                       | Waits on                                                                                                |
| ------------------------------------------ | ------------------------------------------------------------------------------------------------------- |
| A tick scale on each sector, starting at 0 | The guide rule, plus a scale per sector (the scale scopes proposal, draft PR #1445)                     |
| Scatter ring at genomic positions          | A scale per sector                                                                                      |
| Chromosome names and tick labels           | Text is placed (#952)                                                                                   |
| Links through the center                   | A line written in an outer layer with no coord (see Decisions), and refs across a coord boundary (#605) |
| A heat ring beside a category color        | More than one color scale in a render                                                                   |

### 7. Ternary

![Reference: USDA soil texture triangle](img/ref-usda-soil.jpg)

Reference: USDA soil texture triangle, public domain.

![Prototype](img/ternary-soil.png)

Prototype through a ternary coord defined in the story. Every guide is an
ordinary mark at data coordinates: a grid line is a `line` between two
points with the same clay share.

```js
chart(soils, { coord: Coord.ternary(), axes: true, grid: true })
  .flow(scatter({ dims: { a: "clay", b: "sand", c: "silt" } }))
  .mark(circle({ r: 3, fill: "texture" }));
```

```python
chart(soils, coord=Coord.ternary(), axes=True, grid=True).flow(
    scatter(a="clay", b="sand", c="silt")
).mark(circle(r=3, fill="texture"))
```

The map is affine, so nothing bends. What is new is a third coordinate.
The box has two dimensions and three names, and `c` is the whole minus `a`
and `b`. Each point is divided by its own sum, which is what barycentric
coordinates mean, so percent data and raw counts both work with no option.
`a` is the top corner, `b` the bottom left and `c` the bottom right, the
letters Plotly uses.

Done by hand in the prototype: positions are written with two of the three
shares, and the data window is widened by hand so the labels are not
dropped.

## Length along a path

Decided by Josh on 2026-12-10. This replaces every earlier statement about
the `x` of `Coord.along`, including "`x` is arc length at every `y`".

`Coord.along` has one map for the whole chart. The map is chosen by what
`x` holds, and the coord reads that from the underlying space of `x`.

- When `x` holds positions, such as a scatter's `x`, the slots of a spread,
  or times, a line of one `x` value is square to the path.
- When `x` holds lengths, such as a size like `w: "value"` or a stack of
  sizes, one unit of `x` is the same distance at every offset from the
  path. Each lane is true to length, and grid lines lean where the path
  bends.
- When `x` holds both positions and lengths, it counts as positions.

![Positions: dots in lanes, render from draft PR #1455](img/along-dots-in-lanes.png)
![Lengths: bars in lanes, render from draft PR #1455](img/along-bars-in-lanes.png)
![Bars along a wave, render from draft PR #1455](img/along-wave-bars.png)

Josh rejected an earlier version in which one chart showed the
transformation two ways, with the grid drawn by one map and the marks by
another. A chart has one map, and its guides and its marks both go through
it.

The rule is for coords whose coordinate is a length on a curve, which today
is `Coord.along` only. It is not for polar (decided by Josh on 2026-12-10).
Along a path the coordinate is a length, so when `x` holds lengths there is
a choice of which curve to measure. Under polar the coordinate is an angle,
which is the same share of a turn at every radius, so there is nothing to
choose. `Coord.spiral` follows for the same reason: its first coordinate is
an angle, like polar, so the rule does not apply to it either.

What `x` holds is a trait of the space, `HasVector`, which means "the axis
holds amounts added end to end". It was added in draft PR #1455 (decided by
Josh on 2026-12-10). A size channel sets it, and a stack keeps it. A union
of spaces keeps it only when every part has it. Positions never set it.
`along` is its only reader. The trait `mirrored` was not renamed.

Choices made by the assistant and not signed off:

- `Coord.along` requires `{ width }` when `y` holds data. When `y` is in
  pixels, the band is as wide as its content.
- Labels before `x` = 0 stay inside the budget of `x`, so a path needs a
  lead-in as long as its widest label.

## Axes and grid lines

One rule draws the guides of every coord.

- A grid line is a line of constant coordinate. It is drawn through the
  coord like any `line` mark, so it bends the same way the data bends.
- An axis is the grid line on one edge of the coord's box, with ticks and
  tick labels.
- A tick is a straight segment on the page with a fixed length in pixels.
  It leaves the axis in the direction the other coordinate's grid line
  takes at that point. Where grid lines cross at right angles, as under
  polar, that is square to the axis. Under ternary a tick continues its
  grid line.
- A tick label is text, so it is placed: upright, a fixed distance past the
  end of its tick.

Each picture below was drawn by one 65-line helper that knows nothing about
any coord. It makes rows for `line` and `text` marks and puts them in the
same layer as the data.

![No coord](img/guides-cartesian.png)
![Clock](img/guides-clock.png)
![Spiral](img/guides-spiral.png)
![Along a path](img/guides-along.png)
![Envelope](img/guides-envelope.png)
![Wavy](img/guides-wavy.png)

With bars:

![Clock](img/guides-clock-bars.png)
![Spiral](img/guides-spiral-bars.png)
![Along a path](img/guides-along-bars.png)
![Envelope](img/guides-envelope-bars.png)

Today's built-in polar axes, for comparison:

![Today](img/guides-clock-today.png)

The same rule gives the three axes of the ternary plot, the graticule of
the Denes solids, and the tick scale on each Circos sector.

Proposed options. They are the options a Cartesian chart has, keyed by the
coord's own coordinate names.

```js
chart(data, {
  coord: Coord.clock({ innerRadius: 0.3 }),
  axes: { theta: { at: "end" }, r: { at: 0 } },
  grid: true,
});
```

- `at` says where the axis sits along the other coordinate: `"start"`,
  `"end"`, or a value. `r: { at: 0 }` puts the radius axis on the spoke at
  `theta` 0. matplotlib calls this a floating axis.
- With no `at`, an axis sits on the edge whose outward side is free. That
  is the start edge on a flat chart, the outer ring for `theta`, and the
  outer edge of a spiral's band.
- `grid` takes `true` or an object keyed the same way. A map's grid is its
  graticule, with no second word.
- Guides become ordinary nodes, so they take room in layout (#1290, which
  asks for coord axes to be elaborated as nodes).

Things the helper had to decide that the engine should decide:

- How many ticks fit depends on the length of the bent axis on the page,
  not on the data. Five labels fit a flat y axis and do not fit a spiral
  band 25 pixels thick.
- On an axis that cycles, the first and last tick land on one point. One
  rule, "drop a label that lands on an earlier label", handled it with no
  knowledge of cycles.

## Where the earlier proposals disagreed

| Question                          | Earlier answers                                                                                                       | This proposal                                                                                                                                                             |
| --------------------------------- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Name of the path coord            | `Coord.bend({ along })` in #1284 and the bottle proposal. `Coord.along(path)` in the spiral and folded bars proposals | `Coord.along(path, options)`. Josh chose it on 2026-11-11                                                                                                                 |
| How the path is given             | A ref to a hidden line. A points array. An inline shape. A function of the pixel box                                  | One operand rule: an inline shape or a `ref`. An inline shape is laid out in the coord's own box, so an unsized `rect` is the frame. This removes the function of the box |
| How the envelope's shape is given | `{ of: ref }`, `{ top, bottom }`, `{ left, right }`                                                                   | Positional, like `along`: `Coord.envelope(shape, options)`. `{ top, bottom }` and `{ left, right }` stay for two open curves                                              |
| Length along the path             | Data stretched over the whole path (spiral). A landmark option, `at: 22` data units at the first corner (folded bars) | The path axis is fitted like any axis (decided 2026-12-09). One map for the whole chart, chosen by what `x` holds: positions are square to the path, lengths are true to length in every lane (decided 2026-12-10) |
| Which side `y` grows on           | Left of travel (spiral). Right of travel, on a y-down screen (folded bars)                                            | Left of travel in a y-up frame. Then `along` a straight line from left to right is the plain chart. `along` a clockwise circle matches the clock only when `x` holds positions |
| Key of the `"area"` option        | `{ y: "area" }` on envelope. `{ radius: "area" }` on clock                                                            | The coordinate's own name: `{ y: "area" }`, `{ r: "area" }`                                                                                                               |
| Spiral: a coord or a path         | `Coord.spiral`. `Coord.along(spiralPath)`                                                                             | Both, and they differ. `Coord.spiral` gives equal angles (periodic table, seasons). `Coord.along` gives equal lengths (Du Bois)                                           |
| Text and circles                  | "Placed, not bent" assumed everywhere                                                                                 | Not true today: text is not moved at all. Rule 6 makes it true and adds the other two behaviors                                                                           |

## Precedent

- **matplotlib `axisartist.GridHelperCurveLinear`** is the closest precedent
  for the guide rule. The user gives a forward and an inverse function. The
  library finds the coordinate range in view, draws lines of constant
  coordinate as the grid, and adds a "floating axis" on any such line with
  `new_floating_axis(nth_coord, value)`.
- **pgf's curvilinear library** is the precedent for `along`. Its
  `\pgfpointcurvilinearbezierorthogonal{x}{y}` maps (x, y) to the point at
  distance x along a curve, moved y along the normal. Its source notes that
  along a circle this is the polar coordinate system. That is the map
  `along` uses when `x` holds positions.
- **d3-geo** is the precedent for the visible part. A projection is a point
  function plus a clip, and the graticule is ordinary lines sent through
  the projection. d3-geo draws no axes.
- **Illustrator and Inkscape** give the names. "Envelope" means fitting
  art between curves in both. "Along" is the common word for a path
  (Inkscape's Pattern Along Path, TikZ's text along path). Illustrator's
  type on a path has "Rainbow" (runs along) and "Skew" (bent).
- **ggplot2** bends lines by cutting them into short pieces before the
  transform (`coord_munch`), has `coord_radial` with `guide_axis_theta`,
  and does not bend text. geomtextpath places and turns each letter.
- **Plotly carpet plots** are the only surveyed system where a user defines
  a new coordinate system and gets axes and grid lines with no extra code.
  The system is given as a sampled grid.
- **Ternary.** ggtern and mpltern name the three axes by corner (T, L, R).
  Plotly names them `a`, `b`, `c` and takes a `sum` option. Vega-Lite
  computes x and y by hand and draws the grid as hand-written rules.
- **Circos, circlize and pyCirclize** all use sectors by tracks, where each
  cell has its own data coordinates. Links are curves drawn on the page
  between two cells. circlize has `straight = TRUE` and SPSS's GPL has
  `preserveStraightLines()` for a line that must not bend.
- No surveyed system draws the Du Bois bars, the equal-area bottle, the
  Denes solids or the snail periodic table without custom code.

The full survey, with sources, is in `research/precedent.md`.

## What the engine needs, in order

This extends #1400, which lists the walls every path coord prototype hit.

1. Text and labels are placed (#952). Three of the seven examples need it,
   and so do the guides.
2. Guides by the one rule, as nodes, under every coord (#1290). This
   removes the polar axis code in `coord.tsx` and the error under fitted
   coords, and gives maps a graticule.
3. The map is built after the scales are solved, and ordinal content works
   under every coord (#1400 walls 1 to 3, #816).
4. A coord nested in another layout is drawn in the right place, and a ref
   reads a shape across a coord boundary (#605). `Coord.envelope(ref(...))`
   needs both.
5. `Coord.along`, `Coord.envelope`, `Coord.spiral` and `Coord.ternary`, as
   ordinary records on the new contract.
6. The visible part: one cutter for `facing`, for the frame, and for map
   windows (#855). Then filled land on the Denes solids.
7. Text outlines, for bent text (`embed: ["x", "y"]` on a `text`).

Two bugs were found while prototyping and are not filed yet:

- A coord with `fit` nested inside a `layer` or a `spread` is drawn at the
  bottom of the canvas (`coord.tsx` near lines 654 and 672).
- The adaptive resampler never splits a segment whose two ends map to the
  same point, so a full ring given as one segment draws nothing
  (`adaptive-resampling.ts` lines 96 to 117).

## Decisions and forks

Decided by Josh on 2026-12-09:

- **The guide rule and its options.** `axes` and `grid` keyed by coordinate
  names, `at` for where an axis sits, and a map's grid called `grid`. He
  asked for ticks that are straight and square to the axis, which is the
  tick rule above.
- **Length along a path.** Fitted like any axis. `Coord.along` has no rule
  of its own for fitting. The part of this decision that said `x` is arc
  length was replaced on 2026-12-10 (see below).
- **Build order.** Placed text, then guides, then ternary, then the fitted
  coords (`along`, `envelope`, `spiral`), then the Denes solids.

- **Lines that connect marks.** A line is drawn in the coord of the layer
  it is written in. Inside the polar chart it is bent. Written in an outer
  layer with no coord, reading the polar chart's marks through `selectAll`
  or `ref`, it is straight. Nothing new is added for links. It needs #605,
  so that a ref across a coord boundary gives the mark's position on the
  page. Circos links and radar charts (#863) are written this way.
- **Text that runs along or bends.** One embedding option on every mark
  and group, in place of methods on text.
- **The embedding option only adds.** `embed` lists coordinates to embed
  on top of what the layout infers, and asking for less is an error. A
  group or outline that must stay flat under a coord is a place where the
  coord stops, which is a scope boundary and not an embedding setting.

Decided by Josh on 2026-12-10:

- **Coordinate names go inside `dims`**, as approved in #838, e.g.
  `scatter({ dims: { a, b, c } })`.
- **Axis titles under a coord.** At the middle of the axis, turned to run
  along it.
- **Room.** Under a coord a chart's own `w` and `h` are its plot, as for a
  plain chart. The guides add room around it.
- **Operator `axes` under a coord.** Asking an operator for an axis under a
  coord is an error. Axes belong to the chart or layer.
- **Labels.** A label under a coord is placed on the page against the
  outline its mark drew. Labeling does not read embedding.
- **An image's outline.** Traced from the picture's opaque pixels. When the
  pixels cannot be read, other readers get the image's box and only a coord
  that needs the true shape reports an error.
- **The map of `Coord.along`.** One map for the whole chart, chosen by what
  `x` holds, read from the underlying space of `x`. Positions are square to
  the path. Lengths are the same distance at every offset from the path, so
  lanes are true to length and grid lines lean on a bend. A mix counts as
  positions. He rejected a version in which the grid and the marks showed
  two different maps. See "Length along a path".
- **The rule is for lengths on a curve.** It applies to a coord whose
  coordinate is a length on a curve, which today is `Coord.along` only. It
  does not apply to polar. Along a path the coordinate is a length, so there
  is a choice of which curve to measure. Under polar the coordinate is an
  angle, the same share of a turn at every radius, so there is nothing to
  choose. Josh did not rule on `Coord.spiral`; it follows because its first
  coordinate is also an angle.
- **`HasVector`.** The space gets a trait that says the axis holds amounts
  added end to end, added in #1455. A size channel sets it, a stack keeps
  it, a union keeps it only when every part has it, and positions never set
  it. `along` is its only reader. `mirrored` was not renamed.
- **Named solids are story code.** The lemon, the hot dog and the egg are
  not built in. They are stories over the projection contract of
  `Coord.geo`, `{ project, facing?, outline? }`, with the view given as
  d3's `rotate: [λ, φ, γ]`.
- **Degree axes.** A degree axis steps by 1, 2, 5, 10, 15, 30, 45 or 90.

Chosen by the assistant and not signed off:

- **The band of `Coord.along`.** It requires `{ width }` when `y` holds
  data. When `y` is in pixels, the band is as wide as its content.
- **Labels before the path starts.** Labels before `x` = 0 stay inside the
  budget of `x`, so a path needs a lead-in as long as its widest label.

Still open:

1. **Where a coord stops.** How to write a flat group or outline under a
   coord. It goes to the scale scopes proposal, with the balloon chart and
   the glyph as its examples.
2. **The spelling of `embed`.** To be settled with renders.
3. **Containment.** Josh's observation on 2026-12-10: the bottle picture
   reads as a chart inside a bottle, but the spec reads as two siblings in
   a `layer` joined by a `ref`. The bottle gives the chart its room and its
   shape. `enclose` is the same relation with size flowing the other way:
   it fits a shape around children, and the bottle fits children into a
   shape that has its own size. A sketch, with placeholder names:

   ```js
   enclose({ shape: image({ href: bottle, h: 240 }), fill: "area" }, [
     chart(fill)
       .flow(stack({ by: "part", dir: "y" }))
       .mark(rect({ h: "amount", fill: "part" })),
   ]);
   ```

   UnitoPia (Fu et al., "contain-and-fill") has containers that hold packed
   units with no coordinate system. So the container is one idea and how
   its inside is filled is a second: continuously, by the coord the shape
   induces (`Coord.envelope`), or with units, by `pack` inside the shape.
   Open: whether this is one operator with `enclose` or a second one. To be
   drawn with hard cases (the bottle, a jar of packed units, a bubble set
   with a chart inside, a container with two charts) after #1455.

4. **Pixel spacing on an angle or a spiral.** Spacing in pixels along an
   angle or a spiral is read in angle units, so a plain spread on a spiral
   warns and drops bars.
5. **Wedges and labels.** A wedge shape under a coord is not a closed path,
   so an inset label and the automatic label color may be wrong for it.
6. **Axis titles on a spiral.** An axis title on a spiral can sit on the
   next turn.
7. **Should polar or the spiral ever read `HasVector`?** Rings of amounts
   spaced by pixels keep their angles under polar and `Coord.spiral`, not
   their lengths. It is open whether either should read the trait for that
   case.

## Files

- Prototype stories: `packages/gofish-graphics/stories/_proposals/coords/`
- Images: `proposals/coordinate-transforms/img/`
- Precedent survey: `proposals/coordinate-transforms/research/precedent.md`
