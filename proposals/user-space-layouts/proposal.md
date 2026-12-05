# Layouts in user space

A design for writing layout algorithms as GoFish code, on the smallest set of layout primitives that covers them. Every d3 layout is checked against it. (today) marks a real render on today's public API. (sketch) marks proposed syntax that does not run yet.

## Custom layouts

### Summary

- A user writes a layout operator with `createOperator`. Its `place` function returns one box for each child, and an optional `measure` function returns the operator's own size.
- A tile operator, circle packing, nested circle packing inside `enclose`, a pack of any marks, a force layout and a beeswarm are written this way on the prototype branch. Where GoFish has a built-in, the user operator draws the same picture.
- Children and operators tell each other their boxes, circles and outlines, and sizes on a scale come from the engine's own solve.

**Recommendation.** Make `createOperator` public in this shape. Land the engine fixes that stand alone first. Keep `withBounds` dropped, and offer a function as a tiling strategy as the cheaper path when only a tile's cells differ.

Each piece below carries its status.

- (decided) Josh decided it, with the date.
- (built) It runs on the prototype branch `withbounds-prototype` and is not decided.
- (proposed) It is proposed and not built.
- (open) It is an open question.

### What Josh asked, and what is decided

> My goal with layout and measure is that we should be able to write \*everything\* including our stdlib against it so I want you to try harder with integrating it. What I'm thinking of is probably closer to the SwiftUI model for custom components with their own layouts I think?

2026-11-24

> the shape of the thing I want is low-level \`measure\` and \`place\` functions with a robust DSL on top of that allowing declarative choice and branching on available size

2026-12-03

> I want to return our attention to the custom layouts we were talking about before and how to implement them eg treemap, circle packing, force layout.

2026-12-04

> this is more generally about the interfaces we allow between nodes, which is typically just AABB but also other things like circles etc

2026-12-04, on reporting an outline

> Why do we need { position: "x" } instead of just "x"? ... size is ambiguous b/c it could refer to 1D or 2D

2026-12-04, on how a channel is declared

Decided by Josh:

- (2026-12-03) The two passes are called measure and place. "Layout" means both together.
- (2026-12-04) The declarative level is `cases` on `bounds.w` and `bounds.h`, `firstFit` and `bestFit`. It is in [Branching a Layout on Its Size](https://claude.ai/artifact/QXp1zBztMG1DXpoSLZj4zQ). This tab is the low level under it.
- (2026-12-04) The low level is a `place` function that returns one box for each child, with an optional `measure`.
- (2026-12-04) Its name is `createOperator`. The engine's own factory of that name is renamed.
- (2026-12-04) `place` takes one object with named fields.
- (2026-12-04) A user operator reads and reports the same geometry the built-in operators do, more than a box.
- (2026-12-04) The circular shape for `enclose` is `Shape.disc()`.
- (2026-12-04) A node handed a box draws inside it.
- (2026-12-04) A child reports how its circle grows with the box it is given, and the built-in `pack` fits its bounds with that report.
- (2026-12-04) A circle's geometry is its ink, the fill and the stroke.
- (2026-12-04) A size on a scale follows the same scope rules as a position. The control for shared or independent scales is a separate proposal.
- (2026-12-04) A channel is declared by the name of the mark channel it behaves like: `"x"`, `"y"`, `"w"`, `"h"`, `"r"` or `"area"`.
- (2026-12-04) A tile's area stays off the shared scale for now, and issue \#1421 tracks it.
- (2026-12-04) `withBounds` is not a public operator.
- (2026-12-04) A custom operator is JavaScript only for now. Python users get the built-in operators and any operator someone publishes in JavaScript.
- (2026-12-04) The engine changes that stand alone land first, as one pull request.

### Terms

- **Operator.** A function that arranges children, e.g., `spread`, `tile` or `pack`. It works inside `.flow(...)` and over an explicit list of children.
- **Mark.** A shape that draws one thing, e.g., `rect` or `circle`.
- **Channel.** A value for each child that the operator reads, e.g., a weight. In a flow the caller gives a field name. Over a list of children the caller gives a list of numbers.
- **Scale.** The map from a data value to pixels. A position scale maps a value to a place on an axis. A size scale is the number of pixels for one unit of a data size.
- **Scope.** The part of the tree that shares one size scale. The engine finds that scale once for the whole scope.
- **Bounds.** The width and height in pixels that a parent gives an operator to lay out in.
- **Box.** A position and a size in pixels, `{ x, y, w, h }`. `x` and `y` are the top left corner.
- **Own size.** The size a child has when nothing tells it how big to be, e.g., a rect with `w: 40`. A child with no own size fills the box it is given.
- **Claim.** The size a node asks for before layout. On a scale it is a function of the size scale.
- **Enclosing circle.** The smallest circle around a node that the engine knows of.
- **Outline.** The edge of a node's shape as a list of points, at a given tolerance in pixels.
- **Trial layout.** Laying a child out at a size only to read its geometry there. The real layout happens later.

### The API at a glance

(built) The code is `createOperator.tsx` on the prototype branch.

```js
const op = createOperator({
  // optional: each channel, by the mark channel it behaves like
  channels: { weight: "area" },
  // optional: the operator's own size in pixels, and anything place reuses
  // (prototype, not decided: it also gets bounds, see "Measure with the
  // space on offer")
  measure: ({ bounds, children, options, scales }) => ({ w, h }),
  // required: one box for each child, in the operator's own pixels
  place: ({ bounds, children, options, scales, measured }) => boxes,
  // optional: the circle and outline it reports to what is around it
  geometry: ({ bounds, children, options, measured }) => ({ circle, outline }),
  // optional: the radius of its circle in a given box, before layout
  circleIn: ({ bounds, children, options, scales, measured }) => radius,
});

// in a flow: a channel is a field name
chart(seafood)
  .flow(op({ by: "species", weight: "count" }))
  .mark(rect({ fill: "species" }));

// over an explicit list of children: a channel is a list of numbers
op({ weight: [3, 2, 1] }, [a, b, c]);
```

`place` is required. It is called once the bounds are known and returns one box for each child, in order. Returning a different number of boxes is an error.

```js
// the child is laid out in a w by h box with its top left corner at x, y
const inABox = { x, y, w, h };
// the child is laid out at its own size with its top left corner at x, y
const atItsOwnSize = { x, y };
```

What each function can read about a child:

| Field                           | What it is                                                                                                                                                                                                                 |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a channel, e.g., `child.weight` | the number the caller gave for this child                                                                                                                                                                                  |
| `child.box`                     | `{ w, h }`, the child's own size in pixels. Each is `undefined` on an axis where the child has no own size                                                                                                                 |
| `child.circle`                  | its enclosing circle `{ cx, cy, r }`, with the top left corner of its own box at 0, 0. It is read by a trial layout at the child's own size, the first time it is read. Reading it on a child with no own size is an error |
| `child.outline(tolerance)`      | its outlines, in the same frame and read the same way                                                                                                                                                                      |
| `child.at({ w, h })`            | `{ box, circle, outline }` as the child would be if it were given a box of that size, by a trial layout there. Each size is laid out once                                                                                  |
| `child.circleIn({ w, h })`      | the radius of its circle if it were given that box, centered in the box, before layout. A child that cannot say is laid out there once                                                                                     |
| `child.datum`, `child.key`      | its data and its key                                                                                                                                                                                                       |

A channel may not be named `box`, `circle`, `outline`, `datum` or `key`, and that is an error when the operator is made. In `geometry` each child also has its placed box `{ x, y, w, h }`, and its circle and outline are in the operator's frame.

What each kind of channel gives:

Declared as

`scales.<name>(v)` is

Rows in a group

What the operator does on that axis

`"x"`, `"y"`

a pixel position, in the operator's frame

their mean

It reports the range of the values, so the parent's scale spans them, draws the axis and is shared with other layers. `measure` is not read on that axis. An operator has at most one position channel on each axis

`"w"`, `"h"`, `"r"`

a length in pixels, the size scale times the value

their sum

Its size grows with the size scale, so it must have a `measure`, and the scope it is in finds the scale. A tile with no `measure` is the exception in the next row

`"area"`

square pixels, the size scale squared times the value. With no `measure`, the area at which the values fill the bounds exactly

their sum

What the functions receive:

- `bounds` is `{ w, h }` in pixels. `options` is everything else the caller passed, e.g., a gap or a list of links.
- `scales` has one map for each channel, under the channel's own name. A size map is there only when the operator is on a size scale.
- `measured` is what `measure` last returned, so work done there can be used again in `place`.
- (prototype, not decided) `measure` also gets `bounds`. It is `undefined` on both axes in the first call and is the space on offer in the second, which also has the position scales. See "Measure with the space on offer".

When each optional function is needed:

- **`measure`** when the operator has a size of its own, as a pack does, or when it is on a size scale. It may leave out `w` or `h`, and then the operator fills its bounds on that axis. With no `measure` the operator fills its bounds on every axis without a position channel, as `tile` does.
- **`geometry`** when what is around the operator, e.g., an `enclose` or an outer pack, should see a shape tighter than a box. Without it the operator reports its box and the smallest circle around its children's circles.
- **`circleIn`** when the operator sits inside a pack that fits its bounds. Without it the pack lays the operator out once to find its circle.

### Examples

#### A tile operator (built)

```js
// squarifyBoxes, 34 lines: the squarify algorithm of Bruls et al., as d3
//   runs it, returning one box for each weight
// byWeight: the children's indices, largest weight first
const myTile = createOperator({
  channels: { weight: "area" },
  place: ({ bounds: { w, h }, children, scales, options: { gap = 0 } }) => {
    const ws = children.map((c) => scales.weight(c.weight));
    const order = byWeight(ws);
    const boxes = squarifyBoxes(
      order.map((i) => ws[i]),
      w,
      h
    );
    const out = [];
    order.forEach((i, k) => {
      const b = boxes[k];
      const g = gap / 2;
      const [x0, y0] = [b.x > 1e-6 ? g : 0, b.y > 1e-6 ? g : 0];
      const x1 = b.x + b.w < w - 1e-6 ? g : 0;
      const y1 = b.y + b.h < h - 1e-6 ? g : 0;
      out[i] = {
        x: b.x + x0,
        y: b.y + y0,
        w: b.w - x0 - x1,
        h: b.h - y0 - y1,
      };
    });
    return out;
  },
});

// cellOf: a filled rect with its label in the middle
chart(catches, { w: 460, h: 300 })
  .flow(myTile({ by: "label", weight: "count" }))
  .mark(cellOf);
```

![Two squarified treemaps of the fourteen largest catches, side by side and the same](img/pl-place-tile-v7.png)

_Left: **myTile**. Right: the built-in **tile** with **Tiling.squarify()**._

`weight` is an area. A tile has no `measure`, so it fills its bounds, and `scales.weight(v)` is the area at which the weights fill the bounds exactly. The two pictures agree to the pixel, as measured by the story's script.

The same operator twice in one flow is a nested treemap.

```js
chart(seafood, { w: 460, h: 300 })
  .flow(
    myTile({ by: "lake", weight: "count" }),
    myTile({ by: "species", weight: "count" })
  )
  .mark(rect({ fill: "species", stroke: "white", strokeWidth: 1 }));
```

![Two nested treemaps of the catch by lake and then species, side by side](img/pl-place-tile-nested-v7.png)

_Left: two levels of **myTile**. Right: the built-in. They differ by at most 0.83 px because the built-in rounds to whole pixels._

```js
chart(catches, { w: 460, h: 300 })
  .flow(myTile({ by: "label", weight: "count", gap: 4 }))
  .mark(cellOf);
```

![Two treemaps with white gaps between the cells, side by side](img/pl-place-tile-spacing-v7.png)

_Left: a 4 px gap from **place**. Right: the built-in with **spacing: 4**. They differ by up to 1.63 px because d3 divides the space in a different way._

```js
chart(seafood, { w: 460, h: 300 })
  .flow(
    myTile({ by: "lake", weight: "count", gap: 8 }),
    myTile({ by: "species", weight: "count" })
  )
  .mark(rect({ fill: "species", stroke: "white", strokeWidth: 1 }));
```

![Two nested treemaps with white gaps between the lakes, side by side](img/pl-place-tile-nested-gap-v7.png)

_Left: **myTile** with an 8 px gap between lakes. Right: the built-in with **spacing: 8**._

The built-in is `tile` with `Tiling.squarify()`. The user operator gives the same cells. For this case a function passed to `tile` as its tiling is less code, as the section "What this replaces" shows.

#### Circle packing with a pixel gap (built)

```js
const GAP = 3;

// packAt, 10 lines: d3's packSiblings of the radii at scale k, each grown
//   by half the gap, and d3's packEnclose of the discs themselves
// fitScale, 20 lines: the largest k whose pack fits a circle of a given
//   diameter, by doubling and then bisection
// discBoxes, 14 lines: a box 2 * k * r wide for each disc, with the pack in
//   the middle of the bounds
// packGeometry, 10 lines: the circle around the children's circles, and
//   their outlines as its own

// A child with an r is a disc on the size scale. A child with none (a
// lake: an enclose around a pack of its own) is asked for its circle.
const radiiOn = (children, scales) =>
  children.map((c) =>
    c.r !== undefined && scales.r ? scales.r(c.r) : c.circleIn({ w: 2, h: 2 })
  );

const packLayout = createOperator({
  channels: { r: "r" },
  measure: ({ children, scales, options: { gap = GAP } }) => {
    const { e } = packAt(radiiOn(children, scales), 1, gap);
    return { w: 2 * e.r, h: 2 * e.r };
  },
  place: ({ bounds: { w, h }, children, scales, options: { gap = GAP } }) => {
    const rs = radiiOn(children, scales);
    const { k, cs, e } = scales.r
      ? { k: 1, ...packAt(rs, 1, gap) }
      : fitScale(Math.min(w, h), (k) => packAt(rs, k, gap));
    return discBoxes(cs, e, rs, k, w, h);
  },
  circleIn: ({ children, scales, options: { gap = GAP } }) =>
    packAt(radiiOn(children, scales), 1, gap).e.r,
  geometry: ({ children }) => packGeometry(children),
});

const seafoodR = seafood.map((d) => ({ ...d, r: Math.sqrt(d.count) }));

chart(seafoodR, { w: 360, h: 360 })
  .flow(packLayout({ r: "r" }))
  .mark((d) => circle({ fill: lakeColor(d[0].lake), opacity: 0.85 }));
```

![Two circle packs of the catch, colored by lake, side by side](img/pl-place-pack-v7.png)

_Left: **packLayout**. The smallest gap between neighbors is 3.000 px. Right: the built-in **pack** with radii in pixels and no gap._

The discs scale to fit the bounds and the gap stays 3 px. The radius is an `r` channel. `measure` reports the size of the pack at a given size scale, the engine finds the scale at which that size fits, and `place` packs the discs at it. The mark is a circle with no size, so it fills the box it is given.

A pack sized by area declares an `"area"` channel.

```js
// size is an area: scales.size(v) is square pixels on the size scale
const areaRadii = (children, scales) =>
  children.map((c) => Math.sqrt(scales.size(c.size) / Math.PI));

const packByArea = createOperator({
  channels: { size: "area" },
  measure: ({ children, scales, options: { gap = GAP } }) => {
    const { e } = packAt(areaRadii(children, scales), 1, gap);
    return { w: 2 * e.r, h: 2 * e.r };
  },
  place: ({ bounds: { w, h }, children, scales, options: { gap = GAP } }) => {
    const rs = areaRadii(children, scales);
    const { cs, e } = packAt(rs, 1, gap);
    return discBoxes(cs, e, rs, 1, w, h);
  },
  geometry: ({ children }) => packGeometry(children),
});

// left: the user operator
chart(seafood, { w: 360, h: 360 })
  .flow(packByArea({ size: "count" }))
  .mark((d) => circle({ fill: lakeColor(d[0].lake), opacity: 0.85 }));

// right: the built-in
chart(seafood, { w: 360, h: 360 })
  .flow(pack({ spacing: GAP }))
  .mark((d) =>
    circle({ area: "count", fill: lakeColor(d[0].lake), opacity: 0.85 })(d)
  );
```

![Two circle packs of the catch sized by area, side by side and the same](img/pl-place-pack-by-area-v7.png)

_Left: **packByArea**. Right: the built-in **pack** of **circle({ area: "count" })**. Centers differ by at most 0.0011 px._

The built-in is `pack` with data sizes on the marks, which now fits its bounds on this branch (\#967, the built-in pack did not fit the size it is given). The user operator matches it within the numbers above, measured by the story's script.

#### Nested packing, as in a bubble treemap (built)

```js
const circleLake = enclose({
  shape: Shape.disc(),
  padding: 2,
  fill: "#e8eef4",
  stroke: "#9aa7b1",
});

chart(seafoodR, { w: 360, h: 360 })
  .flow(
    packLayout({ by: "lake" }),
    circleLake,
    packLayout({ by: "species", r: "r" })
  )
  .mark((d) => circle({ fill: speciesColor(d[0].species) }));
```

![Six pale lake circles, each holding a pack of species discs](img/pl-place-pack-nested-enclose-circle-v7.png)

_The gaps between the ink of the lake circles are 3 px, and each lake circle is 2 px, its padding, from its species._

A pack for each level with an `enclose` between them is the form the bubble treemap uses. The same `packLayout` runs at both levels. A lake has no `r`, so the outer pack asks it for its circle with `child.circleIn`, and the `enclose` answers with its pack's circle plus its padding and stroke.

```js
// each species' catch in hauls of at most 8 fish
const hauls = seafood.flatMap((d) =>
  Array.from({ length: Math.ceil(d.count / 8) }, (_, i) => ({
    ...d,
    r: Math.sqrt(Math.min(8, d.count - 8 * i)),
  }))
);
const circleSpecies = enclose({
  shape: Shape.disc(),
  padding: 1.5,
  fill: "white",
  stroke: "#c3ccd3",
});

// left: the user operator
chart(hauls, { w: 360, h: 360 })
  .flow(
    packLayout({ by: "lake" }),
    circleLake,
    packLayout({ by: "species", gap: 2 }),
    circleSpecies,
    packLayout({ r: "r", gap: 1 })
  )
  .mark((d) => circle({ fill: speciesColor(d[0].species) }));

// right: the built-in
chart(hauls, { w: 360, h: 360 })
  .flow(
    pack({ by: "lake", spacing: GAP }),
    circleLake,
    pack({ by: "species", spacing: 2 }),
    circleSpecies,
    pack({ spacing: 1 })
  )
  .mark((d) => circle({ r: "r", fill: speciesColor(d[0].species) })(d));
```

![Two three-level circle packs of lakes, species and hauls, side by side](img/pl-builtin-pack-fit-three-levels-beside-v7.png)

_Left: **packLayout** at three levels. Right: the built-in **pack**. Gaps are 3, 2 and 1 px as asked, and each clearance is its padding._

The built-in is the same flow with `pack`. Both take one size scale from the root, and every radius agrees to under 0.001 px, as measured by the story's script. Neither needs a trial layout.

#### Packing any marks (built)

```js
const packMarks = createOperator({
  measure: ({ children, options: { gap = GAP } }) => {
    const cs = packSiblings(
      children.map((c) => ({ r: c.circle.r + gap / 2, x: 0, y: 0 }))
    );
    const e = packEnclose(cs);
    // the circle around the children themselves, not their grown circles
    const R = Math.max(
      ...cs.map((c) => Math.hypot(c.x - e.x, c.y - e.y) + c.r - gap / 2)
    );
    return { w: 2 * R, h: 2 * R, cs, e };
  },
  place: ({ bounds: { w, h }, children, measured }) =>
    children.map(({ circle: c }, i) => ({
      x: w / 2 + measured.cs[i].x - measured.e.x - c.cx,
      y: h / 2 + measured.cs[i].y - measured.e.y - c.cy,
    })),
  geometry: ({ children }) => packGeometry(children),
});

// lakePanel: a lake's name over a small bar chart of its species, as large
//   as the lake's catch
packMarks({}, lakeNames.map(lakePanel));
```

![](img/pl-place-pack-of-marks-v7.png)

The children are six small bar charts with sizes of their own. The operator packs them by their enclosing circles and returns positions only, so each child keeps its own size. `measure` runs the pack once, and `place` reuses it through `measured`.

The built-in `pack` also packs marks by their circles. It was not compared with this picture.

#### A force layout (built)

```js
// simulate, 47 lines: link springs, repulsion between every pair, a pull
//   to the middle and walls at the bounds, from a fixed seed
const force = createOperator({
  place: ({ bounds: { w, h }, children, options: { links } }) => {
    const at = simulate(
      children.map((c) => c.circle.r),
      links ?? [],
      w,
      h
    );
    return children.map(({ circle: c }, i) => ({
      x: at[i][0] - c.cx,
      y: at[i][1] - c.cy,
    }));
  },
});

// gNode: a disc with its name in the middle, named by its id
const gEdge = ([a, b]) =>
  line({ stroke: "#9aa7b1", strokeWidth: 1.5 }, [ref(a), ref(b)]);

layer([force({ links: linkIdx }, gNodes.map(gNode))])
  .relate(() => gLinks.map((l) => gEdge(l).zOrder(-1)))
  .render(container, { w: 520, h: 300 }); // and { w: 300, h: 420 }
```

![](img/pl-place-force-wide-v7.png)

![The same graph spread across a tall box](img/pl-place-force-tall-v7.png)

_The same graph at 520 by 300 and at 300 by 420. Each size gets its own arrangement._

`place` runs the simulation inside the bounds and returns where each node ends. The links are lines between placed nodes, so they go in the `.relate` of a layer around the operator, as any line between two shapes does.

There is no built-in. Running d3-force once in a unit square and letting a scale stretch it also draws a graph, but it stretches the angles and the link lengths.

#### A beeswarm (built)

```js
const swarm = createOperator({
  channels: { x: "x" },
  measure: ({ options: { height } }) => ({ h: height }),
  place: ({ bounds: { h }, children, scales }) => {
    const done = [];
    return children.map((c) => {
      const { r } = c.circle;
      const x = scales.x(c.x);
      let y = h / 2;
      const hits = () =>
        done.some((d) => Math.hypot(d.x - x, d.y - y) < d.r + r + 1);
      for (let n = 1; hits(); n++)
        y = h / 2 + (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 2;
      done.push({ x, y, r });
      return { x: x - r, y: y - r };
    });
  },
});

const dot = (d) => circle({ r: 5, fill: lakeColor(d[0].lake) });

chart(seafood, { w: 460, h: 160 })
  .flow(swarm({ x: "count" }))
  .mark(dot)
  .render(container, { axes: true });
```

![Dots in a horizontal band over an x axis, moved up and down where they would overlap](img/pl-place-beeswarm-v7.png)

_The axis is the chart's own, and each dot sits at its count._

`x` is a position channel, so `scales.x` is the chart's own x scale and the chart draws its axis. The dots sit near the top of the plot here and in the middle once the rule below is added. That is not explained yet.

```js
const meanCount = sum(seafood.map((d) => d.count)) / seafood.length;

chart(seafood, { w: 460, h: 160 })
  .flow(swarm({ x: "count" }))
  .mark(dot)
  .layer(rect({ x: datum(meanCount), w: 2, fill: "#333" }))
  .render(container, { axes: true });
```

![The same beeswarm with a dark vertical rule at the mean count](img/pl-place-beeswarm-with-rule-v7.png)

_The rule is a second layer on the same x scale. Its position matches **scales.x(mean)** exactly._

```js
chart(seafood, { w: 460, h: 352 })
  .flow(
    spread({ by: "lake", dir: "y", spacing: 8 }),
    swarm({ x: "count", height: 52 })
  )
  .mark(dot)
  .render(container, { axes: true });
```

![Six rows of beeswarms, one for each lake, over one shared x axis](img/pl-place-beeswarm-facets-v7.png)

_A beeswarm in each row of a **spread**, on one x axis. Each row is given 52 px with the **height** option._

```js
// swarm is the operator above, unchanged
chart(seafoodR, { w: 460, h: 200 })
  .flow(swarm({ x: "count" }))
  .mark((d) => circle({ r: "r", fill: lakeColor(d[0].lake) })(d))
  .render(container, { axes: true });
```

![A beeswarm whose dots are sized by their counts, over an x axis](img/pl-place-beeswarm-sized-v7.png)

_The radius is data on the mark. The operator is unchanged, every dot is on one size scale, and the end dots stay inside the axis._

The `height` option is there because `measure` cannot see the width it will get, so it cannot work out how tall the swarm will be. The section "Measure with the space on offer" tries to remove it, and issue \#1424 tracks the fix.

There is no built-in. The nearest is `scatter` with a strategy from the `Overlap` family, which was not compared.

### What nodes tell each other

(built) These are the kinds of geometry a node can report, who reports each, and who reads it.

| Kind                                 | Reported by                                                                                                                                                    | Read by                                                                    |
| ------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------- |
| Box                                  | every node                                                                                                                                                     | every operator, and everything that falls back from an outline             |
| Enclosing circle                     | ellipse, polygon, `pack`, `enclose`, user operators, and any node with children by default. Other nodes use the circle around their box                        | `pack`, scatter overlap, user operators                                    |
| Circle in a given box, before layout | marks, `enclose` with `Shape.disc()`, `pack`, user operators with `circleIn`. Other nodes are laid out once to find out                                        | `pack`, user operators                                                     |
| Outline                              | rect, ellipse, polygon, text, region, band, arrow, connect, the region operators, `pack`, `enclose`, user operators with `geometry`. Other nodes use their box | `enclose`, the region operators, label placement, tooltips, user operators |
| Cross section                        | band                                                                                                                                                           | tests only                                                                 |
| Points along a row                   | band, as a line                                                                                                                                                | tooltips                                                                   |

A pack that fits its bounds rests on two rules, both decided.

- **A node handed a box draws inside it.** A `rect` already did. An `enclose` now lays its members out in the box less its padding.
- **A node reports its circle in a given box before layout.** A mark with a pixel size reports that size. A mark with a data size reports the size scale times its value. A mark with no size reports half the smaller side of the box. An `enclose` reports its member's answer plus its padding. Each adds its stroke, because a circle is measured around its ink.

(open) `circleIn` says only a radius, and it assumes the circle is centered in the box. A node whose circle is off center, or whose shape is not round, has to be laid out to find out. An outline before layout has no form yet.

### Scales

(built) A channel's scale comes from the engine's own solve, the one that sizes a bar chart. By default a scope shares one size scale, so a fish is the same size in every lake. The built-in `pack` and a user operator behave alike.

The control an author writes for shared or independent scales is the separate proposal [Scale Scopes](https://claude.ai/artifact/ATwLwN4SibWUXt6orQEfNr). On this branch `scales: "independent"` on `pack`, `spread` and a user operator is only a stand-in that draws the second picture below. It is not part of this proposal.

One scale, the default. The code is the three-level flow above.

![Two three-level packs of lakes, species and hauls, side by side, with fish the same size in every lake](img/pl-scope-shared-v7.png)

_Left: the user operator. Right: the built-in._

```js
// the three-level flow above, with a stand-in option on the outer pack
chart(hauls, { w: 360, h: 360 })
  .flow(
    packLayout({ by: "lake", scales: "independent" }),
    circleLake,
    packLayout({ by: "species", gap: 2 }),
    circleSpecies,
    packLayout({ r: "r", gap: 1 })
  )
  .mark((d) => circle({ fill: speciesColor(d[0].species) }));

// the built-in takes the same option
pack({ by: "lake", spacing: GAP, scales: "independent" });
```

![Two three-level packs in which every lake circle is the same size and full](img/pl-scope-independent-v7.png)

_A scale for each lake. Left: the user operator. Right: the built-in._

(2026-12-04) A tile's area is not on a shared scale. The engine's solve works with one length on each axis, and a tile fills a box of any shape, so it has only an area to report. With a gap between lakes, each lake loses a different share of its box, and a unit of catch is a slightly different area in each lake. Issue \#1421 (a nested tile with gaps does not keep one area scale) tracks the fix, an area claim in the solve.

| Nested tile                      | Square pixels for one unit of catch |
| -------------------------------- | ----------------------------------- |
| `myTile`, no gap                 | 210.05 in every lake                |
| `myTile`, 8 px gap between lakes | 192 to 200                          |
| Built-in `tile`, 8 px gap        | 195 to 200                          |

### How much code

Example

The operator

With the helpers it needs

The built-in

`myTile`, with the gap

32

70, of which 34 are `squarifyBoxes`

`tile.tsx`, 333, for every tiling. d3 does the squarify

`packLayout`

21

82

`pack.tsx`, 241, for pixel sizes, data sizes and the fit to its bounds

`packByArea`

17

54

`packMarks`

21

32

`force`

18

71, of which 47 are `simulate`

none

`swarm`

22

22

none

How I counted. The lines come from `CustomLayouts.stories.tsx` as it is on the branch now. A line counts when it is not blank, not a `//` comment and not inside a `/* */` comment. TypeScript annotations are counted as they stand in the story, so the code on this page is a few lines shorter. The pack helpers are `packAt` (10), `fitScale` (20), `discBoxes` (14), `packGeometry` (10), `radiiOn` (6) and `GAP`. `packAt` has one line that counts packs for the story's log, and `fitScale` has a 5 line warning. d3's `packSiblings` and `packEnclose` are not counted, because the built-in calls them too. The built-in files are counted the same way. The engine side, `createOperator.tsx`, is 483 lines.

### What this replaces and what it does not

(2026-12-04) `withBounds` is not a public operator. Each example on the tab "Dropped: withBounds" is written another way now.

| Example with `withBounds`                            | Written now with                                                      |
| ---------------------------------------------------- | --------------------------------------------------------------------- |
| A treemap split, at two sizes                        | `cases` on `bounds.w`                                                 |
| Small multiples in as many columns as fit            | `cases` on `bounds.w`                                                 |
| A full chart from 400 pixels, a sparkline below that | `cases` on `bounds.w`                                                 |
| A legend beside the plot if it fits, below if not    | `firstFit`                                                            |
| A binary treemap as a recursive function             | `createOperator`, or a function as a tiling strategy                  |
| Squarify, beside the built-in                        | `createOperator` (`myTile` above), or a function as a tiling strategy |
| A force layout inside the bounds                     | `createOperator` (`force` above)                                      |
| A slice and dice treemap with shares only            | `stack` with its `size` shares, on main                               |
| A row pitched by its widest child                    | a plain function that returns a layer with constraints                |
| One box with its own scale, beside an ordinary chart | a nested chart, whose control is in Scale Scopes                      |

(built) **A function as a tiling strategy.** When only a tile's cells differ, the user passes a function to the built-in `tile` as its tiling. The function gets the weights in order and the size, and returns one ring, a list of corner points, for each weight. This took a few lines in `tile.tsx`, and the function gets the operator's sorting and nesting for free.

```js
// mySquarify, 31 lines: the same squarify, returning one ring (a list of
//   corner points) for each weight
const mySquarify = (region, weights, { size }) => rings;

chart(catches, { w: 460, h: 300 })
  .flow(tile({ by: "label", size: "count", tiling: mySquarify }))
  .mark(cellOf);
```

(open) `spacing` and `padding` do nothing for a user function yet, because only a built-in strategy applies them. This belongs with issue \#1101 (one way to extend every strategy family, with a user function as the escape hatch). I recommend both paths. A function as a strategy covers a new algorithm inside an existing operator, and `createOperator` covers a new operator.

### Changes to the engine on this branch

From the commit log of `withbounds-prototype`. "Stands alone" means it could land before custom layouts.

(2026-12-04) The changes that stand alone land first, as one pull request. A draft pull request is being prepared and has no number yet.

| Change                                                                                                              | Why it was needed                                                                                        | Stands alone                       | Existing stories moved                                      |
| ------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------- | ---------------------------------- | ----------------------------------------------------------- |
| A circle with a data position and a data size spans an interval, as a rect does (\#1417)                            | a circle pack drew past the canvas                                                                       | yes                                | none                                                        |
| A layout clears its node's record of its box first                                                                  | a trial layout fixed the box the real layout writes                                                      | yes                                | none                                                        |
| `tile` takes a plain function as its tiling                                                                         | the cheaper path for a new tiling                                                                        | yes, with \#1101                   | none                                                        |
| `enclose` lays its members out in its box less its padding                                                          | nested packs had 2 px gaps where 3 were asked                                                            | yes                                | none                                                        |
| `Shape.disc()` for `enclose`                                                                                        | a circle around each group in a bubble treemap                                                           | yes                                | none                                                        |
| A circle's geometry includes its stroke                                                                             | gaps are measured between the ink                                                                        | yes                                | Enclose/Shapes/Hyperedges moves 0.75 px                     |
| A node reports its circle in a given box before layout (`circleIn`)                                                 | a fitted pack needs it without trial layouts                                                             | yes                                | none                                                        |
| The built-in `pack` fits its bounds when marks have data sizes (\#967)                                              | the same picture as the user pack                                                                        | yes                                | none                                                        |
| `pack` claims its diameter as a function of the size scale, and the engine's solve finds the scale                  | one size scale through nested packs, built-in or user                                                    | yes                                | none                                                        |
| A node that gives each child a box of its own fills exactly where its own claim gives no size. This replaced a hook | one rule for `tile` and user operators                                                                   | yes                                | the prototype story LayoutBranching/BarLabelsChooseFit only |
| `createOperator`, with the engine's internal factory renamed `createFlowOperator`                                   | the API                                                                                                  | no                                 | none                                                        |
| `scales: "independent"` on `pack`, `spread` and `createOperator`                                                    | a stand-in to show the second behavior                                                                   | no, the control is in Scale Scopes | none                                                        |
| Operators built over built nodes resolve in the call, with no wait (\#1334)                                         | `withBounds` built a layout during placement. I have not checked whether `createOperator` still needs it | yes                                | none                                                        |
| `.relate` also hands its callback the children by position                                                          | a `withBounds` round                                                                                     | yes                                | none                                                        |
| `createOperator` asks `measure` again in the layout pass, with the bounds on offer (prototype, not decided)         | a beeswarm in rows with no `height` option                                                               | no                                 | none                                                        |

Declared shortcuts, each with what the right version needs:

- **The size claim of `pack` is sampled.** A pack's diameter is not a straight line in the size scale when the gap is in pixels, so the prototype samples it into a line of straight pieces. The right version needs the solver to accept any function that only grows.
- **`claimsDataSizes`.** A node sets this option to say that the size scale in its claim comes from data, and `pack` and `createOperator` set it. The right version has the engine see where the scale in a claim comes from, so no node has to say it.
- **A tile's area scale is its own box's.** Issue \#1421.
- **`Shape.disc()` is not in the table of strategies** that crosses to Python, so it has no Python form yet.
- **`withBounds` is still in the code.** Dropping it means deleting `withBounds.tsx` and its stories.

### Precedent

Each card was checked against the documentation it links to, on 2026-12-04, unless it says "from memory".

#### SwiftUI `Layout`

```swift
struct MyLayout: Layout {
  func sizeThatFits(proposal: ProposedViewSize,
                    subviews: Subviews, cache: inout Cache) -> CGSize
  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize,
                     subviews: Subviews, cache: inout Cache)
  // subview.place(at:anchor:proposal:), subview[MyKey.self]
}
```

- **Author decides.** "Returns the size of the composite view, given a proposed size and the view's subviews", and "Assigns positions to each of the layout's subviews".
- **System decides.** The proposal passed in. A `ProposedViewSize` has an optional width and height. Zero asks for the minimum size, infinity for the maximum, and unspecified for the ideal size.
- **Child data.** `LayoutValueKey`, set on a view with `layoutValue(key:value:)` and read with `subview[Key.self]`.
- **Shared work.** `makeCache`, "storage for calculated data that you share among the methods", passed in-out to both. Only data derived from the layout and its subviews may go in it.
- **What a child reports.** `sizeThatFits`, `dimensions(in:)` with its alignment guides, `spacing` and `priority`. No circle.

[Layout](https://developer.apple.com/documentation/swiftui/layout), [LayoutSubview](https://developer.apple.com/documentation/swiftui/layoutsubview), [ProposedViewSize](https://developer.apple.com/documentation/swiftui/proposedviewsize), [LayoutValueKey](https://developer.apple.com/documentation/swiftui/layoutvaluekey)

#### CSS Layout API

```js
registerLayout(
  "my-layout",
  class {
    static inputProperties = ["--gap"];
    static childInputProperties = ["--weight"];
    async intrinsicSizes(children, edges, styleMap) {
      /* min and max */
    }
    async layout(children, edges, constraints, styleMap) {
      const fragments = [];
      for (const child of children) {
        const f = await child.layoutNextFragment({ availableInlineSize: 100 });
        f.inlineOffset = 0;
        f.blockOffset = 0; // the author places it
        fragments.push(f);
      }
      return { autoBlockSize: 100, childFragments: fragments };
    }
  }
);
```

- **Author decides.** `intrinsicSizes` returns the minimum and maximum content sizes. `layout` lays out each child with `layoutNextFragment`, sets each fragment's offsets, and returns the fragments and its own size.
- **System decides.** The `LayoutConstraints` passed to `layout`, which hold the available size and a fixed size when there is one.
- **Child data.** `childInputProperties`, CSS properties read from each child's `styleMap`.
- **Shared work.** None between the two functions. A fragment can carry `data` up to its parent.
- **What a child reports.** A fragment with its size. No circle.
- **Status.** An Editor's Draft dated 27 November 2026, "work in progress". It runs in Chrome only behind the Experimental Web Platform features flag, from a search result, not checked in a browser.

[CSS Layout API Level 1](https://drafts.css-houdini.org/css-layout-api/)

#### Flutter `CustomMultiChildLayout`

```text
class MyDelegate extends MultiChildLayoutDelegate {
  void performLayout(Size size) {
    final s = layoutChild(id, BoxConstraints.loose(size)); // once per child
    positionChild(id, Offset(x, y));
  }
  Size getSize(BoxConstraints constraints);  // cannot read the children
}
```

- **Author decides.** `performLayout` "must call layoutChild exactly once for each child", and `positionChild` sets "the child's origin".
- **System decides.** The rule on the constraints page is "Constraints go down. Sizes go up. Parent sets position."
- **Child data.** Each child is wrapped in a `LayoutId`.
- **Shared work.** Measuring and placing are one function, so local variables carry over.
- **Limit.** "The size of the layout cannot depend on layout properties of the children." A full `RenderBox` lifts this, from memory.

[MultiChildLayoutDelegate](https://api.flutter.dev/flutter/rendering/MultiChildLayoutDelegate-class.html), [Understanding constraints](https://docs.flutter.dev/ui/layout/constraints)

#### Jetpack Compose `Layout`

```text
Layout(content) { measurables, constraints ->
  val placeables = measurables.map { it.measure(constraints) } // once each
  layout(width, height) {
    placeables.forEach { it.placeRelative(x, y) }
  }
}
```

- **Author decides.** In the page's three steps, it measures the children, decides its own size and places the children.
- **System decides.** The `constraints` from the parent, a minimum and maximum width and height.
- **Child data.** `layoutId` and parent data on a modifier, from memory.
- **Shared work.** One lambda measures and places.
- **Rule.** "Compose UI does not permit multi-pass measurement." Intrinsic measurements let a parent "query children before they're actually measured", and a custom layout may override them, which must "match what measure does".

[Custom layouts](https://developer.android.com/develop/ui/compose/layouts/custom), [Intrinsic measurements](https://developer.android.com/develop/ui/compose/layouts/intrinsic-measurements)

#### Android `ViewGroup`

```text
override fun onMeasure(widthSpec: Int, heightSpec: Int) {
  measureChildWithMargins(child, widthSpec, 0, heightSpec, 0)
  setMeasuredDimension(w, h)
}
override fun onLayout(changed: Boolean, l: Int, t: Int, r: Int, b: Int) {
  child.layout(left, top, right, bottom)
}
```

- **Author decides.** `onMeasure` asks "all children to measure themselves", and `onLayout` positions them.
- **System decides.** The measure specs passed in.
- **Child data.** `LayoutParams`, "custom per-child layout information".

[ViewGroup](https://developer.android.com/reference/android/view/ViewGroup)

#### Yoga measure functions

```js
// only on a leaf node: the size of content another system lays out
node.setMeasureFunction((width, widthMode, height, heightMode) => ({
  width: textWidth,
  height: textHeight,
}));
```

- **Author decides.** The size of a leaf whose content another system lays out.
- **System decides.** "The available space in each axis if constrained", with a mode for each axis: exactly, at most, or undefined.
- **Limit.** Only leaf nodes delegate this way, so it is the measure half only.

[External layout systems](https://www.yogalayout.dev/docs/advanced/external-layout-systems)

#### d3-hierarchy and d3-force

```js
d3.treemap()
  .size([w, h])
  .tile((node, x0, y0, x1, y1) => {
    // set x0, y0, x1, y1 on each of node.children
  });
d3.pack().size([w, h]).padding(3)(root); // sets node.x, node.y, node.r
d3.forceSimulation(nodes).force("charge", d3.forceManyBody()).tick(300);
```

- **Author decides.** A tiling function with the signature `(node, x0, y0, x1, y1)`, which sets the corners of each child. A force is "a function that modifies nodes' positions or velocities".
- **System decides.** The size given to `treemap` or `pack`. `pack` scales the radii to fit when no radius is given, and its padding is then "approximate".
- **Child data.** `node.value` from `root.sum`, or a radius accessor.
- **What a child reports.** Nothing. The layout writes numbers on the data.

[treemap](https://d3js.org/d3-hierarchy/treemap), [pack](https://d3js.org/d3-hierarchy/pack), [simulation](https://d3js.org/d3-force/simulation)

#### Observable Plot initializers

```js
Plot.dot(data, {
  x: "count",
  initializer: (data, facets, channels, scales, dimensions) => ({
    data,
    facets,
    channels: { y: { value: yInPixels } },
  }),
});
```

- **Author decides.** New channels in screen space. An initializer is "called after the scales have been computed" and receives the data, the facets, the channels, the scales and the dimensions.
- **System decides.** The scales and the plot's dimensions.
- **Child data.** The mark's channels.
- **Note.** Plot's `dodge`, a beeswarm, is an initializer.

[Transforms](https://observablehq.com/plot/features/transforms), read from its source in the Plot repository because the page refused automated requests

#### Vega custom transforms

- A transform is added to the `vega.transforms` registry and needs a `Definition` property. Vega's layout transforms, e.g., `pack` and `force`, write positions on the data, as d3's do, from memory.

[Extensibility](https://vega.github.io/vega/docs/api/extensibility/)

#### What the precedent says

1.  **Every UI system hands measure the space on offer, and ours does not.** SwiftUI passes a proposed size, Compose and Flutter pass constraints, the CSS Layout API passes the available size, Android passes measure specs and Yoga passes the available space. `measure` here gets the children, the options and the scales only. The beeswarm shows the cost. Its height depends on its width, so it has to be told its height with an option. The section "Measure with the space on offer" tries the change.
2.  **Returning boxes agrees with the CSS Layout API and d3.** SwiftUI, Compose, Flutter and Android place a child by calling a method on it. The CSS Layout API sets offsets on fragments and returns them, and d3 writes numbers on the data. `place` returning boxes is the second kind, so it has no effects and the engine does the placing.
3.  **Sharing work between the two passes is common, and ours is the light form.** SwiftUI has a cache that both functions receive. Compose and Flutter measure and place in one function. The CSS Layout API shares nothing. Here `measure` returns the shared value and `place` receives it as `measured`, with no third function.
4.  **Only Plot passes scales to a layout.** In the UI systems a child carries a raw value, e.g., a `LayoutValueKey`, `LayoutParams` or a CSS property. Plot's initializer gets the scales after they are made, and `dodge` is a beeswarm written that way. Channels that come with a scale are the part of this API that is about visualization, and Plot is its precedent.
5.  **Children report a box elsewhere, and measuring twice is limited.** No system checked has a child report a circle or an outline. SwiftUI and Compose add alignment guides. Compose forbids measuring a child twice and offers intrinsic measurements instead, and Flutter lays out each child exactly once. `circleIn` matches an intrinsic measurement, a question asked before layout. `child.at`, a trial layout at any size and any number of times, is what Compose forbids, which bears on whether it stays public.

### Open questions

#### Python

(2026-12-04) JavaScript only for now. Python users get the built-in operators and any operator someone publishes in JavaScript.

The reason is that a layout function runs during layout, which is synchronous. The Python bridge is not, so the function cannot be a Python callback as `derive`'s is. A callback bridge, which would need a synchronous call into Python, and a small expression form for `place` that serializes were the other choices.

#### What nodes tell each other

(open) Beyond a radius centered in the box, there is no form for a circle off center or an outline before layout. Packing shapes that are not round would need one.

#### The surface

- (open) Whether `child.at` stays public. It is the general tool when a radius is not enough, and it is the repeated measuring that Compose forbids.
- (open) The name `createFlowOperator` for the engine's own factory. It is internal, so only the code sees it.
- (open) A channel named `at` or `circleIn` is not rejected today, and it would hide the child's own field.
- (open) No size legend is drawn for a shared or an independent size scale.

#### Not tested

- A custom operator inside `firstFit` or `bestFit`.
- Polar and the other coordinate transforms.
- Position channels on both axes at once.
- `w` or `h` on an axis that also has a position channel.
- `measure` on an axis with a position channel. It is not read there today.
- The axis title for a position channel. The code sets one, but the beeswarm pictures show none on x.
- Labels, tooltips and transitions on the children.

### Measure with the space on offer (built)

**Decided by Josh on 2026-12-04.** `measure` stays without a size. The form tried below is not the API. It stays on the branch as evidence for issue \#1424, which asks the engine to solve one axis before it asks for sizes on the other.

SwiftUI, the CSS Layout API, Flutter and Compose all hand `measure` the space on offer (see the cards in "Precedent"). Here `measure` got no size, so a beeswarm in rows had to be told `height: 52`.

#### What the engine knows, and when

A claim is the size a node asks for before layout. It is a number of pixels, or a function of the size scale on the same axis, or nothing, which means the node fills what it is given. The engine works in two passes.

- **The size pass.** The engine collects every node's claim, from the leaves up, before it finds any scale. This is where `measure` ran. The width on offer is not known yet, and neither is `scales.x`, because the engine finds the x scale from these claims afterwards (`ScopeRegistry.fit`).
- **The layout pass.** From the root down, each node is handed its bounds and its scales. In a `spread` on y, every row gets the whole plot width and the same x scale. In a `spread` on x, each column gets its share of the width.
- **A second moment already exists.** A layer lays out its children first, and then places them by the boxes they were laid out at, not by their claims. So a child may settle its height in the layout pass and its parent stacks it at that height. Nothing used this before. No text wraps to a width today.

The swarm's height depends on the x scale. A claim on y can only be a function of the size scale on y, so the size pass has no way to say "this tall at that x scale". That rules out returning a function of the offered size from `measure`. What fits is to ask `measure` again once the bounds and the x scale are known.

#### The API tried

(prototype, not decided) `measure` receives `bounds` and is called twice.

- In the size pass, `bounds.w` and `bounds.h` are `undefined`, and `scales` has no position scales.
- In the layout pass, `bounds` is what the parent offers and `scales` has the position scales. On an axis where the first answer gave no size, and that has no position channel, the size the second answer gives is the operator's size there.

<!-- end list -->

```js
// swarmStack, 18 lines: moves each dot up or down from 0 until it
//   overlaps no dot placed before, and returns { h, top, dots }
const swarm = createOperator({
  channels: { x: "x" },
  // the first call has no x scale yet, so it claims no height;
  // the second call has the x scale, so it returns the stack's height
  measure: ({ children, scales }) =>
    scales.x === undefined ? {} : swarmStack(children, scales.x),
  place: ({ measured: { top, dots } }) =>
    dots.map(({ x, y, r }) => ({ x: x - r, y: y - top - r })),
});
```

#### Rows that size themselves

```js
chart(seafood, { w: 460 })
  .flow(
    spread({ by: "lake", dir: "y", spacing: 8 }),
    swarm({ x: "count" }) // no height option
  )
  .mark(dot)
  .render(container, { axes: true });
```

![Six rows of beeswarms over one x axis; the rows for Lake C and Lake D are taller because two dots stack](img/pl-place-beeswarm-self-sized-rows-v8.png)

_Lake C and Lake D have two dots that would overlap, so their rows are two dots tall. The others are one dot tall. The chart is 150 px tall._

#### The same, narrower

```js
chart(seafood, { w: 240 }) // the same, narrower
  .flow(spread({ by: "lake", dir: "y", spacing: 8 }), swarm({ x: "count" }))
  .mark(dot)
  .render(container, { axes: true });
```

![The same six rows at 240 px wide; more rows have stacked dots](img/pl-place-beeswarm-self-sized-rows-narrow-v8.png)

_At 240 px the dots are closer together, so Lake A, Lake E and Lake F stack too. The chart is 167 px tall._

#### Side by side

```js
// each lake in a column of its own, with its own x scale
chart(seafood, { w: 460 })
  .flow(spread({ by: "lake", dir: "x", spacing: 12 }))
  .mark((d) =>
    chart(d)
      .flow(swarm({ x: "count" }))
      .mark(dot)
  )
  .render(container, { axes: true });
```

![Six small beeswarms side by side, one for each lake, some three dots tall](img/pl-place-beeswarm-self-sized-columns-v8.png)

_Each column is a sixth of the width, so the dots stack higher, up to three in Lake D and Lake F._

Each lake is a chart of its own here. A position channel directly inside a `spread` on the same axis gets no x scale from the spread, and that is an error today, with or without this change.

#### With a height for the chart

```js
chart(seafood, { w: 460, h: 352 }) // a height for the whole chart
  .flow(spread({ by: "lake", dir: "y", spacing: 8 }), swarm({ x: "count" }))
  .mark(dot)
  .render(container, { axes: true });
```

![The same rows as without a height: the chart is 150 px tall, not 352](img/pl-place-beeswarm-self-sized-rows-given-height-v8.png)

_The chart was asked to be 352 px tall and is 150 px tall, with no warning._

The spread planned its rows in the size pass, when each row claimed nothing and so would fill a share of 352 px. In the layout pass each row took its own height instead, and the spread stacked them at those heights.

#### What it costs

- `measure` runs once more each time the operator is laid out. A pack that is not on a size scale now runs its packing once more. No existing story changed: the 19 `Place` stories and the built-in pack and scope stories give the same output before and after.
- An author has to know one rule. The first call has no bounds and no position scales. To size an axis from the bounds, return no size on that axis in the first call. A size given in the first call is kept, and the second answer then only reaches `place` as `measured`.
- The parent's plan does not see the new size. Anything that reads claims before layout sees an operator that fills: the root's canvas, a chart's own height as the last render shows, and a choice such as `firstFit` that tests whether its content fits.

The right fix is for the size pass to find the x scale before it asks for heights, as CSS works out a block's width before its height. That means claims on y are made after the x scales are solved. It is an engine change to the order of the passes, and a scale that a node finds only during layout (a chart with its own size) makes it harder.

#### How it relates to `circleIn` and `child.at`

- `circleIn` is a parent asking a child, before layout, the radius it would have in a box of any size. A parent may ask many sizes.
- `child.at` is a trial layout of a child in a box of any size.
- `measure` with `bounds` is the operator answering once, during its own layout, for the bounds it was given. No parent can ask it.

They overlap in part. All three answer "how big, given this box". They are two different things today because they run at different moments and for different callers. A parent that wants a child's height for a width before layout, as `firstFit` would, needs the box form of `circleIn`. If that query were built, `measure` with `bounds` could be how a user operator answers it, and `circleIn` would be the same query asking for a circle.

#### What did not work

- A function of the offered size, returned from the size pass. A claim on y cannot depend on the x scale.
- A chart's own height, which the self-sized rows override with no warning.
- A swarm inside `firstFit` is not tested. `firstFit` is not in the library on this branch, and it would see the swarm as filling.

### Questions for Josh

Nothing is open. The last three were decided on 2026-12-04.

- For Python, a custom operator is JavaScript only for now.
- The engine fixes that stand alone land first as one pull request.
- `measure` stays without a size, and issue \#1424 tracks solving one axis before the other.

### Related issues

- \#485: a layout core of relations, with user solvers as tactics.
- \#1101: one way to extend every strategy family, with a user function as the escape hatch.
- \#631: whether the constraint engine can host treemap, tree, pack, Sankey and graph layouts.
- \#806: layout by choice, and layout theories that cooperate.
- \#967: the built-in pack does not fit the size it is given. Fixed on this branch for data sizes.
- \#1417: a circle with a data position and a data size counts only its position. Fixed on this branch.
- \#1056: whether the chart is the only root of a continuous space. It owns the question of shared and independent scales with Scale Scopes.
- \#1421: a nested tile with gaps does not keep one area scale.
- \#1424: a node cannot ask for a height that depends on its width, so the engine should solve one axis before the other.

### How this got here

- Earlier rounds tried relate and arrange, then `withBounds`, a function from the bounds to a layout. Both tabs are kept as records.
- Branching on size moved to `cases`, `firstFit` and `bestFit`, which left this tab the low level.
- The examples then drove the rest. The gap in nested packs led to the rule for `enclose`, and the shared fish size led to Scale Scopes.

## Dropped: withBounds

Decided 2026-12-04: `withBounds` is not a public operator. This tab is kept as a record.

### What this tab is

This tab shows a prototype of one way to write layouts in user code. The maintainer asked to see every API first and the examples straight after, and said "I'm not sure we've found the right abstraction yet". So the tab has four parts in that order: the APIs, the examples, the places where the design did not fit, and the reasoning.

The prototype is on the branch `withbounds-prototype`. Every picture is a render of the code under it, made on that branch. The existing stories were compared with the proposal branch, and the result is in the note under this paragraph.

All 748 existing stories render the same normalized DOM and the same layout warnings as on the proposal branch (`pnpm capture-diff` against commit 9d9b245cb). The 17 stories on this tab are the only additions. The unit tests and the type check pass.

Three things are decided, all by the maintainer.

- The two passes are called measure and place. "Layout" means both together.
- A node whose size cannot be written as a function of the scale gets its own scale and fits itself in its bounds.
- A layout that depends on its bounds is written with `withBounds`, and its function only arranges the children it is given.

### Every API

There are four. The first is on main today.

| API                                                                                                                     | What it is                                                                                                                                                                                                                                                                                   | State       |
| ----------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------- |
| `layer(children).relate(fn)` with `Constraint.align`, `Constraint.distribute`, `Constraint.position`, `Constraint.nest` | Constraints among the children of one layer. `spread`, `stack`, `scatter` and `table` are functions that return this. The engine derives both passes from the constraints, so the author writes neither. The callback receives the children by name and, in the prototype, also by position. | (today)     |
| `measure(child)`                                                                                                        | Returns the child's size as `{ w, h }`. Each is a length, which is a size that may depend on the scale. Lengths have `.add(n)`, `.sub(n)`, `.times(n)` and `maxLength(...lengths)`. An author uses them inside constraints.                                                                  | (prototype) |
| `withBounds(children, fn, { w, h })`                                                                                    | A node whose arrangement is computed from its bounds. `fn(bounds, children, { fits })` runs during place. `bounds` is `{ w, h }` in pixels. It returns an ordinary layout of the children, or one of them. The size option is optional.                                                      | (prototype) |
| `choose(children, alternatives)`                                                                                        | Takes the first alternative that fits. The prototype's version is eight lines of user code on top of `withBounds`, and it will be replaced by a node kind of its own. See "How a full `choose` would be built" below.                                                                        | (prototype) |

`fr(n)` and `percent(n)`, both on main, give a child a share of its parent's bounds without any function.

```ts
function measure(child: Child): { w: Length; h: Length };
function maxLength(...lengths: Length[]): Length;

function withBounds(
  children: Child[],
  fn: (
    bounds: { w: number; h: number },
    children: Child[],
    tools: { fits: (layout: Layout) => boolean }
  ) => Layout,
  options?: { w?: number; h?: number }
): Layout;
```

What `withBounds` does:

- From outside it is one box. It fills the bounds its parent gives it, or takes the size in its options. It has its own scale, so nothing inside shares a scale with anything outside.
- Inside, the layout that `fn` returns is solved by the usual rules once the bounds are known. Children inside share a scale with each other when the returned operators say so.
- The children are built up front and passed in, so the engine's earlier steps (colors, names, axes, labels) have already seen them. `fn` may not create marks. The prototype throws if the returned layout has a leaf that was not passed in.
- A child that `fn` leaves out is not drawn.
- `fits(layout)` is true when the fixed parts of a layout, the parts that do not shrink with the scale, fit the bounds.

The callback receives the children because a mark is a recipe. `rect({...})` does not return a node. It returns a function that builds a node when a parent uses it, and each use builds a new node. So the list holds recipes, and the callback receives the nodes that were built from them. `.relate` has the same shape for the same reason. Its callback receives the children by name, which suits a chart with many named parts, and by position, which suits a helper function that takes an array.

### The examples

#### A treemap split, at two sizes (prototype)

![Lake B and the other lakes side by side in a wide box](img/wb-split-wide.png)

_420 by 200_

![Lake B above the other lakes in a tall box](img/wb-split-tall.png)

_200 by 360_

```js
const binarySplit = () =>
  withBounds([cell(lakes[0]), cell(others)], ({ w, h }, [a, b]) =>
    split(w >= h ? "x" : "y", [lakes[0].count, others.count], [a, b])
  );

// Children along dir, each with its weight's share of the length.
const split = (dir, weights, children) =>
  stack(
    {
      dir,
      reverse: dir === "y",
      size: weights.map((w) => v(w / sum(weights))),
    },
    children
  );
```

The same node splits along x in a wide box and along y in a tall one.

#### A binary treemap as a recursive function (prototype)

![](img/wb-binary-treemap.png)

```js
const binaryTreemap = (items) => {
  if (items.length === 1) return cell(items[0]);
  const half = total(items) / 2;
  let k = 1;
  for (let i = 1; i < items.length; i++)
    if (
      Math.abs(total(items.slice(0, i)) - half) <
      Math.abs(total(items.slice(0, k)) - half)
    )
      k = i;
  const [first, second] = [items.slice(0, k), items.slice(k)];
  return withBounds(
    [binaryTreemap(first), binaryTreemap(second)],
    ({ w, h }, [a, b]) =>
      split(w >= h ? "x" : "y", [total(first), total(second)], [a, b])
  );
};
```

Each split is its own `withBounds` node, so each one reads its own bounds.

#### Small multiples in as many columns as fit (prototype)

![Six bar chart panels in three columns](img/wb-multiples-wide.png)

_520 wide, 3 columns_

![Six bar chart panels in two columns](img/wb-multiples-narrow.png)

_340 wide, 2 columns_

```js
const smallMultiples = () =>
  withBounds(lakeNames.map(panel), ({ w }, panels) => {
    const cols = Math.max(1, Math.floor(w / 165));
    const rows = [];
    for (let i = 0; i < panels.length; i += cols)
      rows.push(panels.slice(i, i + cols));
    return spread(
      { dir: "y", spacing: 16, alignment: "start" },
      rows.map((row) =>
        spread({ dir: "x", spacing: 16, alignment: "start" }, row)
      )
    );
  });
```

The panels share one y scale, because the spreads that `fn` returns put them in one layout.

#### A full chart from 400 pixels, a sparkline below that (prototype)

![Stacked bar chart of the catch by lake, with axes](img/wb-full-chart.png)

_520 by 260_

![A thin blue line of the catch by lake](img/wb-sparkline.png)

_240 by 48_

```js
const fullOrSparkline = () =>
  withBounds(
    [
      chart(seafood, { axes: true })
        .flow(
          spread({ by: "lake", dir: "x", spacing: 8 }),
          stack({ by: "species", dir: "y" })
        )
        .mark(rect({ h: "count", fill: "species" })),
      chart(ordered, { axes: false }).mark(
        line({ x: "i", y: "count", stroke: "#4e79a7", strokeWidth: 2 })
      ),
    ],
    ({ w }, [full, sparkline]) => (w >= 400 ? full : sparkline)
  );
```

Both charts are built up front. The function returns one, and the other is not drawn.

#### Squarify, beside the built-in (prototype)

![Two identical squarified treemaps side by side](img/wb-squarify.png)

_Left: the user function. Right: **tile({ tiling: Tiling.squarify() })** on the same weights. The largest difference in cell geometry is 5.7e-14 pixels._

```js
const userSquarify = withBounds(
  catches.map(cell),
  ({ w, h }, cells) =>
    drawPlan(
      squarifyPlan(
        weights,
        weights.map((_, i) => i),
        [w, h]
      ),
      cells,
      weights
    ),
  { w: 360, h: 300 }
);

// One row of the plan, then the rest beside or below it.
const drawPlan = (plan, cells, weights) => {
  const row = split(
    across(plan.dir),
    plan.row.map((i) => weights[i]),
    plan.row.map((i) => cells[i])
  );
  if (!plan.rest) return row;
  return split(
    plan.dir,
    [sum(plan.row.map((i) => weights[i])), weightsOf(plan.rest, weights)],
    [row, drawPlan(plan.rest, cells, weights)]
  );
};
```

`squarifyPlan` is the row rule from d3, 25 lines of arithmetic on the weights and the bounds. It decides which cells go in each row. The layout itself is nested `split` calls, so the user function returns stacks and never computes a rectangle.

#### A force layout inside the bounds (prototype)

![Discs pushed apart into a wide cloud](img/wb-force-wide.png)

_480 by 240_

![Discs pushed apart into a tall cloud](img/wb-force-tall.png)

_240 by 400_

```js
const forceLayout = () =>
  withBounds(
    seafood.map((d, i) =>
      circle({ r: discRadii[i], fill: lakeColor(d.lake), opacity: 0.85 })
    ),
    ({ w, h }, discs) => {
      const at = relax(discRadii, w, h);
      return layer(discs).relate(() =>
        discs.map((disc, i) =>
          Constraint.position({ x: at[i][0], y: at[i][1] }, [disc])
        )
      );
    }
  );
```

`relax` is a hand-written relaxation that pushes overlapping discs apart inside the bounds. The function returns position constraints.

#### A legend beside the plot if it fits, below if not (prototype)

![Stacked bar chart with its legend to the right](img/wb-legend-beside.png)

_460 wide_

![Stacked bar chart with its legend below](img/wb-legend-below.png)

_360 wide_

```js
const choose = (children, alternatives) =>
  withBounds(children, (_bounds, kids, { fits }) => {
    for (const alt of alternatives.slice(0, -1)) {
      const layout = alt(kids);
      if (fits(layout)) return layout;
    }
    return alternatives[alternatives.length - 1](kids);
  });

const plotAndLegend = () =>
  choose(
    [plot(), legend()],
    [
      ([p, l]) => spread({ dir: "x", spacing: 16, alignment: "end" }, [p, l]),
      ([p, l]) => spread({ dir: "y", spacing: 12, alignment: "start" }, [p, l]),
    ]
  );
```

`choose` here differs from the `choose([a, b])` of the choice proposal in two ways. Each alternative is a function of the children, because one child cannot sit in two layouts at once. And the node fills its bounds, where the proposal's `choose` would size itself to the alternative it picked.

#### One box with its own scale, beside an ordinary chart (prototype)

![](img/wb-beside-bars.png)

```js
spread({ dir: "x", spacing: 32, alignment: "start" }, [
  lakeBars(seafood, "#4e79a7"),
  withBounds(
    [
      lakeBars(
        seafood.filter((d) => d.species === "Bass"),
        "#e15759"
      ),
      lakeBars(
        seafood.filter((d) => d.species === "Trout"),
        "#59a14f"
      ),
    ],
    ({ w, h }, [bass, trout]) =>
      spread({ dir: w >= h ? "x" : "y", spacing: 12, alignment: "start" }, [
        bass,
        trout,
      ]),
    { w: 300, h: 200 }
  ),
]);
```

The blue chart and the `withBounds` node sit in one spread. The two charts inside the node share a scale with each other and not with the blue chart. The overlapping tick labels are a cosmetic fault of the story.

#### A row pitched by its widest child (prototype)

![](img/wb-pitched.png)

```js
const pitched = ({ gap = 8 }, children) =>
  layer(children).relate((_, children) => {
    const pitch = maxLength(...children.map((c) => measure(c).w)).add(gap);
    return [
      Constraint.align({ y: "start" }, children),
      Constraint.distribute(
        { dir: "x", spacing: Spacing.pitch(pitch, { at: "start" }) },
        children
      ),
    ];
  });

const barWidths = [3, 1, 4, 1, 5, 9, 2, 6];
export const PitchedBars = {
  render: show(
    pitched(
      { gap: 6 },
      barWidths.map((w) => rect({ w: v(w), h: 100, fill: "#f2cf57" }))
    ),
    400,
    120
  ),
};
```

`pitched` is a plain function that returns a layer with constraints, and the pitch is the length `max(3σ, σ, 4σ, ...) + 6`. The second argument of the `.relate` callback is the children by position.

#### A slice and dice treemap with shares only (prototype)

![](img/wb-slice-dice.png)

```js
/** Lakes side by side, each sized by its catch, and in each lake its
 *  species one above the other, each sized by its count. A treemap's cells
 *  are amounts of one whole, so each level is a stack with its `size`
 *  option. */
const sliceDice = () =>
  split(
    "x",
    lakes.map((lake) => lake.count),
    lakes.map((lake) =>
      split(
        "y",
        speciesNames.map(
          (species) =>
            seafood.find((d) => d.lake === lake.label && d.species === species)
              ?.count ?? 0
        ),
        speciesNames.map((species, i) =>
          rect({ fill: hues[i], stroke: "white", strokeWidth: 1 })
        )
      )
    )
  );
```

There is no `withBounds` and no `measure` here. A treemap's cells are amounts of one whole, so each level is a `stack` with its `size` option, which is on main.

### The same examples with `when` and `choose` (proposed, not built)

A separate proposal, [Branching a Layout on Its Size](https://claude.ai/artifact/QXp1zBztMG1DXpoSLZj4zQ), took this further. It spells the conditional `cases([condition, a]).otherwise(b)` with the leaves `bounds.w` and `bounds.h`, and it renames `choose` to `firstFit` and `bestFit`.

The maintainer read the examples above and said most of them only branch on width and height, so they would be more declarative as a choice, and that would also remove the children argument. This section rewrites them that way. None of this code runs yet.

The proposal has two forms, and both hold their alternatives as values that are listed up front.

- `when(condition).then(layout).otherwise(layout)` branches on a condition. It is the same form that the expressions reference uses for a fill, e.g., `when(field("count").sum().gt(cut)).then("red").otherwise("blue")`. The new parts are two leaves, `width` and `height`, which stand for the bounds the node is given.
- `choose([a, b, c])` takes the first alternative that fits.

#### Treemap split

```js
const binarySplit = () =>
  when(width.gtEq(height))
    .then(split("x", weights, [cell(lakes[0]), cell(others)]))
    .otherwise(split("y", weights, [cell(lakes[0]), cell(others)]));
```

#### A full chart or a sparkline

```js
when(width.gtEq(300)).then(fullChart).otherwise(sparkline);
```

#### Small multiples in as many columns as fit

```js
const smallMultiples = () =>
  choose([3, 2, 1].map((cols) => grid(cols, lakeNames.map(panel))));
```

`grid` is a plain function that returns a `spread` of `spread` rows. This needs each panel to have a smallest width, which is the open minimum size question (\#630). Without it the form is a chain of conditions, `when(width.gtEq(495)).then(grid(3,         panels)).when(width.gtEq(330)).then(grid(2, panels)).otherwise(grid(1,         panels))`.

#### The legend beside or below the plot

```js
choose([
  spread({ dir: "x", spacing: 16 }, [plot, legend]),
  spread({ dir: "y", spacing: 12 }, [plot, legend]),
]);
```

#### Why this removes the children argument

`withBounds` takes a function, and the engine cannot see inside a function. It cannot know what the function will draw until it runs, and it runs during place. So the children had to be passed separately, for the steps that come before place. A plain `w >= h ? a : b` has the same problem, because `w` has no value when the spec is written.

`when` and `choose` are values. Every alternative is in the spec, so the engine can walk all of them before place, and each alternative builds its own nodes from the same recipes. There is no callback, so there is nothing to pass to one.

Two more things follow from the alternatives being values.

- They can be serialized, so the Python API can write them. A `withBounds` function cannot be serialized.
- An operator created in an alternative exists before place, so it can have axes and a legend. Those are items 2 and 3 in the list below.

#### What does not fit

- **Squarify and the force layout.** Their layout is computed from the width and height as numbers. It is not one of a few alternatives. These still need a function from bounds to a layout.
- **The recursive binary treemap.** It can be written as a `when` at each level, but both alternatives of each level hold a whole subtree, so the number of built nodes doubles with each level. It needs the function form, or alternatives that are built only when they are picked.

So the function form stays, as the low-level tool for a few operators such as a treemap. `when` and `choose` are what a chart author writes.

#### One open point

A condition on `width` can only be tested once the node's size is known. The simple rule is that a `when` on `width` or `height` takes the bounds its parent gives it, as `withBounds` does. `choose` is different, because the engine can test "fits" while it fits the scale, so a `choose` can take only the room its content needs.

### Where it did not fit

These are the places where the prototype hit a wall or took a shortcut. Each one says what the right fix would be.

1.  **The prototype's `choose` is too weak.** It is built on `withBounds`, so the node fills its bounds and has its own scale. A legend that should take only the room it needs cannot be written with it. The next section says how a full `choose` would be built.
2.  **The root legend is built before place.** It lists every child of a `withBounds`, drawn or not. The stories turn the legend off. The fix is to build the legend from what was placed.
3.  **New operators get no axes.** The operators that the function creates are made during place, after axes and labels are added. A chart passed in as a child keeps its own axes. A `spread` created by the function cannot have any.
4.  **`measure` cannot read a child that fills its bounds.** It throws. So the function cannot pick a column count from the measured width of a panel, and the small multiples story uses the number 165.
5.  **A measured length cannot be serialized.** The prototype checks it as 0 pixels when it validates the spacing. This is a declared shortcut with a TODO. The fix is a form for "the width of this child" in the serialized format, which Python also needs.
6.  **The function runs again on every place.** `fits` builds each candidate layout to test it. Nothing is cached.

Two results are not on this list, because they are not about this design.

**Under a coordinate transform the bounds are in the transform's units.** Inside `Coord.polar()` the function receives the angle range in radians and the radius range in pixels, 2π and 120 in the story below. That is the box the transform hands to every child, and `withBounds` passes it on unchanged. The split compares the two numbers, so it always runs along the radius. What that box should mean belongs to the coordinate work, and the engine code already notes it (TODO \#1176).

![The binary split under a polar transform, as two rings](img/wb-split-polar.png)

_The split under **Coord.polar()**._

**A circle with a data position and a data size is measured as a point.** Circle packing as a plain function places and sizes its discs in one data unit. The discs touch correctly and hang past the canvas, because the scale was fit to their centers alone. A rect with the same two values is measured as an interval and fits. This is issue \#1417, and main has it too.

![](img/wb-circle-pack.png)

### How a full `choose` would be built

The maintainer wants `choose` at full strength, as its own node kind and not as a composition of other things. It is not built. This is how it could be.

1.  **The node.** `choose` holds its alternatives as separate subtrees, built up front. Because a mark is a recipe, `choose([spread({ dir: "x" }, [plot, legend]), spread({ dir: "y" },           [plot, legend])])` builds separate nodes for each alternative from the same two recipes. Every step before place sees all of them. Only the chosen one is placed and drawn.
2.  **Its measure.** The node has a current alternative, and its size is that alternative's size. So it takes only the room its content needs, and it shares its parent's scale.
3.  **Picking.** The engine picks while it fits the scale. For each alternative in order, it makes that alternative current, measures again from the `choose` node up to the root of the group that shares the scale, and solves the scale. It keeps the first alternative whose fixed parts fit. Each alternative's own subtree is measured once and kept.
4.  **The cost.** It is one walk up the ancestors and one solve for each alternative. The label angle choice on main (`chooseFirstFit`) rebuilds and lays out the whole chart for each candidate, so it would be the first thing to move onto the node.

What the code supports:

- The test "do the fixed parts fit" exists as a pure function (`fixedOverflow` in `layoutWarnings.ts`).
- A node's measure reads its parent in six places, so a child shared between alternatives would have to be measured once for each anyway. Separate subtrees cost nothing extra.

What is missing or open:

- Nothing clears the kept measure for a node's ancestors only. The one reset, `clearUnderlyingSpace`, clears a whole subtree. Step 3 needs that added.
- A name appears once in each alternative, so a `ref` from outside has to resolve to the chosen one.
- A layout with a data scale always fits, because the scale shrinks. A breakpoint needs a minimum size on the alternative (\#630). The choice proposal (artifact XNcR48ib) raised this, and it is not settled.
- Several `choose` nodes in one group are picked one at a time, in order. Optimal wrapping needs the pretty printer method of keeping a set of candidate sizes, which is a later step.

### The reasoning

#### The two passes

**Measure** runs from the leaves up. Each node reports a size to its parent. The size is not a number of pixels, because the scale is not known yet. The scale, written σ, is the number of pixels per data unit, and the engine solves for it after measuring. So a size is a function of σ. A bar 3 data units wide reports 3σ, and a row of that bar and a 20 pixel label reports 3σ + 20.

After measure, the engine picks σ for each group of nodes that share a scale, so that the root fits the size the user asked for.

**Place** runs from the root down. Each node receives its bounds, a rectangle in pixels, and the solved scale. It gives each child its bounds.

In the code today the two passes are `resolveExtent` (the comments call it "the claim walk") and `layout` (`_node.ts:1595` and `_node.ts:2597`). The proposal renames them to `measure` and `place` and uses those two words everywhere.

The names have precedent. Jetpack Compose uses exactly these two words: a parent calls `measurable.measure(constraints)` and then `placeable.place(x, y)`. WPF calls its passes measure and arrange, and Android's View calls them measure and layout. One collision is known. GoFish already uses `Measure` for a unit of measure, and the text mark has an internal `measure()`. Issue \#1410 (the vocabulary audit) should list it.

GoFish differs from those systems in one way, and the difference is the reason the passes can stay at two. In Compose, SwiftUI and Flutter, measure takes the available size as an argument and returns numbers. A SwiftUI parent "might call this method more than once during a layout pass with different proposed sizes". In GoFish, measure takes no size and returns a function of the scale, so one call answers for every scale. Pretty printers work the same way. In "A pretty expressive printer" (Porncharoenwase, Pombrio and Torlak, 2023), "printing proceeds in two phases: resolving choices and rendering the optimal choice", and the first phase works on small summaries of each layout and not on the laid out text. TeX does it too: a list of boxes reports a natural size with an amount of stretch and shrink, and the final size is set later.

#### Can measure always be exact?

Recommendation: no. Measure is exact wherever the engine derives it, and a hand-written measure is allowed to be an upper bound.

For a layer with constraints, measure is exact by construction. The engine solves the layer's constraints once, with sizes kept as formulas in σ. Measure reads the layer's size from those formulas. Place evaluates the same formulas at the solved σ and does not solve again (`solver/formula.ts:15`, `layer.tsx:1560`). There is no second calculation that could disagree.

A hand-written measure cannot always be exact, and three cases on main are already not exact:

- A text mark in a run with no browser is measured as 0.6 of the font size per character (`shapes/text.tsx:78`).
- `pack` reports no size at all and does not fit the bounds it is given (`pack.tsx:59`, issue \#967).
- A circle reports its bounding box, so a parent treats it as a square.

The third case is the general one. A measure is a summary, and a summary leaves things out. The diagrams library for Haskell says the same about its own summary: "The envelope is an approximation used to be able to place diagrams next to one another."

The proposed rule has two parts.

- **A measure must not be smaller than what place then uses.** If the measure is too large, the result has blank space. If it is too small, the result overflows its bounds, which is worse.
- **The engine checks it.** After place, the engine compares each hand-written node's placed size with its measured size at the solved σ, and warns when they differ. The warning list already has the entry "layout drew it larger than its claim" (`layoutWarnings.ts:442`). The check makes a third-party layout testable without reading its code.

A node that needs a better summary than a box gets one by adding to the summary, not by measuring twice. Examples are a circle for a pack nested in a pack, a contour for a tidy tree, and a height for each width for wrapped text. Every richer summary must also reduce to a box, so that a parent that reads only boxes still works.

#### Layouts whose size is found by placing

The maintainer's example is circle packing. Its size is known only after the circles are positioned, so it seems to need measure, then place, then the parent's measure. It does not need a loop, and the reason is what "measure" is allowed to do.

A node's arrangement depends on one of three things.

- **Only its children's sizes.** Circle packing and the tidy tree are in this group. The node arranges its children during measure, in its own coordinates, and keeps the result. It reports the size of that arrangement. In place it only moves the kept arrangement to its bounds. The order is child measure, then the node's arrangement, then the parent's measure, then place, and no pass runs twice. Measure may do any work that does not need the bounds.
- **Its bounds.** A squarified treemap, a Voronoi treemap and a force layout are in this group. The node reports "I fill the bounds I am given", or a fixed size, and does all its work in place.
- **Its bounds on one axis, for its size on the other.** Wrapped text and a flowing row are in this group. The height depends on the width given. A function of σ cannot express that, and this is the case `choose` and wrapping are for. The summary becomes a set of alternatives.

The first group has one catch, and it is the "exact thing, then approximate it for the parent" case the maintainer described. The arrangement done in measure has to hold at every scale. It does when every size is a multiple of σ, because then the whole arrangement grows with σ and can be computed once at σ = 1. A fixed pixel padding between circles breaks that. d3 has the same problem and documents its answer: "the padding is approximate because a two-pass algorithm is needed to fit within the layout size: the circles are first packed without padding; a scaling factor is computed and applied to the specified padding; and lastly the circles are re-packed with padding."

There were two ways to handle that case.

- The node becomes a group with its own scale. It takes its bounds and fits itself inside them, as each cell of `tile` does today. It then belongs to the second group above. There is no loop, and the node no longer shares a scale with its siblings.
- The node gives its measure as a plain function from σ to a size, and the solver calls it at a few values of σ. The engine did this before \#1220 for sizes it could not write as formulas. It keeps the shared scale and costs one arrangement per call.

The maintainer chose the first, so the protocol has no iteration. Typst is the precedent for the cost of the alternative. Its `layout` and `measure` callbacks can depend on each other, so Typst resolves a document by running it again, and its documentation says: "If Typst cannot resolve everything within five attempts, it will stop and output the warning 'document did not converge within five attempts.'"

#### How constraints relate to measure and place

The maintainer's guess was that a layout node can always be taken apart into constraints, that `spread` and `stack` name common patterns of constraints, and that `layer` is the main way to compose them. The code on main supports the guess, with one correction and one limit.

**The correction.** A constraint is not a piece of measure joined to a piece of place. It is one statement, e.g., "b starts 8 pixels after a ends", and the layer's solver derives both passes from it. Solved with sizes as formulas in σ, the statement adds a + 8 + b to the layer's width, which is measure. Evaluated at the solved σ, the same formula gives b's position, which is place. So an author who writes constraints writes neither function.

**Why the tree and the constraints seemed to disagree.** Constraints relate the children of one layer, and the solver handles all of them together. A node boundary is a place where only two things cross: a size going up and bounds coming down. So the tree says which things are solved together, and the constraints say what is solved inside one node. The two do not compete. A reference (`ref`) is the one thing that crosses a boundary sideways, and the engine already orders those.

**The limit.** A constraint has to be understood before the bounds exist, because the engine reads the constraints early to decide which children share a scale and to build the size formulas. A scatter pins one point of each child and its children share a scale. A treemap fixes every edge of each cell and gives each cell its own scale. A function that runs after the bounds are known cannot say ahead of time which of these it will do. So an arrangement computed from the bounds cannot be a member of a layer's constraints. It is a node of its own, which is `withBounds`.

| The layout reads                                     | The author writes                                              | Measure                                   | Examples                                                       |
| ---------------------------------------------------- | -------------------------------------------------------------- | ----------------------------------------- | -------------------------------------------------------------- |
| Nothing about sizes                                  | A function that returns a layer with constraints               | Derived, exact                            | `spread`, `stack`, `scatter`, `table`, slice and dice treemaps |
| Its children's sizes, as lengths it does not compare | The same, with `measure(child)` lengths inside the constraints | Derived, exact                            | A row pitched by its widest child                              |
| Whether its content fits                             | `choose`                                                       | The chosen alternative's                  | Legend beside or below, label angle, wrapping                  |
| Its bounds                                           | `withBounds`                                                   | It fills its bounds, or has a stated size | Treemap splits, squarify, force, breakpoints                   |

**The node kinds.** The engine needs five kinds of node.

- A **layer** has children, constraints, and optionally a coordinate transform.
- A **mark** is a leaf. It has a size and draws itself.
- A **`withBounds`** node has children and a function of its bounds.
- A **`choose`** node holds alternative layouts and draws one.
- A **reference** points at a node somewhere else.

`tile` would be a function on `withBounds`. `position` and `offset` are a layer with one position constraint. The region operators and `cut` change how a layer is painted. `enclose`, `connect`, `arrow`, `line` and `ribbon` are marks that read references after place.

A mark could also be a layer with no children, a size and a fill. Nothing here needs that, so this tab does not propose it.

Bluefish states the same idea about relations: "while a component must ensure its childrens' sizes and positions are fully determined, a relation can leave some unspecified for other relations to determine." A GoFish constraint is a relation in that sense, and a layer is the place where relations meet.

#### Why the children are passed in

Every system that lets a function of the available size build new content pays for it. SwiftUI's `GeometryReader` "returns a flexible preferred size to its parent layout", so it takes all the space it is offered. Flutter's `LayoutBuilder` throws when asked for its size ahead of time: "Calculating the intrinsic dimensions would require running the layout callback speculatively." Compose's `BoxWithConstraints` "defers composition until the layout phase, when these constraints are known, causing more work to be performed during layout."

In GoFish the cost would be larger, because the engine runs about ten steps before place: the shared color scale and legend, names for `ref` and `selectAll`, axes, labels and tooltips. Content created during place would miss all of them. Passing the children in avoids that for the content. Items 2 and 3 above are what is left of the cost, and they apply to the operators that `fn` creates.

#### Should a composite layout be able to override measure?

Recommendation: not as a separate feature. The maintainer's guess is right that nothing today would gain much.

The numbers are from the earlier prototype's copy. Measure visits each node once, because results are kept, and costs about 0.04 ms per node. It is 36 to 43 percent of layout time for spreads and stacks (5,102 nodes took 184 ms of 517 ms). A closed form for one composite would save only that composite's own formula building, because place reads its children's measures anyway.

One case would gain a lot, which is many children of the same kind, e.g., a scatter of 10,000 points. Its measure could come from the data's range without visiting each point. That is better solved by letting one node stand for many marks (\#1009 and \#41) than by an override on each layout.

When a faster measure is needed for one composite, a debug build can check a hand-written size against the derived one, because both are formulas in σ and the engine can compare formulas exactly.

The GoTree and polar coordinate work is on its own page: [GoTree and polar coordinates](https://claude.ai/artifact/NKWvjEevx1V8F1KvvvhozQ).

## Review: what landed and what is open

This tab has two parts. The first part shows what is open now: three layout questions, each with real renders, the code that drew them, and a recommendation where there is one. The second part shows what has been decided and built on the branch. Every picture is a render of the code under it, made on the branch today unless its caption says otherwise.

### Open now

> The layout design under review is on the first tab, Custom layouts, which replaces the `defineLayout` prototype on the next tab.

The GoTree polar stories checked against the GoTree gallery are on their own page: [GoTree and polar coordinates](https://claude.ai/artifact/NKWvjEevx1V8F1KvvvhozQ).

#### Layout questions

#### 1\. Slack in a spread of a stated size (prototype)

**Slack** is the spare room that minimum gaps leave, and a slack rule says where the parts go within it. The picture has three boxes 30 px wide, gaps of at least 10 px, and a spread 400 px wide. The boxes and gaps need 110 px, so 290 px are spare. Today the spare room stays empty on the right whatever the slack rule says, because the solver does not read the spread's own width as a bound.

![Blue rows today, orange rows proposed, under three slack rules](img/rev2-sized-spread-slack.png)

_Blue rows are what the library draws today. Orange rows are a prototype that the story computes by hand, not the library. The lower half adds **ends: 0.5**._

**Code today (blue rows)**

```ts
// Blue rows (the library): a spread 400 px wide, three 30 px boxes, gaps
// of at least 10, under each slack rule, with ends 0 and then 0.5.
const sizedToday = (slack: Slack.Slack, ends: number, y: number) =>
  spread(
    {
      dir: "x",
      w: 400,
      x: 150,
      y,
      spacing: Spacing.atLeast(10, { slack, ends }),
    },
    [0, 1, 2].map(() => rect({ w: 30, h: 24, fill: "#457b9d" }))
  );
```

**The prototype (orange rows), computed in the story**

```ts
// Orange rows: a PROTOTYPE computed in the story, not by the library.
// The ends keep `ends` gaps inside each side of the 400 px, and the slack
// rule's t takes that fraction of what is left.
const sizedPrototype = (t: number, ends: number, y: number) => {
  const lo = ends * 10;
  const hi = 400 - ends * 10;
  const chain = 3 * 30 + 2 * 10; // 110 px
  const first = lo + t * (hi - lo - chain);
  return layer(
    [0, 1, 2].map((i) =>
      rect({ x: 150 + first + i * 40, y, w: 30, h: 24, fill: "#f4a261" })
    )
  );
};
```

The same gap in the solver shows with `ends`. With minimum gaps, `ends` is only a minimum too, so nothing pushes the parts to fill a stated width.

![Three green boxes at the left of a grey 300 px band](img/rev2-at-least-ends.png)

**\*Spacing.atLeast(10, { ends: 1 })** in a spread 300 px wide. The boxes sit at 10, 60 and 140, and 105 px are left after the last one.\*

```ts
// Proposals / End Spacing / AtLeastEnds
layer([
  rect({ x: 0, y: 0, w: 300, h: 60, fill: "#eeeeee" }),
  spread(
    {
      dir: "x",
      spacing: Spacing.atLeast(10, { ends: 1 }),
      w: 300,
      x: 0,
      y: 10,
    },
    [40, 70, 55].map((w) => rect({ w, h: 40, fill: "#59a14f" }))
  ),
]).render(container, { w: 340, h: 100 });
```

> **Fork: does a spread's own width bound its slack?** (a) Leave it as it is. A stated width is a frame, and the parts keep to the start. (b) The spread's own extent bounds the solution, the way CSS `justify-content` places items inside the box it is given. The orange rows are (b), and `ends` then becomes a margin inside that box.  
> Recommended: (b). A slack rule that does nothing when a width is stated is a surprise, and (b) gives the slack rule and `ends` the same meaning on a line and around a turn.

#### 2\. The default end spacing on a glued axis (today)

An axis is **glued** when its end meets its start, as a full turn does. A spread that fills a glued axis has as many gaps as parts, so the last gap has to go somewhere. The branch splits it, half a gap at each end. The alternative is no room at the start and a whole gap at the end. The maintainer had not yet chosen between the two.

![Pie, default ends](img/rev2-ends-pie-default.png)

_The default, half a gap at each end. Within 1.8e-15 rad of the rim that **d3.arc** draws for **d3.pie().padAngle(0.04)**._

![Pie, ends 0 and 1](img/rev2-ends-pie-from-noon.png)

**\*ends: \[0, 1\]**. Within 8.9e-16 rad of d3.pie's own start and end angles.\*

![Chord arcs, ends 0 and 1](img/rev2-ends-chord.png)

_Chord arcs with **ends: \[0, 1\]**. Within 7.4e-5 rad of **d3.chord().padAngle(0.05)**. That figure is limited by fitting a circle to the rounded points of the path. Under the default each group would be half a pad off (not rendered)._

```ts
// Proposals / End Spacing / Pie: no option. The chain fills the turn, so
// it gets half a gap (PAD = 0.04) at each end.
chart(browsers, { coord: Coord.clock(), w: 360, h: 320 })
  .flow(spread({ by: "name", dir: "x", spacing: PAD }))
  .mark(rect({ w: "value", fill: "name" }))
  .render(container);
```

```ts
// Proposals / End Spacing / PieFromNoon: nothing before the first slice
// and a whole gap after the last.
chart(browsers, { coord: Coord.clock(), w: 360, h: 320 })
  .flow(
    spread({
      by: "name",
      dir: "x",
      spacing: Spacing.box(PAD, { ends: [0, 1] }),
    })
  )
  .mark(rect({ w: "value", fill: "name" }))
  .render(container);
```

**Chord arcs**

```ts
// Proposals / End Spacing / Chord
layer({ coord: Coord.clock(), w: 360, h: 320 }, [
  spread(
    { dir: "x", spacing: Spacing.box(0.05, { ends: [0, 1] }), y: 120 },
    trips.map((row, i) =>
      stack(
        { dir: "x", w: v(rowTotal(row)) },
        row.map((m) => rect({ w: v(m), h: 18, fill: v(districts[i]) }))
      )
    )
  ),
]).render(container, { axes: false });
```

When this question was written, the default turned four GoTree stories by half their root gap: side-tree, spiral-layout, tornado-tree and tornado-tree2. The pictures below are from then. Since the GoTree rework (on the [GoTree and polar coordinates](https://claude.ai/artifact/NKWvjEevx1V8F1KvvvhozQ) page), the tornado trees have no gaps on the angle, so the default does not touch them. The side tree and the spiral layout now write `ends: [0, 1]` on the root's chain themselves, because in both GoTree references the first branch starts at the start angle.

![Side tree, main and branch](img/rev2-main-vs-branch-side-tree.png)

_Side tree. Turned by half its root gap._

![Spiral layout, main and branch](img/rev2-main-vs-branch-spiral-layout.png)

_Spiral layout. Turned by half its root gap._

![Tornado tree, main and branch](img/rev2-main-vs-branch-tornado-tree.png)

_Tornado tree. Turned, and the SVG goes from 505 by 390 to 426 by 456._

![Tornado tree 2, main and branch](img/rev2-main-vs-branch-tornado-tree2.png)

_Tornado tree 2. Turned by half its root gap._

**The tornado tree's spec at the time, since rewritten**

```ts
// GoTree / Gallery / TornadoTree, as on the branch. Every node is 0.13 rad
// wide, and pitches between centers place it along the angle.
const TH = 0.13;
const node = (d: any) =>
  d.height === 0
    ? rect({ w: TH, h: 59, emX: true, fill: byDepth()(d) /* ... */ })
    : rect({ w: TH, emX: true, fill: byDepth()(d) /* ... */ });

mount({
  node,
  link: "none",
  parentChild: combine({
    x: { kind: "distribute", spacing: Spacing.pitch(0.55, { at: "middle" }) },
    y: { kind: "nest", pad: 44 },
  }),
  sibling: combine({
    x: { kind: "distribute", spacing: Spacing.pitch(0.42, { at: "middle" }) },
    y: { kind: "distribute", spacing: Spacing.pitch(44, { at: "middle" }) },
  }),
  coord: Coord.clock(),
});
```

On a line nothing is glued, so the default is 0, and a stated `ends` gives the three CSS spacings.

![Bars, ends 0](img/rev2-bars-between.png)

**\*ends: 0**, the default. CSS **space-between**.\*

![Bars, ends 0.5](img/rev2-bars-around.png)

**\*ends: 0.5**. CSS **space-around**.\*

![Bars, ends 1](img/rev2-bars-evenly.png)

**\*ends: 1**. CSS **space-evenly**.\*

```ts
// Proposals / End Spacing / BarsBetween, BarsAround, BarsEvenly
const barsWith = (spacing: any) =>
  chart(fruit, { w: 320, h: 160 })
    .flow(spread({ by: "name", dir: "x", spacing }))
    .mark(rect({ h: "count", fill: "#4e79a7" }));

barsWith(Spacing.box(fr(1))); // ends 0, the default on a line
barsWith(Spacing.box(fr(1), { ends: 0.5 }));
barsWith(Spacing.box(fr(1), { ends: 1 }));
```

> **Fork: the default on a glued axis.** (a) Keep half a gap at each end, and each GoTree story that needs it writes `ends: [0, 1]` itself, as the side tree and the spiral layout now do. (b) Keep half a gap at each end, and GoTree's lowering writes `ends: [0, 1]` on the root's sibling chain, so the stories need not. (c) Make a whole gap at the end the default. That is a one-line change in the library, and the pie and chord then match d3's layouts rather than d3.arc.  
> Recommended: (b). Half a gap at each end is what d3.arc draws and what a pie user sees, and the GoTree stories are better fixed in GoTree, which knows that its root is a tree and not a pie.

```ts
// Option (b), a sketch, not run: GoTree's lowering adds `ends: [0, 1]` to
// the sibling chain of the root only, where the chain fills the turn.
// Inner chains keep the default, 0, so nothing else moves.
Spacing.pitch(0.42, { at: "middle", ends: [0, 1] }); // root siblings only
```

#### 3\. Two workarounds in the radar (today)

![Radar with two series, a grid and spokes](img/rev2-radar-two-series.png)

_RadarTwoSeries._

```ts
// Proposals / Radar Outline / RadarTwoSeries
layer({ w: 320, h: 320 }, [
  layer({ coord: Coord.clock() }, [
    chart(spokes)
      .flow(scatter({ by: "metric", x: "metric" }))
      .mark(rect({ w: 0, h: "max", stroke: GRID, strokeWidth: 1 })),
    chart(levels)
      .flow(
        group({ by: "level" }),
        scatter({ by: "metric", x: "metric", y: "level" })
      )
      .mark(circle({ r: 0 }).name("grid")),
    chart(both, { color: Color.palette([INK, RED]) })
      .flow(
        group({ by: "series" }),
        scatter({ by: "metric", x: "metric", y: "value" })
      )
      .mark(circle({ r: 4, fill: "series" }).name("pts")),
  ]),
  chart(selectAll("grid"))
    .flow(group({ by: "level" }))
    .mark(polygon({ fill: "none", stroke: GRID, strokeWidth: 1 })),
  chart(selectAll("pts"))
    .flow(group({ by: "series" }))
    .mark(polygon({ fill: "series", opacity: 0.2 })),
  chart(selectAll("pts"))
    .flow(group({ by: "series" }))
    .mark(polygon({ fill: "none", stroke: "series", strokeWidth: 2 })),
]).render(container);
```

#### (i) The spokes claim radius 0

The spokes are bars from 0 to 10, and they are the only thing that puts 0 in the radial domain. Without them the radius starts at the data's least value, 3, and every point moves.

![Radar with spokes, and without](img/rev2-radar-spokes-pair.png)

_With the spokes, then the same chart with the spokes' chart removed._

```ts
// Proposals / Review Examples / RadarNoSpokes: the left picture is
// RadarWithSpokes, the radar above less its grid. The right one drops the
// spokes' chart from the polar layer, and nothing else.
layer({ coord: Coord.clock() }, [
  chart(both, { color: Color.palette([INK, RED]) })
    .flow(
      group({ by: "series" }),
      scatter({ by: "metric", x: "metric", y: "value" })
    )
    .mark(circle({ r: 4, fill: "series" }).name("pts")),
]);
```

Three ways to say it directly. A trait on the data column that says its values start at zero (\#1195, the issue about declaring traits on data columns). An explicit domain on the radial axis. Or reading the value as a size channel, which starts at zero by its meaning. The cleanest is the trait on the column, because the zero is a fact about the data and every chart of that column then agrees.

#### (ii) Opacity reaches the stroke

`opacity` applies to the whole mark, so one polygon with a faint fill also has a faint outline. The radar draws two polygons per series to get a faint fill and a solid stroke.

![Two polygons per series, and one](img/rev2-radar-polygons-pair.png)

_Two polygons per series, then one._

```ts
// Proposals / Review Examples / RadarOnePolygon: one polygon per series
// in place of the two
chart(selectAll("pts"))
  .flow(group({ by: "series" }))
  .mark(
    polygon({ fill: "series", stroke: "series", strokeWidth: 2, opacity: 0.2 })
  );
```

The options are a `fillOpacity` on `polygon`, or a fill color with its own alpha. The cleanest is `fillOpacity`. `circle` and `ellipse` already take it, as the opacity of the fill alone, so the polygon would only gain an option its siblings have, and the color scale is left alone.

### Decided and built

#### The mean of positions (decided)

`mean([...])` is a position that a relation can use, the average of the marks it lists. A parent at the mean of its children is one align.

![Dendrogram](img/rev2-dendrogram.png)

_Dendrogram. Each inner node at the mean of its children._

![Tidy tree](img/rev2-tidy-tree.png)

_Tidy tree. Each node at the mean of its first and last child._

```ts
// Proposals / Minimum Gap / Dendrogram
layer([
  spread(
    { dir: "x", spacing: Spacing.pitch(DX, { at: "middle" }) },
    leaves.map((n) => dot(n.path, "#457b9d"))
  ).name("leaves"),
  ...inner.map((n) => dot(n.path, "#1d3557")),
]).relate((c) => [
  ...inner.map((n) =>
    Constraint.align({ x: "middle" }, [
      c[n.path],
      mean(n.t.children!.map((_, i) => c[`${n.path}.${i}`])),
    ])
  ),
  ...ns
    .filter((n) => n.parent)
    .map((n) =>
      Constraint.distribute(
        {
          dir: "y",
          spacing: Spacing.atLeast(DY - 2 * R, { slack: Slack.end() }),
        },
        [c[n.parent!], c[n.path]]
      )
    ),
  ...treeLinks(ns),
]);
```

**Tidy tree**

```ts
// Proposals / Minimum Gap / TidyTree: a subtree's node at the mean of its
// first and last child.
Constraint.align({ x: "middle" }, [
  c[path],
  mean([c[kids[0]], c[kids[kids.length - 1]]]),
]);
```

#### Slack is an option of the minimum gap (decided)

The slack rule is written where the minimum gap is, as `Spacing.atLeast(8, { slack: Slack.center() })`. Distributes whose gaps are linked share one room, so they share one rule. When none states one, the rule is `Slack.start()`.

![Rows under three slack rules](img/rev2-row-all.png)

_Start, center and end. The red box q sits in the room that its minimum gaps leave between p and r._

![Row with slack at 0.25](img/rev2-row-quarter.png)

**\*Slack.at(0.25)**.\*

![Pinned rows](img/rev2-row-pinned.png)

_The two ends pinned 160 px apart, and the middle box placed by the rule._

```ts
// Proposals / Minimum Gap / RowAll: rowOfRects under start, center, end
const rowOfRects = (slack: Slack.Slack) =>
  layer([A, B, C, D, p, q, r]).relate((c) => [
    Constraint.distribute({ dir: "x", spacing: 2 }, [c.A, c.B]),
    Constraint.distribute({ dir: "x", spacing: 2 }, [c.C, c.D]),
    Constraint.distribute({ dir: "x", spacing: Spacing.atLeast(16) }, [
      c.B,
      c.C,
    ]),
    Constraint.align({ x: "start" }, [c.A, c.p]),
    Constraint.align({ x: "end" }, [c.D, c.r]),
    Constraint.distribute(
      { dir: "x", spacing: Spacing.atLeast(8, { slack }) },
      [c.p, c.q, c.r]
    ),
    Constraint.align({ y: "start" }, [c.A, c.B, c.C, c.D]),
    Constraint.align({ y: "start" }, [c.p, c.q, c.r]),
    Constraint.distribute({ dir: "y", spacing: 12 }, [c.A, c.p]),
  ]);

spread(
  { dir: "y", spacing: 24, alignment: "start" },
  [Slack.start(), Slack.center(), Slack.end()].map(rowOfRects)
);
rowOfRects(Slack.at(0.25)); // RowQuarter
```

**RowPinned**

```ts
// Proposals / Minimum Gap / RowPinned
const pinnedRow = (slack: Slack.Slack) =>
  layer([p, q, r]).relate((c) => [
    Constraint.distribute({ dir: "x", spacing: 160 }, [c.p, c.r]),
    Constraint.distribute(
      { dir: "x", spacing: Spacing.atLeast(8, { slack }) },
      [c.p, c.q, c.r]
    ),
    Constraint.align({ y: "start" }, [c.p, c.q, c.r]),
  ]);
```

Two linked distributes that state different rules are an error.

```text
Two linked distributes that state different slack rules (from the
minimumGap test, run on the branch):

[gofish] Minimum gaps on x: distribute[0] states
Spacing.atLeast(…, { slack: Slack.at(1) }) but distribute[1] states
Spacing.atLeast(…, { slack: Slack.at(0.5) }), and their gaps are linked
(through {node-21}), so they share one room. State the slack on one of
them, or the same slack on both.
```

#### Room at the two ends of a spread (decided)

`Spacing.box(gap, { ends })`, and the same option on `pitch` and `atLeast`, sets the room before the first part and after the last as a multiple of the gap. A stated `ends` always wins. On a glued axis the default is half a gap at each end, which is open question 2 above, and on a line it is 0.

| `ends`   | Room at each end                      | CSS `justify-content` |
| -------- | ------------------------------------- | --------------------- |
| `0`      | None                                  | `space-between`       |
| `0.5`    | Half a gap                            | `space-around`        |
| `1`      | A whole gap                           | `space-evenly`        |
| `[s, e]` | `s` gaps at the start, `e` at the end | None                  |

![Pie with a seam](img/rev2-ends-pie-seam.png)

**\*ends: 0** on a full turn. The first and last slices touch.\*

![Half turn](img/rev2-ends-half-turn.png)

_A half turn is not glued, so the default is 0._

![Half turn with ends 0.5](img/rev2-ends-half-turn-around.png)

_The half turn with **ends: 0.5**._

![Nested spreads](img/rev2-ends-nested.png)

_Nested spreads. Only the outer one fills the turn._

![Rings](img/rev2-ends-rings.png)

_Rings. Each ring's spread fills its own turn._

![Fixed width](img/rev2-ends-fixed-width.png)

**\*ends: 2** in a 360 px layer.\*

```ts
// Proposals / End Spacing: PieSeam, HalfTurn, HalfTurnAround
pie(Coord.clock(), Spacing.box(PAD, { ends: 0 }));
pie(Coord.clock({ centralAngle: Math.PI }), PAD);
pie(Coord.clock({ centralAngle: Math.PI }), Spacing.box(PAD, { ends: 0.5 }));
// where
const pie = (coord: any, spacing: any) =>
  chart(browsers, { coord, w: 360, h: 320 })
    .flow(spread({ by: "name", dir: "x", spacing }))
    .mark(rect({ w: "value", fill: "name" }));
```

**Nested, rings and fixed width**

```ts
// Proposals / End Spacing / Nested and Rings
chart(sales, { coord: Coord.clock(), w: 360, h: 320 })
  .flow(
    spread({ by: "quarter", dir: "x", spacing: 0.12 }),
    spread({ by: "product", dir: "x", spacing: 0.03 })
  )
  .mark(rect({ w: "value", fill: "quarter" }));

chart(sales, { coord: Coord.clock({ innerRadius: 0.3 }), w: 360, h: 320 })
  .flow(
    spread({ by: "quarter", dir: "y", spacing: 4 }),
    spread({ by: "product", dir: "x", spacing: 0.08 })
  )
  .mark(rect({ w: "value", fill: "product" }));
```

```ts
// Proposals / End Spacing / FixedWidthLayer
layer([
  rect({ x: 0, y: 0, w: 360, h: 60, fill: "#eeeeee" }),
  spread(
    {
      dir: "x",
      spacing: Spacing.box(12, { ends: 2 }),
      w: 360,
      x: 0,
      y: 10,
    },
    [1, 2, 1].map((k) => rect({ w: fr(k), h: 40, fill: "#f28e2b" }))
  ),
]);
```

The earlier `closed` option on the coordinate space was dropped, since `ends` covers every case it served. The earlier candidates for this card, a switch between two defaults and a `closed` flag, are kept only in the history of the page.

#### Presets take only the options they do not fix (decided)

| Preset             | Is the kind     | Fixes                                          | Still takes                               |
| ------------------ | --------------- | ---------------------------------------------- | ----------------------------------------- |
| `Overlap.sina()`   | `Overlap.noise` | `smoothing: "silverman"`                       | `randomness`, `padding`, `seed`           |
| `Overlap.jitter()` | `Overlap.noise` | `randomness: "uniform"`, `smoothing: Infinity` | `padding`, `seed`                         |
| `Shape.hull()`     | `Shape.blob`    | `convexity: 1`, `neck: 1`                      | `connection`, `holes`, `separate`         |
| `Shape.spine()`    | `Shape.blob`    | `convexity: 0`                                 | `connection`, `neck`, `holes`, `separate` |
| `Slack.start()`    | `Slack.at`      | `t: 0`                                         | nothing                                   |
| `Slack.center()`   | `Slack.at`      | `t: 0.5`                                       | nothing                                   |
| `Slack.end()`      | `Slack.at`      | `t: 1`                                         | nothing                                   |
| `Coord.clock()`    | `Coord.polar`   | `baselineAngle: Math.PI / 2`, `direction: -1`  | `innerRadius`, `centralAngle`, `center`   |

Passing a fixed option is a type error in TypeScript and an error at the call in both languages. The message names the kind to write instead.

```text
Shape.hull({ convexity: 0.5 })

[gofish] Shape.hull({ convexity }): Shape.hull is Shape.blob with
convexity 1 and neck 1, and takes only the options it does not fix. For
another convexity, write the kind: Shape.blob({ convexity: 0.5, neck: 1 }).
```

#### Two fixes in placement (decided)

- The Bluefish baking recipes story broke when minimum gaps landed. An align by span only reads its source, so a source nested in a child no longer counts as moving that child, and the story draws again.
- Minimum gaps that leave a rigid group and come back to another member of it were reported as a cycle. They now solve, and too little room is its own error that says how many pixels are missing. RowPinned below is that case.

![Pinned rows](img/rev2-row-pinned.png)

_RowPinned. The ends are one rigid group, 160 px apart, and the middle box's minimum gaps leave it and come back._

## Earlier prototype: relate and arrange

> This tab is the earlier design, kept for its evidence. The first tab, Custom layouts, replaces it. The renders and the 751-story comparison here are still valid.

### What this is

The maintainer set the goal in two sentences. "I think we can treat constraints as the lowest level of layout (and position is a kind of "escape-hatch" constraint) and then we can think of the layout/measure API as being a form of "macro expansion" that bottoms out at the constraints." And: "we should be able to write _everything_ including our stdlib against it". This tab shows a prototype of that frame. A layout operator is defined with one public call, `defineLayout`, whose body returns constraints among the operator's children, so each use of the operator expands into constraints that its layer's solver reads, and `Constraint.position` stays the escape hatch that pins a child by hand. The prototype lives in a throwaway copy of the repository at commit fac08ebd7, not on this branch. In that copy the built-in `spread`, `stack` and `tile` are rebuilt on the public call, all 751 existing stories render the same normalized DOM as at fac08ebd7, and the unit tests pass.

The full 751-story comparison ran before the renames on this tab. After them, the prototype's own stories were rendered again and their normalized DOM is byte-identical to before, the type check is clean, and the unit tests pass. Every picture on this tab is a render of the code under it, made in the copy today.

#### The call: `defineLayout`

`defineLayout(definition)` takes one object and returns an operator. The operator is called like the built-in ones: `pitched({ gap: 8 }, children)`. The definition has a name, a list of its own options, and one body. The body is either `relate` or `arrange`.

```ts
// A summary with plain type names. The exact declarations from the
// prototype are under "The definition call" further down.
// defineLayout takes one definition and returns an operator.
declare function defineLayout<O>(
  definition: RelateDefinition<O> | ArrangeDefinition<O>
): (opts: O & BoxOptions, children: Node[]) => Node;

type RelateDefinition<O> = {
  name: string;
  options: (keyof O)[];
  check?: (opts: O, children: Node[]) => void;
  // Returns constraints among the children.
  relate: (
    children: ChildHandle[],
    opts: O,
    tools: {
      // A child's size, as lengths that may depend on the scale.
      measure(child: ChildHandle): { w: Length; h: Length };
      // "x", "y", or a name the coordinate space declares, as 0 or 1.
      axis(name: string, what: string): 0 | 1;
    }
  ) => { relations: Constraint[]; orientation?: 0 | 1 };
};

type ArrangeDefinition<O> = {
  name: string;
  options: (keyof O)[];
  check?: (opts: O, children: Node[]) => void;
  // Pixels asked for on x and y. Undefined on an axis: fill the bounds.
  request?: (
    children: Child[],
    opts: O
  ) => [number | undefined, number | undefined];
  // Each child's bounds, once the operator's own bounds are known.
  arrange: (
    bounds: { w: number; h: number; shape?: Polygon },
    children: Child[],
    opts: O
  ) => { bounds: (Box | Polygon)[] };
};

type Box = { x: number; y: number; w: number; h: number };
type Polygon = { points: [number, number][] };
```

| Field                                                | What it is                                                                                                                                                                                                                                                                                                                                                                |
| ---------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `name`                                               | The operator's name. It is used only in error messages.                                                                                                                                                                                                                                                                                                                   |
| `options`                                            | The names of the options that belong to this operator, e.g., `["gap"]`. Every other option the caller passes (`w`, `h`, `x`, `y`, `key`, `axes`) is an ordinary box option and is handled for you.                                                                                                                                                                        |
| `check` (optional)                                   | A function that looks at the options and children once, when the operator is called, and throws if they are wrong.                                                                                                                                                                                                                                                        |
| `relate(children, opts, tools)`                      | Use this body when the arrangement does not depend on how much space the operator gets. It returns constraints among the children. `children` are handles you pass to `Constraint` calls. `opts` are the operator's own options. `tools.measure(child)` gives a child's width and height as lengths. `tools.axis(name)` turns an axis name such as `"theta"` into 0 or 1. |
| `arrange(bounds, children, opts)`                    | Use this body when the arrangement depends on the operator's bounds, as a treemap's does. It runs once the bounds are known and returns one box or polygon per child, in pixels. `bounds` is `{ w, h }`.                                                                                                                                                                  |
| `request(children, opts)` (optional, with `arrange`) | How many pixels the operator asks for on each axis. Left out, the operator fills whatever bounds it is given.                                                                                                                                                                                                                                                             |

What `relate` returns is `{ relations, orientation }`. `relations` is the list of constraints.

> **`orientation` should not be in this API.** It is 0 when the children run along x and 1 when they run along y. The engine reads it for three things: which way a column reads (top to bottom), which axis an `axes` option under a coordinate space applies to, and a check on flexible parts. All three can be worked out from the `Constraint.distribute` the body already returns, because that constraint names its direction. The prototype asks the author to repeat it only because the built-in `spread` stamps this value on its node today (issue \#1039, which calls that stamp a second source of truth, lists it for removal). Recommended: drop the field and derive it.

#### Words used on this tab

- **Operator.** A function that takes children and arranges them, e.g., `spread` or `tile`.
- **Constraint.** A fact about the children's positions that the solver keeps, e.g., `Constraint.align` (these line up at their start) or `Constraint.distribute` (these follow one another with a gap). `Constraint.position` pins a child at a point or between two edges, and it is the escape hatch.
- **Expansion.** The constraints an operator's body returns for its actual children.
- **Bounds.** The rectangle, in pixels, that a parent gives a child to lay itself out in. SwiftUI uses the same word for the argument of `placeSubviews(in:)`. A child's bounds are a box `{ x, y, w, h }` or a **polygon** `{ points }`, the same shape the `polygon` mark takes.
- **Scale, written σ.** Pixels per data unit. The solver picks σ so that the visualization fits the size it is given.
- **Scope.** A group of nodes that share one scale.
- **Glue.** What `stack` does and `spread` does not. Glued children add up into one data space, so the stack's length is the sum of theirs, with no gap.
- **Size request.** What a node asks its parent for on each axis, as a function of σ. A bar 3 data units wide asks for 3σ pixels.
- **Length.** A size that may depend on σ, e.g., 9σ + 6, written before σ is known.
- **Claim walk.** The pass that works out each node's size request. The word appears in the prototype's doc comments.

The prototype first called the bounds a "room" and a polygon a "ring", and both words were replaced because neither has precedent outside GoFish. Issue \#1410 checks every layout engine term against what other layout systems call it and proposes renames, and "bounds" is its first row.

### Defining and using a custom layout

Each card shows the picture, the definition in full, the use, what the use expands into for its actual children, and the numbers that show it works. The code is copied from the copy's stories file, `LayoutProtocol.stories.tsx` in `stories/_proposals`. A definition has one of two bodies. `relate` returns constraints. `arrange` returns each child's bounds once the operator's own bounds are known. The section on the definition call below says why there are two.

#### A row pitched by its widest child (prototype)

Each child starts the same distance after the one before it. That distance, the pitch, is the widest child's width plus a gap. The top row is eight words and the bottom row is eight 6 px squares, each a `pitched` row.

![Eight words spaced evenly, and eight small squares below](img/lp-pitched-labels.png)

_Story **PitchedLabels**. The words start every 56.6035 px and the squares every 14 px._

**Definition**

```ts
// Every child starts the same distance after the one before it: the widest
// child's width plus `gap`. The distance is a length read off the children,
// so the row's size request is derived by the solver, in the scale.
const pitched = defineLayout<{ gap?: number }>({
  name: "pitched",
  options: ["gap"],
  relate: (children, { gap = 8 }, { measure }) => {
    const pitch = maxLength(...children.map((c) => measure(c).w)).add(gap);
    return {
      relations: [
        Constraint.align({ y: "start" }, children),
        Constraint.distribute(
          { dir: "x", spacing: Spacing.pitch(pitch, { at: "start" }) },
          children
        ),
      ],
      orientation: 0,
    };
  },
});
```

The body reads each child's width as a length with `measure(c).w`, takes the largest with `maxLength`, adds the gap, and hands the result to `Spacing.pitch`. It returns two constraints and never sees a pixel.

`measure(child)` is the prototype's spelling, and the name is open, because "measure" already means a unit of measure in GoFish. The design note suggests `size(child)`.

**Use**

```ts
const words = ["a", "row", "of", "labels", "pitched", "by", "the", "widest"];

const container = initializeContainer();
layer([
  spread({ dir: "y", spacing: 6, alignment: "start" }, [
    pitched(
      { gap: 8 },
      words.map((t) => text({ text: t, fontSize: 14 }))
    ),
    pitched(
      { gap: 8 },
      words.map(() => rect({ w: 6, h: 6, fill: "#4190c5" }))
    ),
  ]),
]).render(container, { axes: false });
```

**What it expands into**

```js
// texts: the eight texts "a", "row", "of", "labels", "pitched", "by", "the"
// and "widest". A text's width does not change with the scale.
Constraint.align({ y: "start" }, texts);
Constraint.distribute(
  { dir: "x", spacing: Spacing.pitch(pitch, { at: "start" }) },
  texts
);
// pitch = the widest word's width + 8 = 48.6035 + 8 = 56.6035 px
// The second row's children are 6 px squares: pitch = 6 + 8 = 14 px.
```

The words start at x = 0, 56.6035, 113.207 and so on. The pitch is the widest word's width, 48.6035, plus the gap of 8. The squares start at x = 0, 14, 28 and so on.

#### The same row over data widths, fit to 400 px (prototype)

Here the children are bars whose widths are data. A bar's width in pixels depends on σ, so the pitch does too, and the solver must find σ with the pitch inside the row's size request. This is why `measure` returns a length and not a number of pixels.

![Eight yellow bars of different widths, evenly pitched across 400 px](img/lp-pitched-bars-fit.png)

_Story **PitchedBarsFit**. The last bar ends at 400.0000 px._

**Definition**

The same `pitched` as in the card above.

**Use**

```ts
const widths = [3, 1, 4, 1, 5, 9, 2, 6];

const container = initializeContainer();
countRuns(
  container,
  layer({ w: 400, h: 120 }, [
    pitched(
      { gap: 6 },
      widths.map((w) => rect({ w: v(w), h: 100, fill: "#f2cf57" }))
    ),
  ]).render(container, { axes: false })
);
```

**What it expands into**

```js
// bars: eight rects 100 px tall whose widths are data, 3, 1, 4, 1, 5, 9, 2
// and 6. σ is the scale, in pixels per data unit.
Constraint.align({ y: "start" }, bars);
Constraint.distribute(
  { dir: "x", spacing: Spacing.pitch(pitch, { at: "start" }) },
  bars
);
// pitch = max(3σ, 1σ, 4σ, 1σ, 5σ, 9σ, 2σ, 6σ) + 6 = 9σ + 6
// width of the row = 7 pitches + the last bar = 7(9σ + 6) + 6σ = 69σ + 42
// The layer is 400 px wide: 69σ + 42 = 400, so σ = 358 / 69 = 5.1884.
```

- The solver finds σ = 5.1884 for 400 px.
- The first bar is 15.5652 px wide, which is 3σ, and the bars start every 52.6957 px, which is 9σ + 6.
- The last bar starts at 368.8696 and is 31.1304 px wide, which is 6σ, so it ends at 400.0000.
- The render ran the layout pipeline once. The story counts the runs and prints the count under the picture.

#### A squarified treemap that reads its bounds (prototype)

The squarify rule needs the treemap's own width and height, in pixels, to decide where each row of cells ends. So this definition uses the second body, `arrange`, which runs once the treemap's bounds are known and returns each child's bounds. The built-in beside it is `tile` with `Tiling.squarify`.

![Squarified treemap of 20 countries, written by a user](img/lp-user-squarify.png)

_Story **UserSquarify**, the user's **squarified**._

![Squarified treemap of 20 countries, built-in tile](img/lp-builtin-squarify.png)

_Story **BuiltinSquarify**, the built-in **tile**._

**Definition**

```ts
const box = ([x0, y0, x1, y1]: Rect) => ({
  x: x0,
  y: y0,
  w: x1 - x0,
  h: y1 - y0,
});

// The whole layout definition: no size request (it fills its bounds), and
// once its bounds are known, each child's bounds.
const squarified = defineLayout<{ weights: number[] }>({
  name: "squarified",
  options: ["weights"],
  arrange: ({ w, h }, _children, { weights }) => ({
    bounds: squarify(weights, [w, h]).map(box),
  }),
});
```

**The `squarify` helper, 58 lines of plain TypeScript with no GoFish imports**

```ts
type Rect = [number, number, number, number]; // x0, y0, x1, y1
const PHI = (1 + Math.sqrt(5)) / 2;

// The squarify rule (Bruls et al. 2000) as d3's `squarifyRatio` runs it:
// add items to a row while its worst aspect ratio does not get worse, lay
// the row along the box's shorter side, and go on in what is left.
function squarify(weights: number[], [w, h]: [number, number]): Rect[] {
  const out: Rect[] = [];
  let [x0, y0, x1, y1] = [0, 0, w, h];
  let value = sum(weights);
  let i0 = 0;
  while (i0 < weights.length) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    let i1 = i0;
    let rowSum = weights[i1++];
    let lo = rowSum;
    let hi = rowSum;
    const alpha = Math.max(dy / dx, dx / dy) / (value * PHI);
    let beta = rowSum * rowSum * alpha;
    let best = Math.max(hi / beta, beta / lo);
    for (; i1 < weights.length; i1++) {
      const wv = weights[i1];
      const s = rowSum + wv;
      beta = s * s * alpha;
      const ratio = Math.max(Math.max(hi, wv) / beta, beta / Math.min(lo, wv));
      if (ratio > best) break;
      rowSum = s;
      lo = Math.min(lo, wv);
      hi = Math.max(hi, wv);
      best = ratio;
    }
    if (dx < dy) {
      // A row along x at the top.
      const ry1 = value ? y0 + (dy * rowSum) / value : y1;
      let x = x0;
      for (let i = i0; i < i1; i++) {
        const nx = x + (weights[i] * dx) / rowSum;
        out[i] = [x, y0, nx, ry1];
        x = nx;
      }
      y0 = ry1;
    } else {
      // A column along y at the left.
      const rx1 = value ? x0 + (dx * rowSum) / value : x1;
      let y = y0;
      for (let i = i0; i < i1; i++) {
        const ny = y + (weights[i] * dy) / rowSum;
        out[i] = [x0, y, rx1, ny];
        y = ny;
      }
      x0 = rx1;
    }
    value -= rowSum;
    i0 = i1;
  }
  return out;
}
```

`squarify` is the squarify rule as d3's `squarifyRatio` runs it, with the golden ratio, written from scratch. It returns one rectangle `[x0, y0, x1, y1]` per weight, and `box` turns each into a box.

**Use**

```ts
const cell = (d: Country) =>
  rect({ fill: v(d.continent), stroke: "white", strokeWidth: 1 });

const userTreemap = (rows: Country[]) =>
  squarified({ weights: rows.map((d) => d.pop) }, rows.map(cell));

const builtinTreemap = (rows: Country[]) =>
  tile(
    { size: rows.map((d) => v(d.pop)), tiling: Tiling.squarify, round: false },
    rows.map(cell)
  );

// How many times the render ran the layout pipeline (a prototype counter
// in gofish.tsx), written under the picture.
const countRuns = (container: HTMLElement, rendered: Promise<unknown>) => {
  const g = globalThis as { __gofishLayoutRuns?: number };
  g.__gofishLayoutRuns = 0;
  rendered.then(() => {
    const p = document.createElement("pre");
    p.textContent = `pipeline runs: ${g.__gofishLayoutRuns}`;
    container.appendChild(p);
  });
};

const alone = (node: () => any) => () => {
  const container = initializeContainer();
  countRuns(
    container,
    layer({ w: 360, h: 300 }, [node()]).render(container, { axes: false })
  );
  return container;
};

export const UserSquarify: StoryObj = {
  render: alone(() => userTreemap(countries)),
};
export const BuiltinSquarify: StoryObj = {
  render: alone(() => builtinTreemap(countries)),
};
```

**What it returns**

```js
// The body runs once, with bounds { w: 360, h: 300 }, and returns one box
// per child, in child order (the 20 largest countries, largest first).
[
  { x: 0, y: 0, w: 182.9656, h: 150.9514 }, // India
  { x: 0, y: 150.9514, w: 182.9656, h: 149.0486 }, // China
  { x: 182.9656, y: 0, w: 69.6086, h: 93.0808 }, // United States
  { x: 252.5742, y: 0, w: 57.557, h: 93.0808 }, // Indonesia
  // ... 16 more
];
```

This body returns bounds, not constraints, so its use does not yet expand into constraints. The card "The second body is not constraints yet" below says why, and shows the treemap written with a constraint instead.

- The normalized DOM of the two stories is byte for byte identical.
- The drawn rectangles are the boxes above moved half a pixel right and down, e.g., India's is at x = 0.5, y = 0.5 with width 182.9656. The built-in draws the same numbers, so the user layout adds no shift of its own.
- Neither story writes a layout warning.
- Each render ran the layout pipeline once.

#### The treemap inside a larger visualization (prototype)

The same treemap under a title in a `spread`, with an arrow from the title to China's cell. The treemap's bounds are what the spread leaves it. The arrow reads the cell from outside the treemap, by name.

![Title China above a treemap, with an arrow toward China's cell](img/lp-user-in-spread.png)

_Story **UserInSpread**, the user's **squarified**._

![The same picture with the built-in tile](img/lp-builtin-in-spread.png)

_Story **BuiltinInSpread**, the built-in **tile**._

```ts
const panelWithArrow = (treemap: (rows: Country[]) => any) => () => {
  const container = initializeContainer();
  const cells = countries.map((d) =>
    d.country === "China" ? cell(d).name("china") : cell(d)
  );
  const tm =
    treemap === userTreemap
      ? squarified({ weights: countries.map((d) => d.pop) }, cells)
      : tile(
          {
            size: countries.map((d) => v(d.pop)),
            tiling: Tiling.squarify,
            round: false,
          },
          cells
        );
  countRuns(
    container,
    layer({ w: 400, h: 320 }, [
      spread({ dir: "y", spacing: 24, alignment: "start" }, [
        text({ text: "China", fontSize: 13 }).name("title"),
        tm,
      ]),
    ])
      .relate(() => [arrow({}, [ref("title"), ref("china")])])
      .render(container, { axes: false })
  );
  return container;
};

export const UserInSpread: StoryObj = { render: panelWithArrow(userTreemap) };
export const BuiltinInSpread: StoryObj = {
  render: panelWithArrow(builtinTreemap),
};
```

The normalized DOM of the two stories is identical, and each render ran the layout pipeline once. China's cell is the large one at the lower left. The arrow ends a little above that cell's top edge, at the same point for both treemaps. Whether that gap is the arrow's intended padding was not checked.

The same treemap under `Coord.polar()`:

![The treemap warped into a disk by a polar coordinate space](img/lp-user-polar.png)

_Story **UserPolar**._

![The built-in tile warped the same way](img/lp-builtin-polar.png)

_Story **BuiltinPolar**._

```ts
const polar = (treemap: (rows: Country[]) => any) => () => {
  const container = initializeContainer();
  layer({ coord: Coord.polar(), w: 300, h: 300 }, [treemap(countries)]).render(
    container,
    { axes: false }
  );
  return container;
};
export const UserPolar: StoryObj = { render: polar(userTreemap) };
export const BuiltinPolar: StoryObj = { render: polar(builtinTreemap) };
```

The normalized DOM of the two stories is identical. An `arrange` body works in its own flat frame, and the coordinate space warps the result, as it does for the built-in.

#### A `spread` written by a user (prototype)

The built-in `spread` is nothing special. This `row` is a `relate` definition of 15 lines that aligns its children across `dir` and distributes them along it. `axes.axis(dir, ...)` turns an axis name into axis 0 or 1, so `dir: "theta"` works under a polar coordinate space.

![Eight blue bars in a row](img/lp-user-row.png)

_Story **UserRow**, the user's **row**._

![The same eight bars](img/lp-builtin-row.png)

_Story **BuiltinRow**, the built-in **spread**._

![Eight wedges of different lengths around a center](img/lp-user-row-polar.png)

_Story **UserRowPolar**, **row** along theta._

![The same eight wedges](img/lp-builtin-row-polar.png)

_Story **BuiltinRowPolar**, **spread** along theta._

**Definition**

```ts
const row = defineLayout<{ dir?: string; spacing?: number }>({
  name: "row",
  options: ["dir", "spacing"],
  relate: (children, { dir = "x", spacing = 8 }, axes) => {
    const along = axes.axis(dir, "row({ dir })");
    const [alongName, acrossName] = along === 0 ? ["x", "y"] : ["y", "x"];
    return {
      relations: [
        Constraint.align({ [acrossName]: "start" }, children),
        Constraint.distribute({ dir: alongName, spacing }, children),
      ],
      orientation: along,
    };
  },
});
```

**Use**

```ts
const heights = [3, 1, 4, 1, 5, 9, 2, 6];
const bars = () =>
  heights.map((h) => rect({ w: 24, h: v(h), fill: "#4190c5" }));
const inBox = (node: () => any, coord?: any) => () => {
  const container = initializeContainer();
  layer(coord ? { coord, w: 240, h: 240 } : { w: 300, h: 160 }, [
    node(),
  ]).render(container, { axes: false });
  return container;
};

export const UserRow: StoryObj = {
  render: inBox(() => row({ spacing: 8 }, bars())),
};
export const BuiltinRow: StoryObj = {
  render: inBox(() =>
    spread({ dir: "x", spacing: 8, alignment: "start" }, bars())
  ),
};
// Under polar, along `theta`: equal data widths, so each bar is a wedge.
const wedges = () =>
  heights.map((h) =>
    rect({ w: v(1), h: v(h), fill: "#4190c5", stroke: "white" })
  );
export const UserRowPolar: StoryObj = {
  render: inBox(
    () => row({ dir: "theta", spacing: 0 }, wedges()),
    Coord.polar()
  ),
};
export const BuiltinRowPolar: StoryObj = {
  render: inBox(
    () => spread({ dir: "theta", spacing: 0, alignment: "start" }, wedges()),
    Coord.polar()
  ),
};
```

**What it expands into**

```js
// UserRow: dir "x" is axis 0, so the row aligns on y and distributes on x.
Constraint.align({ y: "start" }, bars);
Constraint.distribute({ dir: "x", spacing: 8 }, bars);

// UserRowPolar: under Coord.polar(), dir "theta" is axis 0 too, so the
// constraints name the same axes, and axis 0 is the angle.
Constraint.align({ y: "start" }, wedges);
Constraint.distribute({ dir: "x", spacing: 0 }, wedges);
```

The normalized DOM of **UserRow** and **BuiltinRow** is identical, and so is that of **UserRowPolar** and **BuiltinRowPolar**.

#### What a wrong definition does (prototype)

Three wrong definitions, each rendered. The prototype checks one mistake in each body and leaves others unchecked.

An `arrange` body that returns bounds for 19 of its 20 children:

```ts
// An `arrange` body that leaves out the first child's bounds.
const squarifiedMissingOne = defineLayout<{ weights: number[] }>({
  name: "squarified",
  options: ["weights"],
  arrange: ({ w, h }, _children, { weights }) => ({
    bounds: squarify(weights, [w, h]).map(box).slice(1),
  }),
});
export const ErrorBoundsCount: StoryObj = {
  render: failing(() =>
    squarifiedMissingOne(
      { weights: countries.map((d) => d.pop) },
      countries.map(cell)
    )
  ),
};
```

The render fails with this message:

```text
squarified: its arrangement gives bounds for 19 children, but it has 20. Give each child its bounds.
```

A `relate` body that asks for the pixels of a length the scale changes, here the width of a data bar:

```ts
// A `relate` body that asks for the pixels of a length the scale changes.
const pitchedInPixels = defineLayout<{ gap?: number }>({
  name: "pitched",
  options: ["gap"],
  relate: (children, { gap = 8 }, { measure }) => {
    const widest = Math.max(...children.map((c) => measure(c).w.pixels));
    return {
      relations: [
        Constraint.align({ y: "start" }, children),
        Constraint.distribute(
          { dir: "x", spacing: Spacing.pitch(widest + gap, { at: "start" }) },
          children
        ),
      ],
      orientation: 0,
    };
  },
});
export const ErrorPixelsOfScaledLength: StoryObj = {
  render: failing(() =>
    pitchedInPixels(
      { gap: 6 },
      widths.map((w) => rect({ w: v(w), h: 100, fill: "#f2cf57" }))
    )
  ),
};
```

The render fails with this message:

```text
a measured length changes with the scale, so it has no pixels before the scale is solved. Compose it with add, sub, times and maxLength, and give it to a relation.
```

The message does not name the operator, because it comes from the length, which does not know which definition read it. Both errors are thrown during layout, after `render` has returned, so they reach the page as unhandled errors and the promise `render` returns does not reject. The stories catch them with a window listener to print them.

A `relate` body that leaves its first child (red) out of every constraint. Nothing checks this. The red bar lands at the layer's origin, under the first bar the constraints place:

![Seven blue bars in a row, with a red bar partly hidden under the first](img/lp-unchecked-dropped-child.png)

_Story **UncheckedDroppedChild**. No error and no warning._

```ts
// A `relate` body that leaves the first child (red) out of its relations.
// It is not checked: the red bar lands at the layer's origin, under the
// first bar the relations place.
const dropsOne = defineLayout<{}>({
  name: "dropsOne",
  options: [],
  relate: (children) => ({
    relations: [
      Constraint.align({ y: "start" }, children.slice(1)),
      Constraint.distribute({ dir: "x", spacing: 8 }, children.slice(1)),
    ],
    orientation: 0,
  }),
});
export const UncheckedDroppedChild: StoryObj = {
  render: failing(() =>
    dropsOne({}, [
      rect({ w: 24, h: v(heights[0]), fill: "#d1495b" }),
      ...bars().slice(1),
    ])
  ),
};
```

A `relate` body cannot create or remove a child, because it returns constraints and not nodes. Naming a child in two constraints on the same axis is how constraints normally combine, so it is not a mistake the protocol can see.

### The standard library on the same call

The built-in `spread`, `stack` and `tile` are defined with `defineLayout` in the copy. The line counts are these. `tile.tsx` went from 466 to 278 lines, because the engine code it held moved into `layoutProtocol.ts`. `spread.tsx` went from 371 to 413 lines. `layoutProtocol.ts` is new and has 415 lines. Before the renames on this tab the counts were 273 and 391. The renames added the `Box` and `Polygon` types and the code that turns them into the engine's outlines.

#### `spread` (prototype)

The key lines of its `relate` body, with comments removed (`spread.tsx` lines 235 to 263 in the copy):

```ts
return {
  relations: [
    Constraint.align({ [alignAxis]: alignment }, refs),
    Constraint.distribute(
      {
        dir: stackAxis,
        spacing,
        glue,
        order: reverse ? "reverse" : "forward",
        baseline:
          baseline?.kind === "at"
            ? { ...baseline, part: refs[baseline.part] }
            : baseline,
        hasMidpoint,
        measure: axisMeasures?.[dir],
        hasOrder,
      },
      refs
    ),
  ],
  orientation: stackDir,
};
```

**The whole implementation in the copy, spread.tsx lines 36 to 266**

```ts
/**
 * `Spread` arranges its children along `dir` with spacing and aligns them on the
 * cross axis. It **elaborates to `layer + distribute + align`**: #547 proved the
 * space fold, budget, and auto-fit are identical to the bespoke spread, and #549
 * made the scale handling match (fresh child array, no parent mutation). `stack` is
 * `spread({ glue: true })`; `spreadX`/`spreadY` fix `dir`. The IR keeps `spread`/
 * `stack` (the fluent operator wrapper's `serialize` tag), so this elaboration is below the IR.
 *
 * `size` (per-entry stack-axis extent, #700 Phase 2) wraps each child in its
 * own sized layer BEFORE the align/distribute elaboration below: `layer({ [w|h]:
 * size[i] }, [child])` on the stack axis. A prop-less child (e.g. a rect with
 * only `fill`) fills its wrapper's proposed size, so the usual mark stays
 * unchanged; only the wrapping is added. `size: field(<name>).normalize()`
 * computes each entry's share of the window (see fieldExpr.ts's
 * `applyWindowMaps`) as a data-driven size claim on the wrapper, whose
 * content layer.tsx nests in the wrapper's box as a sized node: the general
 * rule that a data-valued size nests its content.
 */
export const Spread = createNodeOperator(
  async (
    {
      key,
      dir,
      spacing,
      alignment = "baseline",
      reverse = false,
      glue = false,
      baseline,
      hasMidpoint,
      hasOrder,
      size,
      axes,
      axisMeasures,
      ...fancyDims
    }: {
      key?: string;
      /** The axis to spread along: `x`/`y`, a name the enclosing coordinate
       *  space declares (`theta`, `lon`, ...), or an axis index. */
      dir: AxisName | Direction;
      /** How far apart neighbors are: a {@link Spacing} strategy, or a bare
       *  amount, which is `Spacing.box(amount)`. */
      spacing?: Gap | Spacing;
      alignment?: Alignment;
      reverse?: boolean;
      // When true, treat as a stack: glue children together, summing their
      // sizes into a POSITION at this level. `spacing` is ignored.
      glue?: boolean;
      /** Where the spread or stack puts its own 0 (`Baseline`), the part of
       *  an `at` a child index. Omitted: a stack's is `Baseline.start()`,
       *  and a spread's 0 is its start. In a flow the split sets it from
       *  the `baseline` option, whose `at` part is a value of the `by`
       *  column, or from a `HasMidpoint` column (`stackBaseline` in
       *  schema.ts). A spread takes every baseline but `wiggle`, and only
       *  for placement: its type stays a sequence of separate spaces. */
      baseline?: StackBaseline<number>;
      /** The `by` column's order has a midpoint (`HasMidpoint`), which set
       *  `baseline`: the split sets it, and the stack checks that each part
       *  is a nonnegative amount. Ignored without `glue`. */
      hasMidpoint?: boolean;
      /** The `by` column's values have an order (`HasOrder`, from the chart's
       *  `schema`): the split sets it, and the ORDINAL space this spread
       *  folds carries it, so its axis knows its keys are ordered. */
      hasOrder?: boolean;
      /** Per-entry stack-axis extent — one value per child, in child order.
       *  Wraps each child in a sized layer on the stack axis before the
       *  align/distribute elaboration. See the doc comment above. */
      size?: MaybeValue<number>[];
      /** Override axis rendering for this node. true/false applies to both
       * dims; object form controls x/y independently. */
      axes?: boolean | { x?: AxisOptions; y?: AxisOptions };
      /** Resolved grouping field per axis name, injected by createOperator (the
       *  `by` field keyed by `dir`, e.g. `{ x: "lake" }`). Stamped onto the
       *  ORDINAL space the stack distribute builds so a category axis names
       *  itself off its own space. */
      axisMeasures?: Record<string, string | undefined>;
    } & FancyDims<MaybeValue<number>>,
    children: GoFishAST[] | Collection<GoFishAST>
  ) => {
    if ((fancyDims as any).normalize !== undefined) {
      throw new Error(
        "spread/stack: `normalize: true` was removed — use " +
          "`size: field(<field-name>).normalize()` instead (#700 Phase 2)."
      );
    }

    children = unwrapLodashArray(children);
    // An axis index is the same axis as its scope-free name (0 is `x`), so
    // every use below can key by name.
    const dirName: AxisName = typeof dir === "number" ? axisName(dir) : dir;

    let childList = children as GoFishAST[];

    if (size !== undefined) {
      if (size.length !== childList.length) {
        throw new Error(
          `spread/stack: \`size\` has ${size.length} entries but there are ` +
            `${childList.length} children — one size value is required per child.`
        );
      }
      // The wrapper's size is on the `dir` axis, named the same way `dir`
      // names it, so it resolves in the same scope pass as `dir` itself.
      childList = await Promise.all(
        childList.map(async (child, i) => {
          const wrapped = (await layer(
            { dims: { [dirName]: { size: size[i] } } } as any,
            [child]
          )) as GoFishNode;
          // Copy split identity onto the wrapper so downstream ordinal-axis
          // labeling / resolve()-by-key see the same key/datum the unwrapped
          // child would have — the wrapper is purely a sizing shim.
          if (child instanceof GoFishNode) {
            wrapped.setKey(child.key ?? "");
            wrapped._syntheticKey = child._syntheticKey;
            wrapped.keyCell = child.keyCell;
            wrapped.keyBy = child.keyBy;
            (wrapped as any).__splitBy = (child as any).__splitBy;
            wrapped.datum = child.datum;
          }
          return wrapped;
        })
      );
    }

    return SpreadLayout(
      {
        key,
        dir: dirName,
        spacing,
        alignment,
        reverse,
        glue,
        baseline,
        hasMidpoint,
        hasOrder,
        axisMeasures,
        axes,
        ...fancyDims,
      } as any,
      childList
    );
  }
);

type SpreadRelateProps = {
  dir: AxisName;
  spacing?: Gap | Spacing;
  alignment: Alignment;
  reverse: boolean;
  glue: boolean;
  baseline?: StackBaseline<number>;
  hasMidpoint?: boolean;
  hasOrder?: boolean;
  axisMeasures?: Record<string, string | undefined>;
};

/**
 * The layout of `spread` and `stack` (`defineLayout` with `relate`): an
 * align across `dir` and a distribute along it, among the children, in the
 * one solve of the layer the spread is. Its arrangement does not depend on
 * its bounds, so the solver derives its size request.
 */
const SpreadLayout = defineLayout<SpreadRelateProps>({
  name: "spread",
  options: [
    "dir",
    "spacing",
    "alignment",
    "reverse",
    "glue",
    "baseline",
    "hasMidpoint",
    "hasOrder",
    "axisMeasures",
  ],
  relate: (
    refs,
    {
      dir,
      spacing,
      alignment,
      reverse,
      glue,
      baseline,
      hasMidpoint,
      hasOrder,
      axisMeasures,
    },
    axes
  ) => {
    const stackDir = axes.axis(dir, `spread({ dir })`);
    const alignAxis = axisName((1 - stackDir) as Direction);
    const stackAxis = axisName(stackDir);
    // In the combinator form the part of an `at` is a child index.
    if (baseline?.kind === "at" && refs[baseline.part] === undefined)
      throw new Error(
        `${glue ? "stack" : "spread"}: its baseline is ` +
          `\`Baseline.at(${baseline.part}, ...)\`, a child index, but it ` +
          `has ${refs.length} ${refs.length === 1 ? "child" : "children"}.`
      );
    return {
      relations: [
        // The cross-axis align: it shares the frame (unions the children's
        // domain) and, for free children (bars), commits a baseline. A
        // self-positioned child (a scatter facet) is left alone by `align`
        // automatically: the placement solver reads the child's abstract
        // placement, so no guard flag.
        Constraint.align({ [alignAxis]: alignment }, refs),
        Constraint.distribute(
          {
            dir: stackAxis,
            spacing,
            glue,
            order: reverse ? "reverse" : "forward",
            baseline:
              baseline?.kind === "at"
                ? { ...baseline, part: refs[baseline.part] }
                : baseline,
            hasMidpoint,
            // The grouping field for this (stack) axis: the ORDINAL space's
            // measure, so a spread-by-category axis titles itself off its
            // space.
            measure: axisMeasures?.[dir],
            hasOrder,
          },
          refs
        ),
      ],
      orientation: stackDir,
    };
  },
});
```

**Before, at fac08ebd7: the lines that built the constraints, 65 of the operator's 172**

```ts
// Its constraints refer to the children by slot (`SlotOperand`), so no
// name is looked up and none is given.

// Elaborate to a layer carrying the cross-axis align + the stack distribute.
// `fancyDims` (explicit w/h) flow to the layer, which is then a sized
// node: it maps its keyed domain into that size.
const node = (await layer(
  {
    key,
    ...fancyDims,
  } as any,
  childList
)) as GoFishNode;
// `dir` names an axis in the scope of the spread's children: `x`/`y`, or a
// name the enclosing coordinate space declares (`theta`, `lon`, ...). The
// spread is built before that space exists, so the constraints, which need
// the axis, are installed by the resolveAliases pass, after the layer's
// own `dims` hook (if the spread was given `dims`).
const layerDims = node._elaborateInAxisScope;
node._elaborateInAxisScope = async (outer, inner) => {
  await layerDims?.(outer, inner);
  const stackDir = resolveAxisName(inner, dirName, `spread({ dir })`);
  const alignAxis = axisName((1 - stackDir) as Direction);
  const stackAxis = axisName(stackDir);
  const refs = childSlots(node);
  // In the combinator form the part of an `at` is a child index.
  if (baseline?.kind === "at" && refs[baseline.part] === undefined)
    throw new Error(
      `${glue ? "stack" : "spread"}: its baseline is ` +
        `\`Baseline.at(${baseline.part}, ...)\`, a child index, but it ` +
        `has ${refs.length} ${refs.length === 1 ? "child" : "children"}.`
    );
  // The cross-axis align: it shares the frame (unions the children's
  // domain) and, for free children (bars), commits a baseline. A
  // self-positioned child (a scatter facet) is left alone by `align`
  // automatically — the placement solver reads the child's abstract
  // placement, so no guard flag.
  await node.INTERNAL_relate([
    Constraint.align({ [alignAxis]: alignment }, refs),
    Constraint.distribute(
      {
        dir: stackAxis,
        spacing,
        glue,
        order: reverse ? "reverse" : "forward",
        baseline:
          baseline?.kind === "at"
            ? { ...baseline, part: refs[baseline.part] }
            : baseline,
        hasMidpoint,
        // The grouping field for this (stack) axis → the ORDINAL
        // space's measure, so a spread-by-category axis titles itself
        // off its space.
        measure: axisMeasures?.[dirName],
        hasOrder,
      },
      refs
    ),
  ]);
  // Tag with stack direction so coord can map axis overrides to polar dims.
  node.axisDir = stackDir;
};

if (axes !== undefined) node._axisOverride = axisOverrideOf(axes);
return node;
```

The definition returns an align across `dir` and a distribute along it, the same two constraints the old code installed by hand. From the protocol it needed `axes.axis`, to turn `dir` into an axis inside the coordinate space, and the `orientation` field, which replaces writing the node's private `axisDir`. The file grew by 42 lines because the options are now passed twice, once into the definition and once destructured in its body, and because the definition has its own option type, its list of option names and a doc comment.

It still reaches for these, which a user could not write:

- Four options of `Constraint.distribute` that are not in the IR: `baseline`, `hasMidpoint`, `measure` and `hasOrder` (spread.tsx 249 to 258). A JS user can pass them, but they are not documented and do not cross to Python (gofish-ir `descriptors.ts` 2999).
- The wrapper around the definition, which handles the `size` option, wraps each child in a `layer` and copies private node fields onto the wrapper (`_syntheticKey`, `keyCell`, `keyBy`, `__splitBy`, `datum`, spread.tsx 139 to 153).
- The internal helper `axisName` (spread.tsx 18, 226 and 227) and `createNodeOperator` (spread.tsx 54).

#### `stack` (prototype)

`stack` did not change. It is `spread` with `glue: true`, so it runs the same definition, and the distribute it returns adds the children's data sizes in one data space instead of spacing them.

**Its code in the copy, spread.tsx lines 373 to 413, unchanged**

```ts
/** A stack adds its children's data amounts: each part starts where the one
 * before it ends, in one data space, so there is no spacing or anchor to
 * set. Every part needs a data size along `dir` (`distributeSpaceFold`);
 * parts that only touch are a `spread({ spacing: 0 })`. */
export type StackOptions<T = any> = Omit<
  SpreadOptions<T>,
  "spacing" | "glue" | "anchor"
>;

export function stack(
  opts: StackOptions,
  marks: MarkChild[]
): ReturnType<typeof spread>;
export function stack(opts: StackOptions): Operator<any[], any[]>;
export function stack(
  opts: StackOptions,
  marks?: MarkChild[]
): ReturnType<typeof spread> | Operator<any[], any[]> {
  // A stack has no spacing, so it takes no length there: checked against
  // its own descriptor, not the spread's it forwards to.
  checkLengths(
    Frontend.acceptedFields("operator", "stack"),
    "stack",
    opts as Record<string, unknown>
  );
  const stackOpts: SpreadOptions = { ...opts, glue: true };
  const result =
    marks !== undefined ? spread(stackOpts, marks) : spread(stackOpts);
  // Stack is `spread({glue: true})` under the hood, but the IR wire format
  // discriminates them by type. Re-tag the produced operator/mark so the
  // frontend-IR emitter sees `{ type: "stack", ...stripped-opts }` instead
  // of `{ type: "spread", glue: true, ... }`. Preserve `__combinator` and
  // `children` when present (combinator form) — dropping them would make
  // toJSON emit a leaf-shaped node missing its children.
  const tag = wireOf(result);
  if (tag) {
    const { glue: _glue, ...stackPayload } = tag.opts;
    withWire(result, { ...tag, type: "stack", opts: stackPayload });
  }
  return result;
}
```

#### `tile` (prototype)

The key lines, its `arrange` body with comments removed (`tile.tsx` lines 211 to 250 in the copy):

```ts
arrange: (
  { w, h, shape },
  children,
  {
    spacing = 0,
    padding = 0,
    round = true,
    tiling = squarify(),
    sort = "desc",
    size: sizeChannel,
  }
) => {
  Frontend.checkStrategy("Tiling", tiling, "tile({ tiling })");
  const leafData: LeafDatum[] = children.map((_child, i) => ({
    i,
    weight: resolveWeight(sizeChannel, i),
  }));
  const total = leafData.reduce((acc, d) => acc + d.weight, 0);
  if (total <= 0) for (const d of leafData) d.weight = 1;
  if (sort !== "none")
    leafData.sort((a, b) =>
      sort === "asc" ? a.weight - b.weight : b.weight - a.weight
    );
  const cells = cellsOf(tiling)(
    shape?.points,
    leafData.map((d) => d.weight),
    { spacing, padding, round, size: [w, h], where: where(children) }
  );
  return {
    bounds: byChild(
      leafData.map((d) => d.i),
      cells.map((points) => ({ points }))
    ),
  };
},
```

**The whole definition in the copy, tile.tsx lines 180 to 251**

```ts
/** A `tile` operator as an error message names it: by the field its children are
 *  split by, which each child records (`keyBy`). */
const where = (children: readonly Child[]): string => {
  const by = children[0]?.by;
  return by === undefined ? "tile" : `tile (by "${by}")`;
};

/**
 * `tile` is a layout that reads its bounds (`defineLayout` with `arrange`):
 * it asks for no size of its own, and once its bounds are known it cuts
 * them into one cell per child, each with its weight's share of the area,
 * and gives each child its cell as its bounds.
 */
const TileNode = defineLayout<TileProps>({
  name: "tile",
  options: ["spacing", "padding", "round", "tiling", "sort", "size"],
  check: ({ spacing = 0, padding = 0, size }) => {
    // Its spacing and padding are one number d3 applies on both axes, so a
    // percent has no one size to be a percent of.
    // TODO(#1176): a percent `tile` spacing needs the axis it is of (the
    // smaller side, or each axis on its own), a design question.
    rejectLength("tile's spacing", spacing);
    rejectLength("tile's padding", padding);
    // A tile's area is its entry's share of the total, so the operator adds
    // its entries: their unit must add up (`checkSummable`, #1197). It is
    // checked once here, so the layout below sums the weights as they are.
    checkSummable(
      size?.map(getQuantity).find((q) => q !== undefined),
      "tile({ size })"
    );
  },
  arrange: (
    { w, h, shape },
    children,
    {
      spacing = 0,
      padding = 0,
      round = true,
      tiling = squarify(),
      sort = "desc",
      size: sizeChannel,
    }
  ) => {
    Frontend.checkStrategy("Tiling", tiling, "tile({ tiling })");
    // The weights, one per child.
    const leafData: LeafDatum[] = children.map((_child, i) => ({
      i,
      weight: resolveWeight(sizeChannel, i),
    }));
    // Ensure total > 0 so the tiling doesn't produce NaNs.
    const total = leafData.reduce((acc, d) => acc + d.weight, 0);
    if (total <= 0) for (const d of leafData) d.weight = 1;
    // The order the tiling lays the children out in. The sort is stable,
    // so equal weights keep their child order.
    if (sort !== "none")
      leafData.sort((a, b) =>
        sort === "asc" ? a.weight - b.weight : b.weight - a.weight
      );
    // One cell per child, in the operator's frame, in weight order.
    const cells = cellsOf(tiling)(
      shape?.points,
      leafData.map((d) => d.weight),
      { spacing, padding, round, size: [w, h], where: where(children) }
    );
    return {
      bounds: byChild(
        leafData.map((d) => d.i),
        cells.map((points) => ({ points }))
      ),
    };
  },
});
```

Before, at fac08ebd7, `tile` was a node of its own of 223 lines (tile.tsx 217 to 439). It declared its own scope rules, its own size request, the box it fills, the weights and the tiling, and it laid out and placed each child in its cell by hand. Now the definition is 59 lines. It returns each child's cell as a polygon, and the protocol does the rest, with the same engine code the old node had.

It still reaches for these, which a user could not write:

- `cellsOf`, the internal code of the `Tiling` strategies (tile.tsx 239).
- Two internal checks, `Frontend.checkStrategy` (tile.tsx 223) and `checkSummable` (tile.tsx 206).
- `byChild`, which puts the cells back in child order. It is exported from `layoutProtocol.ts` but not from the library (tile.tsx 245).

#### What the protocol itself reaches for

The call is written inside the engine, so it uses engine internals that a definition does not see. These are the ones that would stay if the call became public.

- A `relate` definition is built as a `layer`, and its body runs in the pass that gives axis names their meaning, by replacing the layer's private `_elaborateInAxisScope` hook (layoutProtocol.ts 191 to 197).
- The one `await` in the protocol is around `INTERNAL_relate` (layoutProtocol.ts 221), because drawing clauses in `.relate` are marks that are built asynchronously today. Constraints alone need nothing asynchronous.
- `INTERNAL_relate` runs `requireLayer`, a check on the node's type by name (\_node.ts 3708 and 3740), and four passes check `type === "coord"` (\_node.ts 2410 and 2484, axisDirection.ts 105, gofish.tsx 1135). \#1279 accepts both as special cases of the domain.
- The orientation and the `axes` option are written to the private fields `axisDir` and `_axisOverride` (layoutProtocol.ts 222, 224 and 385).
- `defineLayout` picks the `relate` path or the `arrange` path by the shape of the definition (layoutProtocol.ts 175). That is a second path, and it goes away if the second body becomes constraints.

### The definition call

These are the public types in `layoutProtocol.ts` in the copy, lines 50 to 156, and the call itself, lines 170 to 179. The library exports `defineLayout` and `maxLength`, and the types `LayoutDefinition`, `RelateDefinition`, `ArrangeDefinition`, `LayoutChild`, `Bounds`, `Box`, `Polygon`, `Arrangement` and `Relations`.

```ts
/** Options every layout operator takes, whatever its definition: its key,
 *  its own box (`w`, `h`, `x`, `y`, `dims`, ...), and its axes. */
export type BoxOptions = {
  key?: string;
  axes?: boolean | { x?: AxisOptions; y?: AxisOptions };
  [box: string]: unknown;
};

/** How a definition names an axis: `x`/`y`, or a name the enclosing
 *  coordinate space declares (`theta`, `r`), resolved once that space is
 *  known. `what` says where the name came from, for the error when no
 *  space declares it. */
export type Axes = {
  axis(name: AxisName | Direction, what: string): 0 | 1;
  /** A child's size request on each axis, as a length (stage 2): a value
   *  in the scale of the scope the child is in, read when the claim walk
   *  asks for it. Lengths compose with `add`, `sub`, `times` and
   *  `maxLength`, and a relation takes them as its gaps; their `pixels`
   *  exist only for a length the scale does not change. */
  measure(child: ConstraintRef): { w: LengthValue; h: LengthValue };
};

/** What a `relate` definition returns. */
export type Relations = {
  /** Relations among the children, for the layer's solve. */
  relations: ConstraintSpec[];
  /** The axis the children are laid out along, if there is one (SwiftUI's
   *  `layoutProperties.stackOrientation`): what an axis override under a
   *  coordinate space, and the check of flexible parts, read. */
  orientation?: 0 | 1;
};

/** A child as an `arrange` definition sees it. */
export type Child = {
  readonly index: number;
  /** What the child asks for on `axis` before the scale is known, in
   *  pixels: a text's width, a rect's literal size. Undefined when it asks
   *  for nothing there and fills the bounds it is given (a rect with no
   *  size, or content its own scale fits to its bounds). */
  request(axis: 0 | 1): number | undefined;
  /** Whether it fills the bounds it is given on `axis`. */
  fillsBounds(axis: 0 | 1): boolean;
  /** The field the flow split it by, for messages. */
  readonly by?: string;
};

/** A rectangle in pixels, in the operator's frame: its corner at `x`, `y`
 *  and its size `w` by `h`. */
export type Box = { x: number; y: number; w: number; h: number };

/** A convex polygon in pixels, in the operator's frame: its corners in
 *  order, with no repeated closing point, as the `polygon` mark takes its
 *  `points`. */
export type Polygon = { points: readonly (readonly [number, number])[] };

/** The bounds an `arrange` definition is given, in pixels, in its own
 *  frame: the box `[0, w] × [0, h]`, and the shape it was offered inside
 *  that box when that is not the whole box (a Voronoi cell). */
export type Bounds = { w: number; h: number; shape?: Polygon };

/** What an `arrange` definition returns: each child's bounds, by child
 *  index, a box or a convex polygon in the operator's frame. A child is
 *  laid out in the box that holds its bounds, with a polygon as its shape,
 *  centered on that box on an axis where it fills its bounds, else on the
 *  polygon's centroid. Bounds with no area hold a child of no size at
 *  their center (the operator's center, for a polygon with no points). */
export type Arrangement = { bounds: (Box | Polygon)[] };

type Common<O> = {
  /** The operator's name, for messages. */
  name: string;
  /** The keys of the options that are the definition's own. Every other
   *  option is a {@link BoxOptions} key. */
  options: readonly (keyof O & string)[];
  /** Checks on the options and children, run once when the operator is
   *  called. */
  check?: (opts: O, children: readonly GoFishAST[]) => void;
};

export type RelateDefinition<O> = Common<O> & {
  /** The relations among `children` (handles for `Constraint` calls), once
   *  the axis names have their meaning. Runs once per node. */
  relate: (children: ConstraintRef[], opts: O, axes: Axes) => Relations;
};

export type ArrangeDefinition<O> = Common<O> & {
  /** Its size request on each axis before the scale is known, in pixels,
   *  from its children's ({@link Child.request}). Undefined on an axis: it
   *  asks for nothing and fills the bounds it is given. Omitted: it fills
   *  on both. Runs once per claim walk. */
  request?: (
    children: Child[],
    opts: O
  ) => [number | undefined, number | undefined];
  /** Each child's bounds once its own bounds are known. Runs once per
   *  layout. Must not create marks: it returns bounds, not nodes. */
  arrange: (bounds: Bounds, children: Child[], opts: O) => Arrangement;
};

export type LayoutDefinition<O> = RelateDefinition<O> | ArrangeDefinition<O>;

/** The operator a definition defines: a combinator over a child list, as
 *  `spread(opts, children)` and `tile(opts, children)` are. */
export type LayoutOperator<O> = (
  opts: O & BoxOptions,
  children?: unknown
) => PromiseWithRender<GoFishNode>;

/** Define a layout operator (see the module comment). */
export function defineLayout<O>(def: LayoutDefinition<O>): LayoutOperator<O> {
  return createNodeOperator((opts: O & BoxOptions, children: GoFishAST[]) => {
    const { own, box } = split(def, opts);
    def.check?.(own, children);
    return "relate" in def
      ? relateNode(def, own, box, children)
      : arrangeNode(def, own, box, children);
  }) as unknown as LayoutOperator<O>;
}
```

Two names are open. `defineLayout` may instead be part of `defineOperator`, the public call \#692 plans beside `defineMark`. `measure(child)` may become `size(child)`. The callout below gives a recommendation.

| Body                        | Returns                               | Knows when it runs                                                | Takes part in fitting                                | A ref from outside can reach a child                                      | Shares a scale with its children     |
| --------------------------- | ------------------------------------- | ----------------------------------------------------------------- | ---------------------------------------------------- | ------------------------------------------------------------------------- | ------------------------------------ |
| `relate`, without `measure` | constraints                           | the children as handles, the axis names                           | yes                                                  | yes                                                                       | yes                                  |
| `relate`, with `measure`    | constraints whose numbers are lengths | also the children's sizes, as lengths                             | yes                                                  | yes                                                                       | yes                                  |
| `arrange`                   | each child's bounds                   | also its own bounds in pixels, and each child's request in pixels | no, it fills its bounds or asks for a size in pixels | yes, after layout, as the arrow shows, but not while sizes are worked out | no, each child is a scope of its own |

A `relate` body asks a child one thing, `measure(child)`, which gives its width and height as lengths. A length supports four operations, and asking it for pixels throws when the scale changes it, with the message shown in example (f):

- `a.add(b)`, where `b` is a length or pixels.
- `a.sub(b)`.
- `a.times(k)`, for a number `k`.
- `maxLength(a, b, ...)`, the larger at every σ.

<!-- end list -->

```ts
export class LengthValue {
  // ... its percent, pixel and fr fields, and its wire form

  /** This length plus another, or plus pixels. Only a measured length
   *  composes this way; a percent takes `offset`. */
  add(other: LengthValue | number): LengthValue {
    return measured(() => Pwl.add(readOf(this), readOf(other)));
  }
  /** This length less another, or less pixels. */
  sub(other: LengthValue | number): LengthValue {
    return measured(() => Pwl.add(readOf(this), Pwl.negate(readOf(other))));
  }
  /** This length times `k`. */
  times(k: number): LengthValue {
    return measured(() => Pwl.scale(k, readOf(this)));
  }
  /** Its pixels: only for a length with no scale in it, read once the
   *  claims exist. A comparison needs pixels, so a decision made on a
   *  length that the scale changes is an error. */
  get pixels(): number {
    const v = readOf(this);
    if (!Pwl.isConstant(v))
      throw new Error(
        "a measured length changes with the scale, so it has no pixels " +
          "before the scale is solved. Compose it with add, sub, times " +
          "and maxLength, and give it to a relation."
      );
    return Pwl.at(v, 0);
  }
}
```

```ts
/** A measured length: `read` gives its value in σ once the claims exist. */
export const measured = (read: () => Pwl.Value): LengthValue =>
  new LengthValue(undefined, undefined, undefined, read);

/** The value in σ of a measured length or of pixels. A percent or an `fr`
 *  is a share of the bounds or the scope it is laid out in, so it does not
 *  compose with one. */
const readOf = (v: LengthValue | number): Pwl.Value => {
  if (typeof v === "number") return Pwl.constant(v);
  if (v.read === undefined)
    throw new Error(
      `${printLength(v)} does not compose with a measured length: a percent ` +
        `or an fr is a share of the bounds or the scope it is laid out in.`
    );
  return v.read();
};

/** The larger of lengths, at every scale. */
export const maxLength = (...ls: (LengthValue | number)[]): LengthValue =>
  measured(() => Pwl.envelope(ls.map(readOf)));
```

An `arrange` body asks each child `request(axis)`, its size in pixels before σ is known, and `fillsBounds(axis)`, whether it fills the bounds it is given.

> **Fork: the names.** (a) Keep `defineLayout`, which says what the body does but adds a second definition call beside \#692's. (b) Make a layout a kind of operator under `defineOperator` (\#692), so one registration path covers layouts and other operators and a user layout gets a descriptor that can cross to Python. For the child query, (a) `measure(child)` as in the prototype, or (b) `size(child)`, which reads as what it returns and does not collide with GoFish's units of measure. For the constraint the next section proposes, the naming survey recommends `Constraint.cell`, and the card there gives the alternatives. None of these names is decided.  
> Recommended: `defineOperator` with a `relate` body, and `size(child)`.

### Where it falls short

#### The second body is not constraints yet (proposed, not built)

The squarified treemap in example (c) returns bounds, not constraints. A layer reads its constraints three times before its own bounds exist. It reads them to decide which children share a scale, to decide which children are pinned in a coordinate space, and to work out its size request. A body that needs the bounds cannot have its constraints there in time, so the prototype gives such a body a node kind of its own, the `arrange` path. That is a declared shortcut.

The fix is a bottom-level constraint that lays a child out inside a box, whose kind is known early and whose numbers come once the bounds are known. The three early readers learn what they need from its kind. The child is a scope of its own, it is not pinned, and it asks its parent for nothing. With it, a definition has one body, `relate`:

```js
// A sketch that did not run: Constraint.cell does not exist, and its name
// is not chosen. The constraint takes a function of the bounds, so its kind
// is known before the bounds are, and its numbers come once they are.
const squarified = defineLayout({
  name: "squarified",
  options: ["weights"],
  relate: (children, { weights }) => ({
    relations: [
      Constraint.cell(
        (bounds) =>
          squarify(weights, [bounds.w, bounds.h]).map(([x0, y0, x1, y1]) => ({
            x: [x0, x1],
            y: [y0, y1],
          })),
        children
      ),
    ],
  }),
});
```

Beside it, the `arrange` body that ran:

```ts
const box = ([x0, y0, x1, y1]: Rect) => ({
  x: x0,
  y: y0,
  w: x1 - x0,
  h: y1 - y0,
});

// The whole layout definition: no size request (it fills its bounds), and
// once its bounds are known, each child's bounds.
const squarified = defineLayout<{ weights: number[] }>({
  name: "squarified",
  options: ["weights"],
  arrange: ({ w, h }, _children, { weights }) => ({
    bounds: squarify(weights, [w, h]).map(box),
  }),
});
```

The naming survey for this constraint is done, and its result is not decided. It recommends `Constraint.cell({ x: [x0, x1], y: [y0, y1] }, [child])`, and `{ points }` for a polygon cell. The public `tile` and `partition` docs already say each child is handed "its cell", and CSS Grid's "grid cell" and d3-delaunay's `cellPolygon` are precedent outside GoFish. The two alternatives are these:

- `Constraint.frame`. SwiftUI's `.frame` does this for one child, so it is the best match outside, but GoFish uses "frame" for a node's coordinate frame about 860 times in the source.
- `Constraint.place`. It is the common verb, but every system that uses it places a child at a point, and it collides with the public `Placement` family.

`Constraint.position` already has a hidden internal form for this, its `region` option, which is how `partition` gives each child its cell. The new constraint would take over that form, and `position` would go back to meaning only "pin this point or these edges".

> **Fork: should the second body become constraints?** (a) Keep two bodies, `relate` and `arrange`. (b) Add the bottom-level constraint above, so a definition has one body that returns constraints, and `arrange` is either removed or kept as a short way to write a `relate` body that returns one such constraint. Two questions come with (b). Does a cell always make its child a scope of its own? `tile`'s children are, and `partition`'s data cells may not be. And should the constraint take an alignment, as SwiftUI's `.frame` does? It always centers today.  
> Recommended: (b), named `Constraint.cell`. It is the frame the maintainer set, and it removes the second path in `defineLayout`. It was not built because it changes how a layer reads `position`'s region form, which `partition` and `scatter` share.

#### A child of the second body is asked only for pixels (not built)

Each child of an `arrange` body is a scope of its own, so a child whose size is data asks its parent for nothing, and `request(axis)` returns no size for it. A body that wants its children's sizes in σ cannot have them. This is the same limit \#967 found for `pack`. The fix is the constraint in the card above, together with `measure` in a `relate` body.

#### No layout whose height depends on its width (not built)

A flow of words that wraps into lines has a height that depends on the width it is given. A size request is one function of σ per axis, and `request` in `arrange` returns pixels per axis, so a wrapping row inside a layout that fits to it cannot be written. This is the same limit the `choose` proposal found for wrapping at a solved width.

#### A measured length has no wire form (not built)

A length from `measure` is a function inside the engine, and its `toJSON` throws. The IR's `Length` type cannot say "the width of child 3", so a definition that uses `measure` cannot cross to Python. A Python `relate` body would also have to run as a callback, as `derive` lambdas do. The prototype also checks a measured spacing as 0 px when it validates a spacing strategy (`distribute.ts` 205), which is a declared shortcut marked in the code. The fix is an IR `Length` member for a measured length.

#### Built-ins that are not expansions into constraints

These do not arrange children, so they stay outside the protocol, and that is fine for each:

- `coord` gives axis names their meaning and warps its children after layout.
- `connect`, `line`, `ribbon`, `arrow` and `enclose` draw from other nodes' positions after layout.
- `cut` clips its child.
- The compositing operators (`union`, `intersect` and the rest) combine the regions of their children.
- Axes, legends and titles are layers that the library adds around a visualization, so they are already constraints.
- Marks have a size request and no children to place.

One is not fine. `pack` arranges children and is still a node of its own that places circles by a procedure in pixels. `scatter`, `partition` and `table` already build a layer with constraints, but they were not moved onto `defineLayout`.

#### Operators are built asynchronously (separate prototype)

A separate prototype makes building an operator synchronous. Its patch touches 23 files. With it, 748 of the 751 stories render the same normalized DOM, and the other three are byte-identical after a one-line fix. This prototype does not include it. With it, the one `await` in `defineLayout` goes away, and no definition changes.

> **Fork: landing order.** (a) Land the layout protocol first and the synchronous building after. (b) Land the synchronous building first, as its own change, and then the layout protocol on top of it.  
> Recommended: (b). It is a refactor that changes no output, and the protocol is then written without the `await` from the start.

### How this compares with SwiftUI

SwiftUI's custom layout is the `Layout` protocol ([Apple's documentation](https://developer.apple.com/documentation/swiftui/layout), and the WWDC22 session [Compose custom layouts with SwiftUI](https://developer.apple.com/videos/play/wwdc2022/10056/)). A layout writes [`sizeThatFits`](<https://developer.apple.com/documentation/swiftui/layout/sizethatfits(proposal:subviews:cache:)>), which returns its size for a proposed size, and `placeSubviews(in:)`, which places each child with `place(at:)`. The prototype differs in four ways:

- **The size request.** A SwiftUI layout writes its own. In the prototype the solver derives it from the constraints a `relate` body returns.
- **Asking a child its size.** A SwiftUI layout asks a child ([`LayoutSubview`](https://developer.apple.com/documentation/swiftui/layoutsubview)) for its size in points, as many times as it likes. A `relate` body reads each child once, as a length in σ.
- **Placing.** A SwiftUI layout calls `place(at:)` for each child. A `relate` body returns constraints as data, and the solver places.
- **Choosing between layouts.** SwiftUI has `ViewThatFits`. GoFish would have `choose`, which is proposed and not built.

The reason is one. A SwiftUI size is a number, so asking a child its size is cheap and exact. A GoFish size depends on σ, which is solved for a whole scope at once, so a body cannot ask a child for pixels before the solve. No public statement by a SwiftUI engineer about a more declarative layout was found, so none is cited here.

A row or a column, whichever fits, in SwiftUI as a custom layout:

```swift
struct RowOrColumn: Layout {
  func sizeThatFits(proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) -> CGSize {
    let sizes = subviews.map { $0.sizeThatFits(.unspecified) }
    let rowWidth = sizes.map(\.width).reduce(0, +)
    if rowWidth <= (proposal.width ?? .infinity) {
      return CGSize(width: rowWidth, height: sizes.map(\.height).max() ?? 0)
    }
    return CGSize(width: sizes.map(\.width).max() ?? 0, height: sizes.map(\.height).reduce(0, +))
  }
  func placeSubviews(in bounds: CGRect, proposal: ProposedViewSize, subviews: Subviews, cache: inout ()) {
    let sizes = subviews.map { $0.sizeThatFits(.unspecified) }
    let asRow = sizes.map(\.width).reduce(0, +) <= bounds.width
    var p = bounds.origin
    for (s, size) in zip(subviews, sizes) {
      s.place(at: p, proposal: .unspecified)
      if asRow { p.x += size.width } else { p.y += size.height }
    }
  }
}
```

In GoFish with `choose`, as a sketch. It is one choice between two expansions, and the engine already has each one's size request, so nothing is measured twice and nothing is placed by hand.

```js
// A sketch that did not run: `choose` is not built.
choose([
  spread({ dir: "x", spacing: 0 }, children),
  spread({ dir: "y", spacing: 0 }, children),
]);
```

### `choose` and what stays procedural

Each studied layout makes some decisions that depend on its bounds or on sizes. The table sorts those decisions into four kinds:

- (a) none,
- (b) a small fixed set of alternatives, which `choose` covers,
- (c) a large family of alternatives with a cost to compare them,
- (d) a procedure.

| Layout                          | Kind                              | Reason                                                                                                                           |
| ------------------------------- | --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| spread, stack                   | (a)                               | The order and gaps are fixed, and σ is solved.                                                                                   |
| pie, sunburst, icicle           | (a)                               | Stacks and partitions under a coordinate space.                                                                                  |
| treemap slice, dice, slice-dice | (a)                               | A stack of `fr` shares along one axis, alternating by depth.                                                                     |
| treemap binary                  | (b) per split                     | Each split chooses x or y by the shape of its bounds.                                                                            |
| treemap squarify, strip         | (c)                               | Where each row ends and which way it runs, scored by aspect ratio.                                                               |
| tidy tree                       | (a)                               | Separations are maxima of contour lengths, which compose with `maxLength` once `measure` returns contours.                       |
| dendrogram                      | (a)                               | Leaves are a spread, and each parent sits at the middle of its children.                                                         |
| sankey columns                  | (a) for layout, (d) for order     | Columns come from data. The order heuristic repeats, but reads only data, so it runs in `derive`.                                |
| layered graph ranks             | (a) for layout, (d) for crossings | Ranks and crossing reduction read only the graph. Coordinates are a linear program, which is constraints.                        |
| wrap, flow                      | (c), or (b) per break             | Each possible line break chooses to break or not. The first fit at each break is the greedy flow, and a cost gives the best one. |
| row or column                   | (b)                               | Two alternatives.                                                                                                                |
| circle pack                     | (d), independent of its bounds    | A chain of circles placed in turn. Without padding it is a multiple of σ, so it expands to positions in lengths.                 |
| Voronoi                         | (d), needs its bounds             | Cells come from the sites and the shape of its bounds.                                                                           |
| force                           | (d), needs its bounds             | It repeats its steps in a fixed box.                                                                                             |

Squarify both ways. The `arrange` body that ran is in example (c). As a `choose` with a cost, as a sketch:

```js
// A sketch that did not run: `choose.seams`, `Cost.worstAspect` and
// `dir: "short"` do not exist. Each row is a stack of fr shares along the
// short side, and the rows are a stack along the long side.
const squarifiedByChoice = (items) =>
  choose.seams(items, {
    row: (run) =>
      stack(
        { dir: "short", spacing: 0 },
        run.map((d) => cell(d).w(fr(d.w)))
      ),
    rest: (row, rest) => stack({ dir: "long", spacing: 0 }, [row, rest]),
    cost: Cost.worstAspect(), // the d3 rule, read at the solved bounds
    ranking: "first fit per seam", // greedy: add while the cost does not get worse
  });
```

The `choose` form needs an axis named by the shape of the bounds (`dir: "short"`), a cost read from placed cells, and a choice at each break. All three read the bounds, so the decision still happens after σ is solved. For squarify the `choose` form gains nothing over the body that ran, because a treemap fills its bounds and asks for nothing. For flow and for row or column it gains a lot, because there the choice changes the size request.

Deriving size requests from constraints is cheap today. A scratch script in the copy (`src/tests/unfoldCost.scratch.ts`) timed the claim walk, the pass that works out each node's size request. Each node is worked out once, at about 0.04 ms per node, and the claim walk is 36 to 43 percent of layout for visualizations made of spreads and stacks. A definition that wrote its own size request would save only its own part of that 0.04 ms, because placement reads its children's requests anyway. So the protocol has no way to write a size request by hand except in `arrange`, and it should add one only if a profile shows the claim walk is the bottleneck.

## The design

- A layout algorithm has two parts. Its **decisions** are discrete: an order, a grouping into rows, which side a dot goes on. Its **relations** say how positions and sizes depend on each other once the decisions are made. A **solver** turns relations into positions.
- The relations today's solver handles come down to five primitives: a linear equation between positions, a minimum gap, one shared scale per scope, a coordinate map, and a choice. `stack`, `spread`, `tile`, a tidy tree and a sankey are compositions of those.
- Every d3 layout was written this way and compared with d3's own numbers. Pie, stack, partition, treemap, tree, cluster, chord arcs and a sankey without relaxation match exactly. Circle packing, force and sankey relaxation need relations today's solver does not have.
- Those are jobs for other solvers: one for geometry (touching, intersecting) and one that optimizes (pulls, repulsion). A scope picks its solver the way it picks a coordinate space, and solvers meet only at scope boundaries.
- User code writes decisions three ways: a function that calls `measure` on its children, a `choose` among alternatives, or a `layout` that reads the room it was given.
- Nothing is implemented except prototype stories, the minimum gap and the average of positions (in the engine since commit b960e601d, and written `mean([...])` inside `Constraint.align`), the `Slack` family's `start`, `center`, `end` and `at(t)` as an option of `Spacing.atLeast`, and `ends` on the spacing strategies for the room at the two ends of a spread.

**Decisions.** Discrete. Made by plan code, or by `choose`. _which items share a row, the order in a column, which two circles a new one rests on_

**Relations** Facts between shapes. Data, not code. these are 10 apart, this is at least clear of that, these touch

**A solver per scope.** Turns one scope's relations into positions. today: one symbolic solver. Later: geometry, optimization

This is the split issue \#485 asks for: a small relational core, and user-space algorithms that hand it their discrete commitments instead of final positions. A commitment survives a resize or a data edit. A position does not.

### The primitives

#### What today's symbolic solver needs

| Primitive                                | In math                                                      | In GoFish                                                                                            | Status                                                                                                                         |
| ---------------------------------------- | ------------------------------------------------------------ | ---------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| A linear equation between positions      | a = b; b − a = g; p = the average of a, b, c                 | `Constraint.align`, `Constraint.distribute`, `Constraint.position`, `Constraint.nest`, `mean([...])` | Today. The average is `mean([...])`, an operand of `Constraint.align`.                                                         |
| A minimum gap, with a rule for the slack | b − a ≥ g, then start, end, center or even                   | `Spacing.atLeast(g)`, `Spacing.contour(g)` on `distribute` and `spread` (sketch)                     | In the engine since commit b960e601d. The slack rule is `Spacing.atLeast(g, { slack })`, with no `even`; see "The slack rule". |
| One scale per scope                      | size = value × scale; a container is the max of its contents | `rect({ h: "value" })`, shared across a scope                                                        | Today. It solved d3-sankey's scale on its own.                                                                                 |
| A coordinate map                         | positions → f(positions), applied after the solve            | `Coord.polar()`, `Coord.clock()`                                                                     | Today. A full-turn angle is glued, so a spread that fills it leaves as many gaps as parts, by default half a gap at each end.  |
| A choice                                 | the minimum over alternatives                                | `choose([a, b])` (sketch)                                                                            | The choice proposal. Needs `min` in the size algebra (\#630).                                                                  |

The first three are one piece of mathematics: equations and lower bounds on differences of positions, a max, and one unknown scale. That is why one pass solves them. Every operator below lowers into these.

| Operator                  | Lowers into                                                                                                                  |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `stack`, `spread`         | equal positions across, an exact gap along. Today.                                                                           |
| `tile` (treemap)          | a decision (which items share a row), then nested stacks whose sizes are shares of the parent.                               |
| pie, sunburst, chord arcs | stacks and spreads along the angle, inside a coordinate map. Today.                                                          |
| a tidy tree, a dendrogram | minimum gaps between subtrees, an average for the parent.                                                                    |
| a sankey, a layered graph | minimum gaps for the columns, spreads on one shared scale for the nodes, stacks for the links, and a decision for the order. |

#### Relations for other solvers (sketch)

| Solver           | Its relations                                                          | What needs it                                                                                                                |
| ---------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| Symbolic (today) | equations and minimum gaps between positions, per axis, with one scale | charts, trees, treemaps, sankeys without relaxation                                                                          |
| Geometry         | touches, intersects, lies on, at a distance, at an angle               | circle packing (each circle touches two others), Voronoi cells (a cell is its region cut by lines), ribbons through a center |
| Optimizing       | pull toward a position, keep a distance, push apart, do not overlap    | force layouts, sankey relaxation, label avoidance, the beeswarm's above-or-below                                             |

```js
// Relations are one vocabulary. The scope's solver turns them into positions.
layer(nodes).relate((n) => [
  Constraint.align({ y: "start" }, [n.a, n.b, n.c]), // today
  Constraint.distribute({ dir: "x", spacing: 10 }, [n.a, n.b]), // today: exactly 10
  Constraint.distribute({ dir: "x", spacing: Spacing.atLeast(10) }, [n.b, n.c]), // proposed: 10 or more
]);

// Later, another solver for another kind of relation. The solver is chosen
// where a coordinate space is chosen today: at the layer.
layer({ solver: Solver.geometry }, circles).relate((c) => [
  Constraint.touch([c.a, c.b]),
  Constraint.touch([c.c, c.a]),
  Constraint.touch([c.c, c.b]),
]);
```

The names `Solver.geometry` and `Constraint.touch` only show the shape of the idea. The point is that a relation is data in one vocabulary, a solver declares which relations it handles, and a relation handed to a solver that does not handle it is an error at the layer that declared it.

#### Solvers meet at scope boundaries

Across a scope boundary, solvers share no unknowns. What crosses is small and the same for every solver:

- **Down:** the room offered, as a box or a convex shape.
- **Up:** how much room the scope needs, and its geometry (box, enclosing circle, outline).
- **Nothing else.** No scale is shared across the boundary, and no length leaves the scope it was computed in.

**Inside a scope, solvers can share unknowns in one direction.** One runs first and the next reads its results as known. The engine already does this: the overlap step and label placement run after the symbolic solve, on the positions it fixed. That covers a beeswarm (x from the symbolic solver, the other axis from another), ribbons drawn after their nodes, and a circle placed against two circles that are already placed. It is an order of solvers, not an exchange between them.

**Nelson-Oppen does not give more than that for these solvers.** It combines solvers that share unknowns by passing equalities between them until nothing new appears. It needs the theories to have no operations in common, and the symbolic and geometry solvers both do arithmetic on the same coordinates. It answers whether a solution exists, not which one a slack rule or a cost would pick. And where a relation has an either-or consequence (a circle that touches two others has two possible places), it needs case splits, which here are the decisions. The design note in PR \#806 draws the same line: the lesson to keep is cooperation through a small shared set of facts, not the algorithm. Unknowns that two solvers constrain at the same time belong inside one solver whose relations cover both, which is the optimizing one.

This is the same boundary a `layout` function needs (below), and it is what issue \#806 calls cooperating layout theories. A geometry scope inside a chart is a child with a size. A chart inside a geometry scope is a shape to be placed. The symbolic solver asks one more thing of a scope that wants to take part in fitting a chart to its room: its size must be a function of the scale that never shrinks when the scale grows. Circle packing gives one when all its radii come from data, because the whole packing grows with the scale. That is what d3 does.

### Writing the decisions

The Layout protocol prototype tab builds this as one call, `defineLayout`, and shows two things this section does not know: the function that calls `measure` ran with lengths, and `layout(children, body)` (there an `arrange` body) needed no second run, because its children are laid out in the same run.

#### Three ways, by when the structure is known

| Structure                                           | What user code writes                                 | What it can do                                                         | Example                                   |
| --------------------------------------------------- | ----------------------------------------------------- | ---------------------------------------------------------------------- | ----------------------------------------- |
| Fixed. Values flow through it.                      | a function that calls `measure` and returns relations | Joins the one solve, takes part in fitting.                            | a tidy tree, a sankey                     |
| A choice among alternatives that all exist up front | `choose([a, b])`                                      | Every alternative is measured, one is picked, nothing is created late. | wrapped text, a row that becomes a column |
| Depends on a value known only late                  | `layout(children, body)`                              | A nested second run inside its box. The escape hatch.                  | squarify, which compares aspect ratios    |

```ts
// A length before the scale is chosen: a function of the scale that the
// engine can solve for. Inside the engine this is `Pwl.Value`, a
// piecewise-linear function of pixels per data unit.
type Length = {
  add(other: Length | number): Length;
  sub(other: Length | number): Length;
  scale(k: number): Length;
  // Its pixels, for a length with no scale in it. An error otherwise.
  readonly px: number;
};
declare const Length: { max(...lengths: (Length | number)[]): Length };

// A child's geometry, in lengths, before the scale is chosen.
declare function measure(child: Node): Geometry;

type Geometry = {
  box: { min: [Length, Length]; max: [Length, Length] };
  enclosingCircle: { cx: Length; cy: Length; r: Length };
  outline: Outline[];
};

// The space this node was offered, in pixels, after the scale is chosen,
// and the children it was given. The body returns an arrangement of those
// children.
declare function layout(
  children: Node[],
  body: (
    space: { w: number; h: number; shape?: Ring },
    children: Node[]
  ) => Node
): Node;
```

- `measure` answers in lengths. A length is a size before the scale is chosen. Arithmetic that stays inside `Length` (add, subtract, scale by a number, max) keeps the result solvable, which is the rule the engine's own code follows. `.px` leaves that world and is an error if the length depends on the scale.
- `layout` gives pixels, because room comes down after the scale is solved. Its body runs then, so a `layout` node asks for no room of its own, and what it returns is laid out in a second run inside its box.
- The children are an argument and the body only arranges them. Marks carry the data, names and colors, so they have to exist before the body runs. A mark created inside the body is an error.
- None of the three places anything. They return operators and relations, and the solver does the placing.

> **Fork: the names.** `layout` and `measure` are Typst's spellings for exactly these two things. The alternative is a second argument to `createMark`, which adds no top-level names but ties both to defining a mark. This page uses `layout` and `measure`.

#### `layout`: a treemap that reads its box (sketch)

![Built-in squarified treemap](img/tiling-builtin-squarify0.png)

**\*treemap({ tile: Tile.squarify })**, built-in\*

![The same treemap as nested stacks in user space](img/tiling-stacks-squarify.png)

_Nested stacks in user space today, with the size typed by hand. All 20 cells agree to 3e-14 px._

```js
// A tiling written in GoFish: read the box, plan the rows, and return
// stacks of the cells it was given.
const squarified = (cells, weights) =>
  layout(cells, ({ w, h }, cells) =>
    drawPlan(squarify(weights, [w, h]), cells)
  );

squarified(
  countries.map(cell),
  countries.map((d) => d.pop)
).render(container, { w: 360, h: 300 });
```

#### `measure`: a tree's contour fit, in lengths (sketch)

```js
// Kennedy's fit over lengths. It only subtracts, adds a number and takes a
// max, so its result is still a length and the tree takes part in fitting.
const fit = (p, q) =>
  Length.max(
    0,
    ...p.slice(0, q.length).map(([, right], d) => right.sub(q[d][0]).add(GAP))
  );
```

It only subtracts, adds a number and takes a max, so the result is still a length. With the minimum gap as a primitive, user code would not write this at all: `spread` with `Spacing.contour` is this fit.

#### `choose`: alternatives that exist up front (sketch)

```js
// A row when it fits, a column otherwise. Both arrangements exist up front,
// so nothing is created late and both are measured in lengths.
choose([spread({ dir: "x" }, cards), spread({ dir: "y" }, cards)]);
```

Wrapped text is this case. Every way of breaking the text exists up front. With a literal width nothing new is needed. With a width that comes from the room offered, the height has to be measured after the width is placed, which means finishing the x passes before the y measure pass. Only a trade between the two axes needs a set of alternatives carried upward, which is the frontier in the choice proposal.

#### In Python (sketch, not run)

```python
def squarified(cells, weights):
    return layout(
        cells,
        lambda space, cells: draw_plan(squarify(weights, (space.w, space.h)), cells),
    )
```

`layout` takes a function, so it goes through the callback runner, as `derive` does. A function that calls `measure` runs inside the engine, so it is a callback too. Relations and `choose` are data and need no callback.

## Every d3 layout

Each layout was written through GoFish's public API, the way GoFish already writes it where it has a way, and compared with d3's numbers for the same input. (exact) means the difference is rounding. (partly) means some of it matches. (not matched) means the prototype shows it does not fit. (on paper) means it was not run.

d3 layout

Decisions

Relations

Solver

Against d3

pie

a sort

a stack along the angle, sizes on one scale, a polar map

symbolic, today

(exact) angles identical. With `padAngle`, the default ends match the rim d3.arc draws within 1.8e-15 rad, and `ends: [0, 1]` matches d3.pie's own angles within 8.9e-16 rad.

stack: none, expand, silhouette

the series order

a stack per x; normalized sizes; stacks aligned on their middle

symbolic, today

(exact) 0 px at every x, both orders

stack: wiggle

the series order

a stack per x on a baseline that d3 gives by a formula

symbolic, today, with a workaround

(exact) 1e-4 px. The prototype puts the baseline in as an invisible first band. `Baseline.wiggle()` landed on main after it was written (\#1375) and has not been compared with d3 yet.

treemap: squarify, binary, slice, dice

which items share a row

nested stacks whose sizes are shares of the parent

symbolic, today

(exact) 3e-14 px at spacing 0. d3's padding is a different relation from spacing.

partition: icicle, sunburst

none

each node stacked above the stack of its children; the same in a polar map

symbolic, today

(exact) 1e-4 px; angles identical. The sunburst's root disc is drawn, and its rings have no seams.

tree (tidy)

none

minimum gaps between subtree contours, slack spread by Walker's rule; the parent at the average of its first and last child

symbolic, with the minimum gap

(exact) node for node, on the test tree and 398 random trees. The left-packed and centered variants were run through the one solver. d3's spread was matched by direct code, not yet through the solver. The even rule alone matches 327 of 331 random trees ("The slack rule" tab).

cluster (dendrogram)

none

leaves in a spread; levels by minimum gaps packed to the end; the parent at the average of its children

symbolic, with the minimum gap and the average

(exact) all 24 nodes. The average is `mean([...])`, and the result draws the same links as the version computed by hand.

sankey, no relaxation

node order, link order

columns by minimum gaps; each column a spread on one shared scale, slack shared evenly; links as stacks against each node's sides; ribbons

symbolic, with the minimum gap

(exact) 0 px for nodes and links, for all four of d3's alignments. GoFish solved d3's scale itself.

sankey, relaxed

node order

each node pulled toward the weighted mean of its neighbors, kept in order and apart

optimizing

(not matched) up to 68 px off. A pull is not a constraint.

pack

which two circles each new circle rests on

touches; the smallest enclosing circle

geometry

(partly) a different greedy rule packs within 4% of d3's radius. d3's own choices replayed as "touches" were not run.

chord

sorts

a spread of groups along the angle, each a stack of sub-arcs; ribbons through the center

symbolic for the arcs, geometry for the ribbons

(partly) arcs match to 7.4e-5 rad with `ends: [0, 1]`. Ribbons through the center cannot be drawn.

force

none

pulls toward positions, target distances, repulsion, no overlap

optimizing

(drawn only) d3 computed the positions and GoFish drew them.

Voronoi, Delaunay

site positions

a cell is its region cut by one line per other site; Delaunay is which sites are neighbors

geometry (a built-in today)

(exact) cells match d3-delaunay to 1e-4 px

histogram, hexbin, contour, bundle, geo

Not layouts in this sense. They are data transforms, curves and coordinate maps, and GoFish has them as `bin`, `Curve` and `Coord.geo`.

So the layouts that are equations and gaps come out exactly, with no new operator. The ones that do not are the ones whose core relation is touching or pulling. None needed anything outside the three solver families.

#### Pie, sunburst, icicle, chord: stacks and a coordinate map (today)

![Pie chart](img/d3-pie.png)

_Pie. The existing Pie story also matches **d3.pie** to 1e-5 rad._

![Icicle](img/d3-icicle.png)

_Icicle. Within 1e-4 px of **d3.partition**, as is the existing Icicle story._

![Sunburst](img/d3-sunburst.png)

_Sunburst: the same stacks in a polar map._

![Chord arcs](img/d3-chord.png)

_Chord arcs. Within 7.4e-5 rad of **d3.chord**, with **ends: \[0, 1\]**._

```ts
// A pie, as GoFish already writes it: a stack along the angle.
chart(browsers, { coord: Coord.clock() })
  .flow(stack({ by: "name", dir: "x" }))
  .mark(rect({ w: "value", fill: "name" }));

// With d3's padAngle: a spread. It fills a full turn, so it leaves as
// many gaps as slices, half a gap at each end, where d3.arc draws them.
chart(browsers, { coord: Coord.clock() })
  .flow(spread({ by: "name", dir: "x", spacing: PAD }))
  .mark(rect({ w: "value", fill: "name" }));
```

```ts
// An icicle: each node above the stack of its children, widths from data.
const node = (t: Tree): any => {
  const self = rect({ w: v(total(t)), h: ROW, fill: v(t.name) });
  if (!t.children) return self;
  return stack({ dir: "y", alignment: "middle" }, [
    self,
    stack({ dir: "x", alignment: "start" }, t.children.map(node)),
  ]);
};
layer({ w: 360, h: 320 }, [node(budget)]);

// A sunburst: the same node in a polar coordinate space.
layer({ coord: Coord.clock() }, [node(budget)]);
```

**Chord arcs**

```ts
// Chord arcs: a spread of groups along the angle, each a stack of sub-arcs.
// `ends: [0, 1]` starts the first group at 12 o'clock, as d3.chord does.
layer({ coord: Coord.clock() }, [
  spread(
    { dir: "x", spacing: Spacing.box(PAD, { ends: [0, 1] }), y: 120 },
    matrix.map((row, i) =>
      stack(
        { dir: "x", w: v(sum(row)) },
        row.map((m) => rect({ w: v(m), h: 18, fill: v(names[i]) }))
      )
    )
  ),
]);
```

These are written the way GoFish already writes a pie. They have no plan at all. What is missing is a ribbon that crosses the center. A spread that fills a full turn leaves as many gaps as slices, half a gap at each end by default.

#### Stack and its offsets (today)

![Stacked areas](img/d3-stack-none.png)

**_stackOffsetNone_**

![Normalized stack](img/d3-stack-expand.png)

**_Expand_**

![Centered stack](img/d3-stack-silhouette.png)

**_Silhouette_**

![Streamgraph](img/d3-stack-wiggle-inside-out.png)

**\*Wiggle**, inside-out order\*

```js
// stackOffsetNone: a stack per x.
chart(rows, { w: 420, h: 300 })
  .flow(
    spread({ by: "x", dir: "x", spacing: 14, alignment: "start" }),
    stack({ by: "series", dir: "y" })
  )
  .mark(rect({ w: 4, h: "amount", fill: "series" }));

// stackOffsetExpand: each stack fills the height.
stack({ by: "series", dir: "y", size: field("amount").normalize() });

// stackOffsetSilhouette: the stacks centered on one line.
spread({ by: "x", dir: "x", spacing: 14, alignment: "middle" });
```

All match d3 at every x. In the prototype, wiggle's baseline and the inside-out order are plans (17 and 15 lines of d3's formulas). Main now has `Baseline.wiggle()`, which should replace the first. d3's diverging offset was not tested. It needs two stacks per x that meet at zero.

#### Treemap: one tiling, many settings (today)

![Squarified treemap](img/tiling-seq-squarify.png)

**\*squarify**. 0 px from the built-in.\*

![Strip treemap](img/tiling-seq-strip.png)

**_strip_**

![Spiral treemap](img/tiling-seq-spiral.png)

**_spiral_**

![Pivot treemap](img/tiling-seq-pivot.png)

**_pivot_**

Baudel and Broeksema (2012) show the rectangular treemaps are one algorithm with five small functions plugged in: the order, the size, a score that says when to close a row, whether to subdivide a closed row again, and a phrase that says which side the next row goes on. That is the decision. The relations are nested two-child stacks. It works one level at a time, which is what `tile` is.

```ts
const seq = (options) =>
  render(drawSequential(sequential(countries, [W, H], options)));

// squarify
seq({ size: pop, score: Score.squarified(), phrase: Phrase.bestDiscontinuous });
// strip, zigzag, spiral
seq({ size: pop, score: Score.bestMinAspectRatio, phrase: Phrase.strip });
seq({ size: pop, score: Score.bestMinAspectRatio, phrase: Phrase.zigzag });
seq({ size: pop, score: Score.bestMinAspectRatio, phrase: Phrase.spiral });
// grid
seq({ size: () => 1, score: Score.grid, phrase: Phrase.strip });
```

**The decision: 40 lines**

```ts
function sequential<T>(
  items: T[],
  [w, h]: [number, number],
  options: Options<T>
): SeqPlan<T> {
  const { order = (xs) => xs, size, score, phrase, recurse } = options;
  items = order(items);
  const sizes = items.map(size);
  const plan: SeqPlan<T> = [];
  let i = 0;
  while (i < items.length) {
    const remaining = sum(sizes.slice(i));
    const state = { w, h, remaining, total: sum(sizes), count: items.length };
    const config = phrase(plan[plan.length - 1], state);
    const chunk: Chunk<T> = { ...config, items: [], sizes: [], sum: 0 };
    let last = -Infinity;
    while (i < items.length) {
      const next = score(chunk, sizes[i], state);
      if (next < last) break;
      last = next;
      chunk.items.push(items[i]);
      chunk.sizes.push(sizes[i]);
      chunk.sum += sizes[i];
      i++;
    }
    const share = chunk.sum / remaining;
    const box: [number, number] = isColumn(chunk.side)
      ? [w * share, h]
      : [w, h * share];
    if (isColumn(chunk.side)) w *= 1 - share;
    else h *= 1 - share;
    const whole = chunk.items.length === items.length;
    plan.push(
      !whole && recurse?.(chunk)
        ? { ...chunk, subplan: sequential(chunk.items, box, options) }
        : chunk
    );
  }
  return plan;
}
```

**The relations: any plan as nested stacks, 24 lines**

```ts
function drawSequential<T extends Country>(plan: SeqPlan<T>): any {
  const [chunk, ...rest] = plan;
  const reverse = chunk.direction === "up" || chunk.direction === "left";
  const flip = <X>(xs: X[]) => (reverse ? [...xs].reverse() : xs);
  const here = chunk.subplan
    ? drawSequential(chunk.subplan)
    : stack(
        along(isColumn(chunk.side) ? "y" : "x", flip(chunk.sizes)),
        flip(chunk.items).map(cell)
      );
  if (rest.length === 0) return here;
  const parts = [
    { weight: chunk.sum, node: here },
    { weight: sum(rest.map((c) => c.sum)), node: drawSequential(rest) },
  ];
  if (chunk.side === "S" || chunk.side === "E") parts.reverse();
  return stack(
    along(
      isColumn(chunk.side) ? "x" : "y",
      parts.map((p) => p.weight)
    ),
    parts.map((p) => p.node)
  );
}
```

**Proposed: named tilings are presets (sketch)**

```js
// Tiling.squarify is this, by definition.
const squarify = Tiling.sequential({
  score: Score.squarified(),
  phrase: Phrase.bestDiscontinuous,
});

// A tiling GoFish does not have, with no new code in the library.
const spiral = Tiling.sequential({
  score: Score.bestMinAspectRatio,
  phrase: Phrase.spiral,
});

chart(countries)
  .flow(tile({ size: "pop", tiling: spiral }))
  .mark(rect({ fill: "continent" }));
```

> **Fork: what spacing means in a tiling.** d3 tiles the whole box and then shrinks each cell, on one side for a partition. A stack with gaps gives each child its share of the room that is left. Cell areas differ by up to 11% in a treemap at spacing 2, and edges by up to 28 px in an icicle. The built-in tilings can become presets with no pixel change only at spacing 0. This page leans to the stack meaning, since it is the one the primitives give.

#### Tree and dendrogram: minimum gaps and an average (today)

![Tree spaced by bounding boxes](img/trees-tree-boxes.png)

_Exact gaps between bounding boxes, which is all today's primitives give: 446 px._

![Tree spaced by contours](img/trees-tree-contours.png)

_Minimum gaps between contours: 314 px, **d3.tree**'s width._

![Slack at the start](img/trees-tree-symmetry-left.png)

\*Slack at the **start\***

![Slack centered](img/trees-tree-symmetry-mean.png)

**_center_**

![Slack shared evenly](img/trees-tree-symmetry-spread.png)

**\*Walker**. Equals **d3.tree**.\*

![Dendrogram](img/d3-cluster.png)

_Dendrogram. Equals **d3.cluster**._

Each subtree is at least its contour gap from every earlier sibling. Where the slack goes is the only choice, and d3's is Walker's spread, which is close to "shared evenly" but not the same. Nodes of different heights need no new idea: the contour is measured over vertical position, and a layered tree is the case where every node in a row has the same height.

**Proposed (sketch)**

```js
const kids = spread(
  { dir: "x", spacing: Spacing.contour(GAP), alignment: "start" },
  t.children.map((c, i) => tidyTree(c, `${path}.${i}`))
).name(`${path}/kids`);
```

**The minimum-gap solver, as the semantics of the constraint: 56 lines**

```ts
/** pos[before] - pos[after] >= gap. A lower bound `x >= p` is a separation
 *  of gap p from a fixed zero item. */
export type Sep = { after: string; before: string; gap: number };
export type Policy = "start" | "end" | "center";

/** Items in an order where every separation points forward. */
const topoOrder = (items: string[], seps: Sep[]): string[] => {
  const ins = new Map(items.map((id) => [id, 0]));
  for (const s of seps) ins.set(s.before, ins.get(s.before)! + 1);
  const ready = items.filter((id) => ins.get(id) === 0);
  for (let k = 0; k < ready.length; k++)
    for (const s of seps)
      if (s.after === ready[k]) {
        ins.set(s.before, ins.get(s.before)! - 1);
        if (ins.get(s.before) === 0) ready.push(s.before);
      }
  if (ready.length < items.length)
    throw new Error("solveSeparations: the separations have a cycle");
  return ready;
};

/** One pass in order: each item as near `base` as its separations allow. */
const nearest = (
  order: string[],
  into: (id: string) => [string, number][],
  base: number
): Map<string, number> => {
  const pos = new Map<string, number>();
  for (const id of order) {
    const from = into(id).map(([u, gap]) => pos.get(u)! + gap);
    pos.set(id, from.length ? Math.max(...from) : base);
  }
  return pos;
};

/** "start": every item as near the start as its separations allow.
 *  "end": as near the end. "center": the mean of the two. */
export function solveSeparations(
  items: string[],
  seps: Sep[],
  { policy = "start", upper }: { policy?: Policy; upper?: number } = {}
): Map<string, number> {
  const order = topoOrder(items, seps);
  const least = nearest(
    order,
    (id) => seps.filter((s) => s.before === id).map((s) => [s.after, s.gap]),
    0
  );
  if (policy === "start") return least;
  const top = upper ?? Math.max(...least.values());
  // The greatest solution is the least one of the mirrored problem.
  const mirrored = nearest(
    [...order].reverse(),
    (id) => seps.filter((s) => s.after === id).map((s) => [s.before, s.gap]),
    -top
  );
  return new Map(
    items.map((id) => {
      const greatest = -mirrored.get(id)!;
      return [
        id,
        policy === "end" ? greatest : (least.get(id)! + greatest) / 2,
      ];
    })
  );
}
```

**The first dendrogram prototype: levels from the solver, the average by hand**

```ts
// The plan: a level per node, and an x per node in units of one leaf.
const levels = solveSeparations(
  nodes.map((n) => n.path),
  links.map((l) => ({ after: l.parent, before: l.child, gap: 1 })),
  { policy: "end" }
);
const x = new Map<string, number>();
let k = 0;
const walk = (t: Tree, path: string): number => {
  const v = t.children
    ? mean(t.children.map((c, i) => walk(c, `${path}.${i}`)))
    : k++;
  x.set(path, v);
  return v;
};
walk(root, "n");

// The drawing: leaves in a spread, every other node at its computed place.
const dot = (n: Node) => circle({ r: 5 }).name(n.path);
layer([
  spread({ dir: "x", spacing: Spacing.pitch(DX) }, leaves.map(dot)).name(
    "leaves"
  ),
  ...inner.map(dot),
]).relate((c) => [
  Constraint.position(
    { x: ((leaves.length - 1) / 2) * DX, y: levels.get(leaves[0].path)! * DY },
    [c.leaves]
  ),
  ...inner.map((n) =>
    Constraint.position(
      { x: x.get(n.path)! * DX, y: levels.get(n.path)! * DY },
      [c[n.path]]
    )
  ),
  ...links.map((l) => line({}, [ref(l.parent), ref(l.child)])),
]);
```

![Layered tree with nodes of different heights](img/trees-tree-layered-heights.png)

_Layered: 349 by 337 px._

![Non-layered tree](img/trees-tree-non-layered.png)

_Non-layered, contours over vertical position (van der Ploeg 2014): 434 by 204 px._

#### Sankey: gaps, one scale, and a decision (today)

![Sankey diagram without relaxation](img/d3-sankey-stacked.png)

_No relaxation. Nodes and links 0 px from **d3-sankey**._

![Sankey with an approximate relaxation](img/d3-sankey-relaxed.png)

_An attempt at d3's relaxation with two passes. Up to 68 px off._

| Step in d3-sankey        | What it is                                                                                                                                                                 |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A node's column          | A minimum gap per link. Left is slack at the start, right is slack at the end, justify adds one lower bound per sink. d3's center is a two-step rule, so it is a decision. |
| A node's height          | Value on one scale shared by every column. GoFish solves it: each column is a spread with gaps, and the tightest column sets the scale.                                    |
| A node's vertical place  | A minimum gap between neighbors, with the slack shared evenly. The order is a decision.                                                                                    |
| A link's width and place | Its value on the same scale, stacked against its node's side.                                                                                                              |
| Relaxation               | A pull toward the weighted mean of neighbors, repeated six times with damping. Not a constraint.                                                                           |

```js
// Columns: every link's target is at least one column after its source.
const columnsOf = (nodes, links, align) => {
  const seps = links.map((l) => ({
    after: l.source,
    before: l.target,
    gap: 1,
  }));
  const left = solveSeparations(nodes, seps); // d3's sankeyLeft
  if (align === "left") return left;
  if (align === "right")
    return solveSeparations(nodes, seps, { policy: "end" }); // sankeyRight
  // sankeyJustify: the same, with every sink also held at the last column.
  const last = Math.max(...left.values());
  const sinks = nodes.filter((n) => !links.some((l) => l.source === n));
  return solveSeparations(
    ["zero", ...nodes],
    [...seps, ...sinks.map((n) => ({ after: "zero", before: n, gap: last }))]
  );
};
```

```js
// Node heights: GoFish solves d3's one scale (ky) itself. Each column is a
// spread with gaps, and all columns share one scale.
chart(rows, { w: 420, h: 300 })
  .flow(
    spread({ by: "column", dir: "x", spacing: 124, alignment: "start" }),
    spread({ by: "name", dir: "y", spacing: 10, alignment: "start" })
  )
  .mark(rect({ w: 12, h: "value" }));
```

**A node with its links, and a ribbon**

```js
// A node and its links: the links are ports stacked end to end against the
// node's two sides, on the same shared scale, and a ribbon joins each pair.
const sankeyNode = (n, value, outs, ins, links) => {
  const port = (l, side) =>
    blank({ w: 0, h: v(l.value) }).name(`${side}:${links.indexOf(l)}`);
  const ports = (ls, side) =>
    spread(
      { dir: "y", spacing: 0, alignment: "start" },
      ls.map((l) => port(l, side))
    );
  return layer([
    rect({ w: NODE_W, h: v(value), fill: "#2f3e46" }).name(n),
    ports(outs, "o").name(`${n}/out`),
    ports(ins, "i").name(`${n}/in`),
  ]).relate((c) => [
    Constraint.align({ x: "end", y: "start" }, [c[n], c[`${n}/out`]]),
    Constraint.align({ x: "start", y: "start" }, [c[n], c[`${n}/in`]]),
  ]);
};

ribbon({ dir: "x", curve: Curve.bezier() }, [ref(`o:${i}`), ref(`i:${i}`)]);
```

A layered graph is the same without sizes. Its layers come from the same minimum gaps, and ordering by barycenter sweeps took the test graph from 39 crossings to 6.

![Layered graph in input order](img/trees-graph-input-order.png)

_Input order: 39 crossings_

![Layered graph after ordering](img/trees-graph-barycenter.png)

_After four ordering sweeps: 6_

#### Circle packing: a decision and "touches" (today)

![Built-in circle packing](img/greedy-builtin-pack.png)

**\*pack()**, d3's front chain. Radius 149.\*

![Greedy packing](img/greedy-greedy-pack-centroid.png)

_A greedy rule in user space. Radius 144._

![Sliding-in packing](img/skyline-skyline-pack.png)

_Slide in along an angle. Radius 153._

![Greedy packing of squares](img/greedy-greedy-pack-squares.png)

_The greedy rule with squares._

d3 decides which two circles each new circle rests on. Given that, the positions follow from "touches", one circle at a time. Today's solver works on each axis separately, and touching ties x and y together through a square root, so this is the first layout that needs a geometry solver.

```js
// Circle packing as a plan and relations. The plan is d3's front chain: it
// only says which two circles each new circle rests against. A geometry
// solver finds the centers from "touches".
const packed = (children) =>
  layer({ solver: Solver.geometry }, children).relate((c) =>
    restingPairs(children).flatMap(({ circle, on: [a, b] }) => [
      Constraint.touch([c[circle], c[a]]),
      Constraint.touch([c[circle], c[b]]),
    ])
  );
```

- Keeping the list of pairs, instead of positions, means changed data moves the picture smoothly. A reused list can fail when new radii make a circle bump into a third one, so it needs an overlap check.
- It still fits a chart's scale. When every radius comes from data, the whole packing grows with the scale, so it runs once at scale 1 and reports a length. Pixel gaps break that (\#967).
- Two other rules were tried as the decision: "the free spot nearest the center", and "slide in along an angle until something is touched". Both pack within a few percent of d3 and neither is d3's rule.

**The greedy rule today: 31 lines**

```ts
type Pos = { x: number; y: number };
type Placed = Pos & { r: number };

function greedyPlace<T extends { r: number }>(
  items: T[],
  rule: {
    candidates: (item: T, placed: Placed[]) => Pos[];
    cost: (pos: Pos, item: T, placed: Placed[]) => number;
    collides: (pos: Pos, item: T, placed: Placed[]) => boolean;
  }
): Placed[] {
  const placed: Placed[] = [];
  for (const item of items) {
    let best = { x: NaN, y: NaN };
    let bestCost = Infinity;
    for (const pos of rule.candidates(item, placed)) {
      const c = rule.cost(pos, item, placed);
      if (c < bestCost && !rule.collides(pos, item, placed)) {
        best = pos;
        bestCost = c;
      }
    }
    placed.push({ ...best, r: item.r });
  }
  return placed;
}
```

```ts
const packed = greedyPlace(
  seafood.map((d) => ({ r: 4.5 * Math.sqrt(d.count) })),
  {
    candidates: (item, placed) =>
      placed.length === 0
        ? [{ x: 0, y: 0 }]
        : placed.length === 1
          ? [{ x: placed[0].r + item.r, y: 0 }]
          : placed.flatMap((a, i) =>
              placed.slice(i + 1).flatMap((b) => tangentToBoth(a, b, item.r))
            ),
    cost: (pos) => Math.hypot(pos.x, pos.y),
    collides: (pos, item, placed) => overlapsAny(pos, item.r, placed),
  }
);
```

#### Force and the beeswarm: pulls and either-or (today)

![Force-directed graph](img/d3-force-graph.png)

_d3-force computed the positions. GoFish only drew them._

![Beeswarm](img/greedy-builtin-swarm.png)

**\*Overlap.separate**. A greedy rule in user space matches it dot for dot.\*

| d3 force                          | What it is                                              |
| --------------------------------- | ------------------------------------------------------- |
| `forceX`, `forceY`, `forceRadial` | a pull toward a position or a circle                    |
| `forceLink`                       | a pull toward a distance between two marks              |
| `forceManyBody`                   | a push between every pair                               |
| `forceCollide`                    | no overlap, which is an either-or between directions    |
| `forceCenter`                     | an exact relation: the mean of all positions is a point |

None of these is an equation or a minimum gap, so a force layout is a different solver: one that minimizes, with a stopping rule and a seed. The beeswarm is on the border. "This dot is at least clear of that one" is a minimum gap, but each pair also needs "above or below", and deciding that is the greedy rule itself. Given those choices, the minimum-gap solver matches the built-in on all 342 dots. Without them it cannot place the swarm.

#### Voronoi and Delaunay (today)

![Voronoi cells of random sites](img/tiling-voronoi-relax0.png)

_Random sites_

![Relaxed Voronoi cells](img/tiling-voronoi-relax30.png)

_Sites moved to their cells' centers 30 times_

![Voronoi treemap](img/tiling-builtin-voronoi.png)

**\*Tile.voronoi**: the same loop with a weight per site\*

![Delaunay links](img/tiling-voronoi-neighbors.png)

_Delaunay links_

A cell is its region cut by one straight line per other site, which is how GoFish's own `Tile.voronoi` computes it. So a Voronoi diagram is "intersects" relations, and it belongs with the geometry solver. The decision is where the sites go, and a relaxed layout repeats the diagram with the sites moved. Delaunay is not a layout relation. It is which sites are neighbors, and drawing it needed only named points and `line`.

**Relaxation in user code, drawn by `partition`**

```ts
function relax(sites: Site[], steps: number): Site[] {
  for (let s = 0; s < steps; s++) {
    const voronoi = Delaunay.from(sites.map((d) => [d.x, d.y])).voronoi([
      0,
      0,
      W,
      H,
    ]);
    sites = sites.map((d, i) => {
      const [x, y] = centroid(voronoi.cellPolygon(i) as any);
      return { ...d, x, y };
    });
  }
  return sites;
}

const cells = (sites: Site[]) =>
  chart(framed(sites)) // two extra corner rows, see the list of walls
    .flow(
      partition({
        by: struct({ x: "x", y: "y" }).bin(Bin.voronoi({ seeds: sites })),
      })
    )
    .mark(region({ fill: "continent", stroke: "white", strokeWidth: 1.5 }));

const links = chart(edges)
  .flow(resolve(["source", "target"], { from: selectAll("sites") }))
  .mark(line({ from: "source", to: "target", stroke: "#222" }));
```

## What to build, and what is open

### What to build, by how much it unlocks

1.  **The minimum gap**, with a rule for the slack. (done) Tidy trees, dendrogram levels, sankey columns, layered graphs. One pass, and it stays symbolic. It is a second kind of fact inside the solver: exact gaps glue items into rigid groups, and minimum gaps separate the groups. The slack rule is an option of the gap, `Spacing.atLeast(g, { slack })`.
2.  **An average of positions.** (done) A parent over its children. The last missing piece of "a linear equation between positions".
3.  **`layout`: read the room offered.** Every tiling, and any mark that adapts to its box.
4.  **One sequential tiling with settings.** `squarify`, strip, spiral, pivot, `slice` and `dice` become presets of it. The built-in `binary` is not shown to be one.
5.  **Custom members (\#1101, \#692).** So a function that returns GoFish can be passed as `tiling:` and work in `.flow()`.
6.  **`measure`, in lengths.** Only the box exists in lengths in the engine today. The circle, the outline and a contour exist only in pixels after layout.
7.  **Room at the two ends of a spread.** (done) `ends` on the spacing strategies, the same on a line and around a full turn. It removes the workaround in the pie and chord prototypes. The default on a full turn is open question 2 on the review tab. The other workaround, a baseline per group on `stack`, is already on main as `Baseline.wiggle()` (\#1375).
8.  **A spread's own width bounds its slack.** Open question 1 on the review tab. Small, in the minimum gap solver.
9.  **The last `emX` and `emY` flags.** Open question 3. The node-link sunburst can drop its flag now. The tornado and violin trees need a rewrite that keeps their picture, and the hand-placed wedges wait on a decision.
10. **The radar's two workarounds.** Open question 4. A zero origin declared on the data column (\#1195, traits on data columns), and `fillOpacity` on `polygon` as `circle` already has.
11. **`choose`**, from the choice proposal, with `min` in the size algebra (\#630).
12. **A relation vocabulary that names its solver.** Needed before a second solver exists, so the first one's relations are not special.

Not proposed: a geometry or optimizing solver now, a constraint that iterates, or a phase language for graph layout.

### What is not settled

#### Three forks

- **The names `layout` and `measure`**, or a second argument to `createMark`. Shown with the API on The design tab. The Layout protocol prototype tab has a newer form of this fork.
- **What spacing means in a tiling:** d3's inset or a stack's gap. Shown with the treemap on the Every d3 layout tab. It decides whether the built-in tilings can become presets with no pixel change.
- **The spelling of the minimum gap and its slack rule.** (decided) The slack rule is an option of `Spacing.atLeast`. Linked gaps share one rule, and two that disagree are an error. The slack rule tab keeps the four spellings it compared.

#### Hard parts

- **Shapes in lengths.** A node tells its parent how big it is before the scale is chosen, as a box. For a contour fit or a packing to take part in fitting, the contour or the circle has to go up in lengths too. The silhouette note is the start of that design.
- **The contract a scope with another solver must meet.** To sit inside a fitted chart its size must be a function of the scale that never shrinks. A packing with data radii meets it. A packing with pixel gaps does not (\#967). A force layout has no such function and would need a fixed box.
- **A pass that creates nodes.** The layout literature avoids it. Ours is contained because what `layout` returns reuses the same node kinds and the same passes, inside a box whose size is set from outside. It still means incremental re-layout needs keyed reuse.
- **Pulls.** Sankey relaxation and graph straightening are not constraints. Solving "at least" and "at most" as one system contradicts itself. They need the optimizing solver, or they stay plan code.
- **Either-or.** The beeswarm and non-overlap in general need a side chosen per pair. The solver can check the choice but not make it.

#### What declared structure buys

| What is known                           | What it allows                                                                          |
| --------------------------------------- | --------------------------------------------------------------------------------------- |
| The decisions did not change, only data | Solve the relations again. Do not decide again. d3's resquarify does this for treemaps. |
| Only the box changed                    | Size requests do not mention the box, so only the solve and the place pass run again.   |
| A node only measures                    | Its passes can be fused, and its children processed in parallel or as arrays.           |
| A scope is contained                    | A change inside cannot spread out, and separate scopes are independent.                 |
| A scope scales evenly                   | Run it once at scale 1 and multiply.                                                    |
| A cost adds up along a sequence         | `choose` can prune alternatives instead of trying every combination.                    |

None of this is measured on GoFish.

### Walls and bugs the prototypes hit

Each is a candidate issue. The stories mark every workaround with a comment.

- **User code cannot read its box, a scale, or a sibling's size.** Plans take the size by hand, and the beeswarm rebuilt GoFish's x scale from a rendered axis.
- **A mark cannot sit at a data value on one axis and a pixel offset on the other.** There is no way to say a coordinate is already in pixels. This also stops a packing from being drawn through `Coord.polar()`.
- **A `stack` nested in a stack or spread along the same axis has no size of its own.** It silently gets an equal share, or lands on top of its siblings. A stack of data-sized parts beside a data-sized rect in a `layer` breaks the rect's size, with no warning.
- **Sizes in nested stacks must be shares of the parent.** Raw weights share one scale across nesting levels.
- **Even slack cannot be stated beside data sizes.** `spacing: fr(1)` with data-sized rects gives the wrong scale.
- **A `distribute` between two nested operands is ignored with no warning**, and `Constraint.position` inside a spread with `alignment: "start"` or `"middle"` is discarded with no warning.
- **`stack({ dir: "y", alignment: "start" })` over a rect and a stack throws a placement conflict** on some trees. `"middle"` works.
- **In polar space:** a sunburst with data-sized rings gets its radii wrong, and a `ribbon` runs around the ring instead of across it.
- **`Bin.voronoi` clips to the data's bounding box**, which cannot be set, and a `rect` inside a `Tile.voronoi` treemap draws its cell's bounding box with no error.
- **`stack` along y runs up and `spread` along y runs down** in the same frame.
- **A `.name()` inside a `.mark((d) => ...)` function does not register**, and a `createMark` prop declared `"raw"` arrives wrapped.
- **Rendering a combinator puts the legend inside `w`**, and a layer of positioned marks is shifted so its bounding box starts at the corner.

## The slack rule

Commit b960e601d added minimum gaps to the engine with a placeholder option, `Spacing.atLeast(8, { justify: "center" })`. The question it left is what `justify` means, and how anyone knows how much room is left over. This tab answers that, compares four ways to spell the choice on the same four examples, and recommends one.

This tab is kept as the history of a decision. Since it was written, the rule was decided and built as an option of the minimum gap, `Spacing.atLeast(8, { slack: Slack.center() })`, not on the scope as approach A first proposed. Linked gaps share one rule, and two that disagree are an error. The code on this tab is written that way. `Slack.even()` is still not built.

#### How much room is left over

A set of minimum gaps does not fix a position. It fixes a range. Each item has an earliest place and a latest place, and the room left over for that item is the distance between them. Both ends come from the same pass the engine already runs.

![q and s at their earliest places, solid, and latest, dashed](img/slack-row-slack.png)

_p is pinned at 0 and r at 290. q and s must each be 8 px from their neighbors. Solid outlines are the earliest places, dashed are the latest. The bars are each item's slack, 156 px._

**Before the Slack family (the placeholder `justify`, now the `slack` option)**

```ts
// Commit b960e601d's placeholder, before the Slack family. The rule rode
// on each gap under the name `justify`. The branch keeps it on the gap,
// renamed: Spacing.atLeast(8, { slack: Slack.center() }).
layer([A, B, C, D, p, q, s, r]).relate((c) => [
  Constraint.align({ x: "start" }, [c.A, c.p]),
  Constraint.align({ x: "end" }, [c.D, c.r]),
  Constraint.distribute(
    { dir: "x", spacing: Spacing.atLeast(8, { justify: "center" }) },
    [c.p, c.q, c.s, c.r]
  ),
]);
```

### Terms

- **Least solution.** Every item as early as its minimum gaps allow. Scheduling calls each item's place its early start, or "as soon as possible" (ASAP). The engine computes it by longest path in order.
- **Greatest solution.** Every item as late as its gaps allow, while the whole span stays as short as the least one or ends at a pinned item. Scheduling calls this the late start, or "as late as possible" (ALAP). The engine computes it by the same pass run backward.
- **Slack.** For one item, its greatest place minus its least place. The critical path method calls this total float. High-level synthesis calls it mobility.
- **Tight item.** An item with no slack: a pinned item, or one on the longest chain of gaps. The longest chain is the critical path.
- **Run.** The items between two tight items along a chain.
- **Slack rule.** A rule that picks one place for every item inside its range, so that every gap still holds.

### What the four examples need

Each example below has a minimum gap and some slack. The d3 layout for each one picks a different place inside the range, so a single fixed rule does not cover them.

| Example                      | Minimum gaps                                                | What d3 does with the slack                                                                                                                             |
| ---------------------------- | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (a) A row of p, q, s, r      | 8 px between neighbors, p and r pinned                      | No d3 layout. CSS would say start, end, center or space-between.                                                                                        |
| (b) Sankey columns           | each link's target at least one column after its source     | `nodeAlign`: left is the least solution, right is the greatest, justify is the least with every sink in the last column, and center is a two-step rule. |
| (b) Sankey nodes in a column | a padding between neighbors, inside the column's height     | Node _i_ of _n_ moves down by (_i_ + 1) / (_n_ + 1) of the room left. That is CSS's space-evenly.                                                       |
| (c) Tidy tree siblings       | each subtree at least its contour gap from earlier siblings | Walker's rule: when one subtree is pushed right, the siblings between it and the one that pushed it take equal steps of the push.                       |
| (d) Dendrogram levels        | each child at least one level below its parent              | `d3.cluster` puts every node at the root's height minus its own height, which is the greatest solution.                                                 |

### Precedent

Every system below has a minimum and a rule for what is left. They differ in where the rule lives and whether it is one choice or a weight on every gap.

| System                                        | Where the choice lives       | The choices                                                                                                                                                                                  |
| --------------------------------------------- | ---------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| TeX glue                                      | each gap                     | A natural width, a stretch and a shrink. Stretch has orders (fil, fill, filll), and only the highest order present stretches. `\hfil` on both sides centers.                                 |
| CSS flexbox                                   | the container, and each item | `justify-content`: start, end, center, space-between, space-around, space-evenly. Items with `flex-grow` take the free space first, and then `justify-content` has nothing to place.         |
| CSS grid                                      | each track                   | `minmax(8px, 1fr)`. A flexible maximum is a weight, and leftover space is shared by weight after the fixed tracks are sized.                                                                 |
| Jetpack Compose                               | the row or column            | `Arrangement`: Start, End, Center, SpaceBetween, SpaceAround, SpaceEvenly, and `spacedBy(space, alignment)`, a minimum with a rule for the rest.                                             |
| Figma auto layout                             | the frame                    | A fixed gap, or "Auto", which spaces items between the edges.                                                                                                                                |
| Critical path method                          | the analysis                 | Early start, late start, and total float for each task. Tasks with no float form the critical path. It reports the range and leaves the choice to the planner.                               |
| High-level synthesis                          | the scheduler                | ASAP, ALAP, and mobility (ALAP minus ASAP). List schedulers place the least mobile operations first.                                                                                         |
| d3-sankey                                     | the layout, one option       | `nodeAlign`: left, right, center, justify, or any function of a node.                                                                                                                        |
| dagre, ELK, Brandes and Köpf                  | the layout, one option       | Four one-sided alignments (up-left, up-right, down-left, down-right) and their balanced average. dagre's `align` and ELK's `fixedAlignment` pick one.                                        |
| Graphviz dot                                  | an objective                 | No rule. It minimizes the weighted length of edges subject to the minimum separations, by network simplex.                                                                                   |
| Reingold and Tilford, Walker, Buchheim et al. | the algorithm                | A parent centered over its children. Walker adds the equal spread of smaller subtrees between two that pushed apart. Buchheim, Jünger and Leipert make it linear time with the same layouts. |
| VPSC, CoLa                                    | an objective                 | Separation constraints _u_ + _a_ ≤ _v_, and the placement nearest to given desired positions.                                                                                                |
| Cassowary                                     | each constraint              | Strengths: required, strong, medium, weak. A weak "stay" keeps a value where it was. Ties between equal strengths are not defined by the user.                                               |
| Bluefish                                      | the distribute               | `spacing`, `total`, or both. All are exact, and there is no minimum.                                                                                                                         |

Three findings matter for GoFish.

- The ends of the range already have names in scheduling, and d3's choices are those ends. Sankey left is ASAP, sankey right and `d3.cluster` are ALAP.
- The interface toolkits put the choice on the container, once per line. A weight on each gap (TeX stretch, `flex-grow`, `fr`) is a second, finer mechanism, and when both are present the weights win.
- The graph drawing tools put it on the layout as one option. The ones that do not (dot, VPSC) replace the rule with an objective.

Sources: MDN's `justify-content`, the CSS Grid 1 specification, the Compose `Arrangement` reference, Figma's auto layout help, the d3-sankey `align.js` source, the dagre wiki, ELK's option reference, Brandes and Köpf (2001) and its 2020 erratum (arXiv 2008.01252), Gansner et al. (1993), Dwyer, Marriott and Stuckey (2005), Badros, Borning and Stuckey (2001), and the Bluefish `Distribute` source. Walker (1990) and Buchheim et al. (2002) are described from their abstracts and from d3's code, not read in full. SwiftUI's `Spacer` and Typst's `fr` spacing were not checked.

### Sankey's even spread and Walker's are not the same rule

On one run they agree. Sankey's vertical spread is space-between over a column, with the two walls counted as items. Walker's spread is space-between over the siblings between two tight siblings. The only difference is what counts as the ends. With the walls as the ends, the even rule matches d3-sankey's node tops to 0 px.

They part when two pushes nest. Walker adds one ramp of steps for each push. The even rule makes one ramp per run from each item's total slack. The smallest tree where they differ has 18 nodes. Its root's four children are at −60, −16, 28 and 60 in d3. The even rule puts the second at −20.

![Walker's spread](img/slack-counter-walker.png)

**\*Walker**, equals **d3.tree\***

![The even rule](img/slack-counter-even.png)

**\*even**, 4 px off\*

![Glue on every gap](img/slack-counter-glue.png)

**\*glue**, 8 px off\*

Over 331 random trees, the even rule matched `d3.tree` to 0.05 px on 327, and was off by at most 24 px. Walker's steps are a procedure over the order the siblings arrive in, not a rule over the final ranges.

### Four approaches

#### A. One slack rule per room (today on the gap, except even)

A strategy family, `Slack`, written on the minimum gap as `Spacing.atLeast(g, { slack })`. Gaps that are linked share one room and one rule. Every item takes the same fraction _t_ of its own slack. `start`, `center` and `end` are _t_ = 0, 0.5 and 1, and `at(t)` is any point between. `even` shares the slack of each run in equal steps. A uniform _t_ always keeps every gap, on any set of gaps, because a gap that holds at both ends holds at every point between them.

```ts
// The family, an option of the minimum gap. Each item takes a fraction t
// of its slack: x = least + t * (greatest - least).
Slack.start(); // t = 0: the least solution (ASAP, early start)
Slack.end(); // t = 1: the greatest solution (ALAP, late start)
Slack.center(); // t = 1/2
Slack.at(0.25); // any t from 0 to 1; the three above are presets of it
Slack.even(); // on a chain: t grows by one step per gap between tight items (not built)
```

> **Fork: the name.** `slack: Slack.even()`, the word this page uses for the room, or `justify: Justify.even()`, CSS's word for the same choice on a line. Both follow the family rule (a noun, and its key the same word). `justify` is familiar but reads as "fill the line" in typography, which is only one member. Recommended: `Slack`. (decided) The branch uses `Slack`.

![start](img/slack-row-start.png)

**\*start**, q at 38\*

![center](img/slack-row-center.png)

**\*center**, q at 116\*

![end](img/slack-row-end.png)

**\*end**, q at 194\*

![even](img/slack-row-even.png)

**\*even**, q at 90, s at 190\*

**Proposed, the row**

```ts
layer([A, B, C, D, p, q, s, r]).relate((c) => [
  Constraint.align({ x: "start" }, [c.A, c.p]),
  Constraint.align({ x: "end" }, [c.D, c.r]),
  Constraint.distribute(
    { dir: "x", spacing: Spacing.atLeast(8, { slack: Slack.even() }) },
    [c.p, c.q, c.s, c.r]
  ),
]);
```

```python
from gofish import Constraint, Slack, Spacing, layer, spread

row = layer([A, B, C, D, p, q, s, r]).relate(
    lambda c: [
        Constraint.align([c.A, c.p], x="start"),
        Constraint.align([c.D, c.r], x="end"),
        Constraint.distribute(
            [c.p, c.q, c.s, c.r],
            dir="x",
            spacing=Spacing.at_least(8, slack=Slack.even()),
        ),
    ]
)

siblings = spread(
    [subtree(k) for k in children],
    dir="x",
    spacing=Spacing.contour(10, slack=Slack.even()),
)
```

> **Where the choice lives.** (decided) On the gap, as an option of `Spacing.atLeast`. This page first recommended the scope, a layer or spread, so that two linked gaps could never disagree. The branch puts it on the gap instead, where the gap is written, and two linked gaps that state different rules are an error that names both. When none states one, the rule is `Slack.start()`.

![Sankey, start](img/slack-sankey-left.png)

**\*Slack.start**, equals d3 left\*

![Sankey, end](img/slack-sankey-right.png)

**\*Slack.end**, equals d3 right\*

![Sankey, justify](img/slack-sankey-justify.png)

**\*Slack.start** with the sinks aligned to the end, equals d3 justify\*

![Sankey, center](img/slack-sankey-mean.png)

**\*Slack.center**, half a column from d3 center\*

![Sankey, d3 center](img/slack-sankey-d3-center.png)

_d3 center is the least solution, then each source moved next to its first target. A decision in user space._

**Proposed, the sankey**

```ts
// Columns: every link's target at least one column after its source. The
// gaps are linked, so the rule is stated on each, the same every time.
layer(nodes).relate((c) =>
  links.map((l) =>
    Constraint.distribute(
      {
        dir: "x",
        spacing: Spacing.atLeast(COLUMN_GAP, { slack: Slack.end() }),
      },
      [c[l.source], c[l.target]]
    )
  )
);
// Inside a column, a spread in the column's room: the walls are its edges.
spread(
  { dir: "y", spacing: Spacing.atLeast(10, { slack: Slack.even() }) },
  column.map((n) => rect({ w: 12, h: v(value(n)) }))
);
```

![Tree, start](img/slack-wedge-start.png)

**\*start**, 45 px from d3.tree\*

![Tree, center](img/slack-wedge-center.png)

**\*center**, 15 px\*

![Tree, even](img/slack-wedge-even.png)

**\*even**, 0 px\*

![Tree, Walker](img/slack-wedge-walker.png)

**\*Walker**, d3.tree\*

**Proposed, the tree**

```ts
// Each set of siblings: at least their contour gap apart, slack shared.
spread(
  { dir: "x", spacing: Spacing.contour(10, { slack: Slack.even() }) },
  children.map(subtree)
);
```

> **Fork: Walker as a member.** `even` matches `d3.tree` on this tree and 327 of 331 random ones. To match all of them, `Slack.walker()` could be a member, defined only on a chain of siblings. Or Walker stays a plan written in user space, as on the "Every d3 layout" tab, and the family keeps only rules over ranges. Recommended: keep it in user space, because its steps depend on the order of pushes, which a range does not record.

![Dendrogram, end](img/slack-dendro-end.png)

**\*Slack.end**, equals d3.cluster\*

![Dendrogram, start](img/slack-dendro-start.png)

**\*Slack.start**, a tidy tree's levels\*

**Proposed, the dendrogram**

```ts
layer(nodes).relate((c) => [
  ...edges.map(([parent, child]) =>
    Constraint.distribute(
      { dir: "y", spacing: Spacing.atLeast(70, { slack: Slack.end() }) },
      [c[parent], c[child]]
    )
  ),
  ...inner.map((n) =>
    Constraint.align({ x: "middle" }, [c[n], mean(kids(c, n))])
  ),
]);
```

For size, `start`, `end`, `center` and `at` need nothing new, since the engine already computes both solutions. `even` is 28 lines in the prototype. It is defined on a chain, so on a scope whose gaps are not a chain it is an error.

#### B. Glue: a weight on each gap (sketch)

Each minimum gap carries a `grow` weight, as TeX's stretch, `flex-grow`, and grid's `fr` do. The slack goes to the gaps in proportion to their weights. On a chain this is the even rule with weights, and `fr` on a spread already means it. On a set of gaps that is not a chain, "in proportion" has no closed form, and it becomes a least-squares problem.

![weights 1, 1, 1](img/slack-row-even.png)

_weights 1, 1, 1_

![weights 2, 1, 0](img/slack-row-glue210.png)

_weights 2, 1, 0, q at 142, s at 242_

![Sankey glue](img/slack-sankey-glue-columns.png)

_Sankey columns, weight 1 on every link. d3 center except Heat, at column 1.5_

![Tree glue](img/slack-wedge-glue.png)

_Tree, 0.001 px from d3.tree_

![Dendrogram glue](img/slack-dendro-glue.png)

_Dendrogram, leaves pinned. Inner nodes land between levels_

**Proposed, the row**

```ts
// Glue: each gap has a minimum and a weight for its share of the slack
// in its run (TeX's "plus", CSS flex-grow, grid's minmax(8px, 1fr)).
Constraint.distribute({ dir: "x", spacing: Spacing.atLeast(8, { grow: 1 }) }, [
  c.p,
  c.q,
  c.s,
  c.r,
]);
// start: only the last gap grows. end: only the first. center: the first
// and the last. Uneven shares: list one spacing per gap.
Constraint.distribute(
  {
    dir: "x",
    spacing: [
      Spacing.atLeast(8, { grow: 2 }),
      Spacing.atLeast(8, { grow: 1 }),
      Spacing.atLeast(8, { grow: 0 }),
    ],
  },
  [c.p, c.q, c.s, c.r]
);
```

**Proposed, the dendrogram**

```ts
// The levels are not a chain, so "which gap grows" has no local answer.
// The nearest local spelling pins the leaves and lets every gap grow:
layer(nodes).relate((c) => [
  ...edges.map(([parent, child]) =>
    Constraint.distribute(
      { dir: "y", spacing: Spacing.atLeast(70, { grow: 1 }) },
      [c[parent], c[child]]
    )
  ),
  Constraint.align({ y: "end" }, leaves(c)),
]);
```

For size, off a chain it needs a quadratic program. The prototype is an 80-line dual coordinate ascent, accurate to about 0.02 px. That is an optimizing solver inside the symbolic one, which this design rules out. Nor can local weights state "every node as late as possible" on a graph, so sankey right and the dendrogram have no spelling.

#### C. No rule: always the least solution (works today)

A minimum gap always takes its least solution. Any other place is an exact relation the user adds, such as an align to a wall or a mean.

![Row, least](img/slack-row-start.png)

_The row, start only_

![Sankey tops packed](img/slack-sankey-tops-start.png)

_Sankey nodes packed to the top of each column, 95 px from d3_

![Dendrogram, leaves pinned](img/slack-dendro-wall-pins.png)

_Dendrogram, leaves aligned to the bottom. Inner nodes stay high, one level from d3.cluster_

```ts
// No rule: a minimum gap always takes the least solution.
Constraint.distribute({ dir: "x", spacing: Spacing.atLeast(8) }, [
  c.p,
  c.q,
  c.s,
  c.r,
]);
// Anything else is an exact relation the user writes, e.g. q midway:
Constraint.align({ x: "mean" }, [c.q, c.p, c.r]);
```

```ts
// Leaves on the last level: an explicit align. Inner nodes stay at their
// depth, which is not d3.cluster.
layer(nodes).relate((c) => [
  ...edges.map(([parent, child]) =>
    Constraint.distribute({ dir: "y", spacing: Spacing.atLeast(70) }, [
      c[parent],
      c[child],
    ])
  ),
  Constraint.align({ y: "end" }, leaves(c)),
]);
```

For size, it needs nothing. But sankey right, the dendrogram and an even spread cannot be written without flipping the axis or adding a relation per node, and the even spread needs each item's slack, which the user cannot see.

#### D. An objective in the optimizing solver (sketch)

dot and VPSC treat the slack as an objective, such as the least total stretch or the nearest place to a wish. In this design that belongs to the optimizing solver of a scope, not to the minimum gap. It is shown only to mark the boundary. Approach B's 80-line solver is this approach on a small scale.

```ts
// The rule as an objective, in the optimizing solver of the main design:
// least squares on how far each gap stretches past its minimum.
layer({ solver: Solver.optimize({ cost: Cost.stretch() }) }, children).relate(
  (c) => gaps(c)
);
```

### Against d3

The largest difference from d3 for each rule and example. Columns and levels are in columns and levels; the rest is in pixels.

| Rule                              | Sankey columns (left, right, center, justify) | Sankey tops | Wedge tree | 18-node tree | 331 random trees       | Dendrogram levels |
| --------------------------------- | --------------------------------------------- | ----------- | ---------- | ------------ | ---------------------- | ----------------- |
| A start                           | (0), 1, 1, 1                                  | (94.75)     | (45)       | (20)         | (169 exact, worst 485) | (2)               |
| A end                             | 1, (0), 1, 1                                  |             |            |              |                        | (0)               |
| A center                          | 0.5, 0.5, 0.5, 0.5                            | (23.69)     | (15)       | (4)          | (319 exact, worst 65)  | (1)               |
| A start, sinks aligned to the end | 1, 1, 1, (0)                                  |             |            |              |                        |                   |
| A even                            |                                               | (0)         | (0)        | (4)          | (327 exact, worst 24)  |                   |
| Walker, in user space             |                                               |             | (0)        | (0)          | (331 exact)            |                   |
| B glue, weight 1                  | 1, 1, 0.5, 1                                  | (0.022)     | (0.001)    | (8)          | (327 exact, worst 44)  | (0.333)           |
| C, leaves aligned to the bottom   |                                               |             |            |              |                        | (1)               |

d3's center is the least solution followed by moving each source next to its first target. That two-step rule matches it exactly and is a decision, so it is written in user space. A blank cell was not measured, or the rule does not apply to that example. Exact means within 0.05 px. The sankey uses d3-sankey 0.12.3 with no relaxation passes, and the trees use `d3.tree().nodeSize([24, 40])`. Scripts: `scratch/slack/check.mjs.txt`.

### Trade-offs

|                          | A. One rule per scope                                       | B. Glue per gap                                  | C. No rule                          |
| ------------------------ | ----------------------------------------------------------- | ------------------------------------------------ | ----------------------------------- |
| Covers the four examples | All but d3 center and Walker's nested case, which are plans | Row and tree; not sankey right or the dendrogram | Row start and sankey left only      |
| Stays symbolic           | Yes                                                         | Only on a chain                                  | Yes                                 |
| Can two gaps disagree    | No                                                          | Yes, by design                                   | No                                  |
| Uneven shares in one row | No                                                          | Yes                                              | By hand                             |
| Precedent                | justify-content, Arrangement, nodeAlign, dagre align        | TeX glue, flex-grow, grid fr                     | dot and VPSC, but with an objective |

### Recommendation

**Approach A.** One `Slack` rule per room, with `start`, `end`, `center`, `at(t)` and `even`, and the default `start`. As built, it is the `slack` option of `Spacing.atLeast(n)`, which replaces the placeholder `justify`. The first three are points of `at(t)`, and `even` is the weighted case of B with equal weights, so the family is one rule with presets. It reaches every d3 example that is a rule over ranges, and it never solves an optimization. The toolkits and the graph layouts put the choice on the container. The branch puts it on the gap, since a minimum gap need not belong to one container.

**Runner-up: approach B.** It is the more general idea, and it is what `fr` on a spread already does. It loses because off a chain it is an optimization, and because it cannot say "as late as possible", which the dendrogram and sankey right need.

The pick would change if real examples need uneven shares inside one run often, for example a toolbar where one gap takes all the room. Then B's weights on a chain, which stay symbolic, could be added under A as a finer option, the way `flex-grow` sits under `justify-content`. The open `fr` issues (even slack beside data sizes, \#1292, \#1406) point the same way.

## Background

### Terms

- **Decision.** A discrete choice a layout makes: an order, a grouping, a side. Also called the plan.
- **Relation.** A fact between shapes that a solver can satisfy: these are 10 apart, these touch.
- **Solver.** The part of the engine that turns one scope's relations into positions.
- **Scope.** A group of nodes solved together. Today, the nodes that share a scale.
- **Length.** A size before the scale is chosen, as a function of the scale.
- **Scale.** Pixels per data unit, the one unknown the symbolic solver finds for a scope.
- **Minimum gap.** "At least this far apart, in this order." Each item takes the nearest position that satisfies all of them.
- **Slack.** The room a minimum gap leaves over. A rule says where it goes.
- **Contour.** The left and right outline of a subtree at each height.
- **Pass.** One sweep over the tree. GoFish has four: resolve what each axis means, measure, solve, place.

### How the passes run

#### The four passes, and where user code runs

```text
parPost Node { meaning } ;                 resolve what each axis means
parPost Node { size(scale) } ;             measure: user `measure` code runs here
[ solve the scale, once per scope ] ;      not a traversal
parPre  Node { x, y, w, h }                place
  { layout -> body ;                       user `layout` body runs here
              parPost { size(scale') } ;   and the same schedule runs again
              [ solve scale' ] ;           on the tree it returned
              parPre  { x, y, w, h } }
```

`parPost` is a bottom-up pass and `parPre` a top-down one, in the notation of Meyerovich and others (2013). A function that calls `measure` runs in the second pass and joins the one solve. A `layout` body runs in the last one, and the same passes then run again on what it returned, inside its box. Nothing ever loops back.

| Rule                                            | Where it comes from                                                          |
| ----------------------------------------------- | ---------------------------------------------------------------------------- |
| A `layout` node's size is set from outside      | CSS container queries require containment; Flutter's relayout boundary       |
| It asks for no room of its own                  | Compose and Flutter refuse size questions through a builder                  |
| Its body arranges children and creates no marks | SwiftUI's `Layout` and CSS Houdini hand the children in                      |
| Its body is pure                                | Julia's generated functions                                                  |
| A length does not leave its scope               | scope extrusion in multi-stage languages                                     |
| Nothing loops back                              | Typst and LaTeX rerun layout; attribute-grammar layout engines reject cycles |

### Precedent

#### Issue \#485, Spytial

A small relational core, with user-space algorithms that hand it discrete commitments. The source of the decisions-and-relations split.

#### Baudel and Broeksema (2012)

Rectangular treemaps as one algorithm with five functions. The decision half of a tiling.

#### Kennedy (1996), van der Ploeg (2014)

A tidy tree as `fit` and `merge` over contours, by depth or by vertical position. The minimum gap for trees.

#### WebCoLa, VPSC

Separation constraints. The either-or part of non-overlap is decided first and only the rest goes to the solver.

#### Auto Layout, TeX glue

One constraint with a relation of equal, at least or at most. Exact and minimum gaps as one idea.

#### SwiftUI Layout, Compose, CSS Houdini, Typst

Offer space, measure children, place them. GoFish's engine runs the same steps inside. They pass boxes; GoFish passes shapes and scales.

#### Compose SubcomposeLayout, Flutter LayoutBuilder

Children built during layout. The model for `layout` and its rules.

#### Scala LMS

`Rep[T]` against `T`: the type says when a value is known. The model for `Length`.

#### Build Systems à la Carte (2018)

Dependencies known up front, chosen among fixed alternatives, or found while running. The three ways to write decisions. Applying it to layout is our reading.

#### Superconductor and its schedule synthesis

Layout as ordered passes over a tree, checked statically. Three to five passes for visualizations. A bottom-up request, a global step and a top-down response is their memory allocation and our measure, solve, place.

#### Spineless Traversal, Servo

Incremental layout needs a tree that does not change during layout. Servo's fixed passes grew from four to seven and were dropped. The cautions for `layout`.

#### Penrose, d3-force

Constraints and energies handed to an optimizer. The model for the third solver, and the reason it is separate.

#### Mojo, GHC, Lean

A small core, with built-ins written as library code on top of it. The test: can a built-in be replaced by library code with no change in output? For squarify, yes.

**Alternatives considered**

- **A function from geometry to geometry per family** (\#1101's first form): a tiling takes a region and weights and returns regions. Cheapest to build. It lowers into nothing, each family has its own signature, and it reaches Python only as a callback. It is a special case of a function that returns GoFish.
- **One solver for everything**, with non-overlap and costs as constraints, as Penrose does. Non-overlap is an either-or and ordering is a permutation, so the result stops being predictable, and nothing in the exact layouts needed it.
- **Positions out of the plan.** What the first prototypes did. It works, but a resize or a data edit has to decide everything again.
- **Circle packing as contour spacing in polar coordinates.** It holds in part: one function packs circles and places a beeswarm. Neither d3's packing nor the built-in beeswarm is that rule, because both use holes a straight slide cannot reach.

### Related issues

- **\#485**: a relational core with user-space solvers that emit commitments. This page is a concrete version.
- **\#806**: cooperating layout theories across a scope boundary. The solver boundary here.
- **\#1101, \#1279, \#692**: user functions as strategy members, the extensibility audit, public `defineOperator`.
- **\#631, \#610, \#355, \#541**: modular layout algorithms, a layout-program IR, decomposing treemap, tree and Sugiyama, treemap as generated constraints.
- **\#486, \#630, \#1194, \#122, \#40**: the choice operator, `min` in the size algebra, choices in chart chrome, wrap, pretty printing.
- **\#37, \#1334**: layout that depends on the offered size, lazy node operators.
- **\#967, \#973, \#974, \#1064**: `pack` fitting its room and its geometry queries.
- **\#1276, \#1355, \#1295**: delete slice and dice, rename treemap to tile, the Voronoi outer shape.
- **\#38, \#618, \#1163**: GoTree examples and parity, extension packages crossing to Python.

Names: this page uses `tile({ tiling: Tiling.squarify })`, decided on 11-17 (draft PR \#1366). The prototype stories run on main, where it is still `treemap({ tile: Tile.squarify })`. Stories: `packages/gofish-graphics/stories/_proposals/UserSpace*.stories.tsx`. Papers not obtained, so described from the papers that cite them: Kastens (1980), Vogt, Swierstra and Kuiper (1989), TreeFuser, Medea, Cassius.
