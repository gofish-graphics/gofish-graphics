# render

Renders the chart into a DOM element. To get the SVG out as a string or file
instead, see [export](/js/api/core/export).

## Signature

```ts
.render(container, options): Promise<View>
```

The low-level terminal for a bare node has the same result:

```ts
gofish(container, options, node): View                 // a node renders synchronously
gofish(container, options, () => node): Promise<View>  // a component thunk resolves first
```

## Parameters

| Parameter          | Type                | Description                                                                                                                                                                                                                        |
| ------------------ | ------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `container`        | `HTMLElement`       | The DOM element to render into                                                                                                                                                                                                     |
| `options.w`        | `number?`           | Width of the whole graphic in pixels, axes, titles and legend included. Optional — see [Inferred size](#inferred-size).                                                                                                            |
| `options.h`        | `number?`           | Height of the whole graphic in pixels, axes, titles and legend included. Optional — see [Inferred size](#inferred-size).                                                                                                           |
| `options.axes`     | `AxesOptions`       | Auto-generate axes, labels, and legends. See [Axes](#axes) below.                                                                                                                                                                  |
| `options.legend`   | `LegendOptions?`    | Which legend entries to draw: `true`, `false`, or `{ color?, x?, y? }`. Default `true`; see [chart › Legend](/js/api/core/chart#legend). A `chart()` option of the same name wins over this one.                                   |
| `options.strict`   | `boolean?`          | Whether a note in `view.diagnostics` is thrown as an error instead. Default `false`. See [Diagnostics](#diagnostics) below.                                                                                                        |
| `options.renderer` | `"svg" \| "canvas"` | What draws the marks. Default: a mark that draws 5,000 rows or more, such as a line through as many points, and a mark's labels from 5,000 on, are drawn on a canvas, and everything else as SVG. See [Renderer](#renderer) below. |

## Returns

A `View`, the handle to the chart now mounted in `container`:

| Member        | Type                       | Description                                                                                                                                       |
| ------------- | -------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `container`   | `HTMLElement`              | The element the chart was rendered into.                                                                                                          |
| `unmount()`   | `() => void`               | Removes the chart's DOM and detaches it from every input it read. See [Unmounting](#unmounting) below.                                            |
| `warnings`    | `readonly LayoutWarning[]` | What the latest layout drew through anyway. Empty until the chart is laid out. See [Layout warnings](#layout-warnings) below.                     |
| `diagnostics` | `readonly Diagnostic[]`    | What the checks that read the data's merges noted in the latest layout. Empty until the chart is laid out. See [Diagnostics](#diagnostics) below. |

`.render()` on a chart, a mark, or a combinator returns a `Promise<View>`, which
settles once the chart's first resolve is done.

## Unmounting

`view.unmount()` removes the chart from its container and detaches it from every
input it read (`pointer()`, `signal()`, `timer()`, …), so those inputs stop
re-rendering it. A `timer()` that no other chart reads stops sampling.

```ts
const view = await chart(data)
  .flow(spread({ by: "category", dir: "x" }))
  .mark(rect({ h: "value" }))
  .render(container, { w: 400, h: 300 });

// Later, when the chart goes away:
view.unmount();
```

`unmount()` is safe to call more than once. It only removes the chart it was
returned for: if another chart has since been rendered into the same container,
the old view's `unmount()` leaves the new chart alone. Rendering a new chart into
a container also unmounts the chart that was there, so you only need `unmount()`
when the chart goes away without a replacement.

## Inferred size

`w` and `h` are optional. When you omit one, GoFish computes that dimension during
layout, per axis, from what the axis encodes:

- An axis that **scales data into pixels** — a positional axis (e.g. a scatter's
  `x`/`y`), or a data-driven size like bar heights (`rect({ h: "value" })`) — has
  no intrinsic pixel extent, so it falls back to a default canvas size of **400px**.
- An axis with **nothing to scale** — a category axis, or fixed-size marks — keeps
  its marks at their natural size and **shrinks to fit** them.

So a bar chart rendered with no `w` gets default-width bars and a graphic only as
wide as it needs to be, while bar heights still scale to the 400px default if `h`
is also omitted. A bare fixed-size shape (or a `layer` of them) shrinks to its own
bounding box. A supplied `w`/`h` is always used as-is, and it is the size of the
whole graphic: the SVG is exactly `w` × `h`, and the plot gets what the axes,
titles and legend leave of it. Content of a fixed size that does not fit
overflows and is clipped, and the render warns (see
[Layout warnings](#layout-warnings)).

```ts
// Width inferred (default-width bars, shrink-to-fit); height = 300.
chart(data)
  .flow(spread({ by: "category", dir: "x" }))
  .mark(rect({ h: "value" }))
  .render(container, { h: 300 });
```

### Explicit size makes a self-contained scale region

When you give a (sub)chart an explicit `w`/`h` on a dimension, its scale on that
dimension resolves against that pixel box rather than against any larger layout it
is composed into. That box is the chart's plot: the chart's axes, titles and legend,
and labels placed beside its marks (`.label()`, a tier of texts beside its bars),
add around it. The axis becomes self-contained: a chart sized this way can be
dropped into a bigger graphic without sharing — or polluting — the surrounding
axes with its own units.

This is what makes composed layouts like a marginal histogram work. The count
histograms are sized to a fixed pixel band (`chart(data, { h: 80 })` /
`chart(data, { w: 80 })`) and laid out alongside a center scatter; because each
histogram absorbs its own count scale, only the scatter's data units drive the
shared x/y axes.

## Renderer

By default, GoFish chooses mark by mark. A mark that draws 5,000 rows or more, such as
the dots of a `scatter`, or a line through 5,000 points or more, is drawn on a `<canvas>`.
So are the labels of a mark that draws 5,000 of them or more. Everything else is SVG.
The bars of a `spread` are one mark each, so they are SVG.

A chart with no canvas is one `<svg>`. Otherwise the container holds one element of the
chart's size, with the `<svg>` and `<canvas>` layers stacked in it in paint order.

```ts
chart(rows)
  .flow(scatter({ x: "x", y: "y" }))
  .mark(circle({ r: 2 }))
  .render(container, { w: 600, h: 400, renderer: "svg" });
```

| Value      | What it draws                                                                                                                  |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------ |
| `"svg"`    | Everything as SVG.                                                                                                             |
| `"canvas"` | Every mark and its labels on a canvas, whatever their number, where one can draw them. Axes, titles and legends are still SVG. |

Any other value is an error.

The texts of a `text` mark are drawn on a canvas as labels are, when the mark draws many
rows, as in a `scatter`. With either value, a text in a `spread`, a single text, and the
texts of a mark whose `font` comes from the data are SVG.

A mark that a canvas cannot draw the same way is SVG with either value: an
`image`, a mark with a pattern paint, an `effect`, a blend mode or a `live()` channel, a
mark inside a compositor such as `intersect`, a mark in a color like `currentColor`, and
a line or an area with both a fill and a stroke at an `opacity` under 1. Every mark
painted under one with a blend mode is SVG too.

A label is drawn on a canvas when its mark draws many rows, as the dots of a
`scatter` are, and has one `.label()`. With either value, a label of a bar in a
`spread`, a label with a `background`, a label in a coordinate space, and the labels
of a mark with several `.label()` calls are SVG.

Text on a canvas cannot be selected or copied, and the browser's page search does not
find it. Use `renderer: "svg"` where that matters.

Tooltips and inputs such as `pointer()` work the same on both. CSS and DOM queries reach
only what is SVG. [Exports](/js/api/core/export) are always SVG, and take no `renderer`.

## Layout warnings

When a chart cannot fit its canvas, the render keeps its size, draws the
chart anyway, and warns. Each warning is a `LayoutWarning`:

| Field       | Type                                                  | Description                                                                                                                                                                                                                                                                              |
| ----------- | ----------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `kind`      | `"fixed-overflow" \| "ink-overflow" \| "mixed-sizes"` | `fixed-overflow`: the fixed parts of a node need more pixels than its slot. `ink-overflow`: the drawing reaches past the canvas for another reason. `mixed-sizes`: a chain along one axis has parts sized by data and a part with no size of its own, which is drawn one data unit long. |
| `node`      | `string`                                              | The node, as its operator or mark and key, e.g. `spread(by: "site")`.                                                                                                                                                                                                                    |
| `axis`      | `"x" \| "y"`                                          | The axis.                                                                                                                                                                                                                                                                                |
| `needed`    | `number`                                              | Pixels the fixed parts need, or the length of the drawing.                                                                                                                                                                                                                               |
| `available` | `number`                                              | Pixels the node's slot has, or the canvas's length.                                                                                                                                                                                                                                      |
| `parts`     | `{ part: string; px: number }[]`                      | The fixed parts and their pixels, largest first: the spacing of each spread, and the other fixed sizes.                                                                                                                                                                                  |
| `overflow`  | `[number, number]?`                                   | For `ink-overflow`, the pixels drawn past the canvas before and after it.                                                                                                                                                                                                                |
| `message`   | `string`                                              | The whole warning as one line.                                                                                                                                                                                                                                                           |

A node's fixed parts are what does not scale with the data: literal spacing,
literal sizes and positions, text, and axes and legends. When they need more
than the slot, no scale fits, so the parts that scale are drawn as if the
fixed parts took no room, and the graphic overflows. Each warning is also
printed once with `console.warn`, prefixed `[gofish:layout]`:

```text
[gofish:layout] spread(by: "site") on x: its fixed parts need 766 px, but its slot has 533.4 px. Fixed parts: spread(by: "site"): spacing 110 × 5 = 550 px; spread(by: "year"): spacing 36 × 1, ×6 = 216 px. The parts that scale are drawn as if the fixed parts took no room, and the graphic overflows on x.
```

`view.warnings` holds the latest layout's warnings and is replaced on each
re-render. The export terminals (`toSVG`, `toDisplayList`, …) print them too.

## Diagnostics

The checks that read a table's merges (see [typed › What reads the
merges](/js/api/core/typed#what-reads-the-merges)) report what they find as a
`Diagnostic`:

| Field      | Type                                                                 | Description                                                        |
| ---------- | -------------------------------------------------------------------- | ------------------------------------------------------------------ |
| `code`     | `"cannot-sum" \| "cannot-combine" \| "merge-order" \| "assumed-sum"` | What was found.                                                    |
| `severity` | `"note" \| "error"`                                                  | A note is recorded and the chart draws. An error is thrown.        |
| `site`     | `string`                                                             | What it is about, as it is written, e.g. `stack({ by: "month" })`. |
| `message`  | `string`                                                             | The whole text, its first line `severity[code] at site`.           |

An error is thrown as an `Error` whose message is the diagnostic's. A note is
`assumed-sum`: a number whose merge is not declared was summed, as GoFish sums
any number. Notes are not printed. `view.diagnostics` holds the latest
layout's notes and is replaced on each re-render. With `strict: true`, a note
is thrown as an error instead.

```text
note[assumed-sum] at stack({ by: "month" })
  `stock` is not in values, so it was assumed to sum along month.
  fix: declare it, as stock: { unit: ... } if it sums, or stock: { unit: ..., merge: { month: Merge.none("overlapping") } } if not
```

A check that runs while the chart is laid out, such as a stack's, throws after
`.render()`'s promise has settled. `toDisplayList` and the other export
terminals reject with it.

## Axes

The `axes` option controls per-axis visibility and titles. It accepts a boolean, a
per-dimension object, or per-dimension title control:

```ts
axes: true                                     // both axes, titles inferred (the chart() default)
axes: false                                    // no axes
axes: { x: true, y: false }                    // x only
axes: { x: { title: "Year" }, y: true }        // custom x title, inferred y title
axes: { x: { title: false }, y: true }         // suppress the inferred x title
axes: { x: { side: "end" } }                   // seat the x-axis on the far edge
axes: { x: { label: { angle: 45 } } }         // rotate x tick/category labels 45°
axes: { x: { label: { angle: [45] } } }       // rotate only the innermost level
axes: { x: { label: { angle: "auto" } } }     // rotate only if labels would collide
axes: { x: { levels: [Calendar.week, Calendar.month] } } // the rows of a time axis
axes: { x: { levels: [false, true] } }         // hide the innermost level
```

`levels` sets each level of the axis, nearest the plot first. See
[chart › Axes](/js/api/core/chart#axes) and [`Calendar`](/js/api/core/calendar).

Each per-axis object also accepts `side: "start" | "end"`. By default a
**continuous/quantitative x-axis renders at the visual bottom** (and a continuous
y-axis at the left), whichever edge that is once the frame's y-orientation is
resolved — so a scatter, a horizontal bar, and a faceted small-multiple all place
their value axis at the bottom without any option. An explicit `side` overrides
that with the literal **frame-relative** seating: `"start"` is the start of the
axis order (the top of a y that reads top-down, the bottom of a continuous y, which
grows upward) and `"end"` is the far edge — e.g.
`{ x: { side: "end" } }` forces the x-axis onto the opposite edge from the default.

### Rotating tick and category labels

Each per-axis object also accepts `label: { angle: number | number[] | "auto" }` — degrees,
**clockwise on screen**, matching Vega-Lite's `labelAngle`. It rotates both
continuous tick labels and ordinal category labels on that axis. This is useful
when category labels would otherwise overlap at small chart sizes:

::: gofish

```js
gf.chart(seafood)
  .flow(gf.spread({ by: "lake", dir: "x" }))
  .mark(gf.rect({ h: "count" }))
  .render(root, {
    w: 300,
    h: 210,
    axes: { x: { label: { angle: 45 } }, y: true },
  });
```

:::

A **plain number** applies to every level of the axis — e.g. a
two-level grouped bar chart's inner (year) and outer (city) category rows both
rotate the same amount. An **array** is per-level instead, by the depths of
[`levels`](/js/api/core/chart#axes), nearest the plot first: `label: { angle: [45] }`
rotates only the innermost level and leaves outer levels unrotated; `[45, 0]` is
the explicit two-level form (same result). An index past the end of the array
means unrotated. A numeric axis is one level, so in a faceted chart its ticks
take the first entry and the facets' labels the next.

A rotated label is anchored at its **hanging point** — the point of the label
nearest the axis line — rather than at its bounding box's middle: `0°` and
`±90°` stay centered on the tick (unchanged from an unrotated label); any other
angle hangs the label from whichever end sits closest to the axis, matching
Vega-Lite's 45° look for a positive (clockwise) angle and matplotlib's
`ha="right"` look for a negative one.

```js
gf.chart(cityYear, { axes: { x: { label: { angle: [45] } } } }) // year rotated, city upright
  .flow(
    gf.spread({ by: "city", dir: "x", spacing: 24 }),
    gf.spread({ by: "year", dir: "x", spacing: 0 })
  )
  .mark(gf.rect({ h: "visitors", fill: "year" }))
  .render(root, { w: 300, h: 210 });
```

#### Choosing the angle automatically

`label: { angle: "auto" }` rotates only when it has to. It applies to the
category labels nearest the plot. GoFish tries 0°, then -45°, then -90°, and
keeps the first angle at which no two labels overlap or come closer than 2px. If no angle works, GoFish hides those
labels instead of drawing them on top of each other, and the rows and title
outside them move in to take their place. The rows outside stay upright, so in
a grouped bar chart the crowded inner row can slant while the outer row, which
has more room, does not. A numeric axis stays upright too: it draws fewer ticks
when their labels would overlap. The check covers the whole chart, so a year
label under one city that runs into a year label under the next city counts as
a collision. It is a [`firstFit`](/js/api/operators/first-fit) choice.

```js
gf.chart(sales, { axes: { x: { label: { angle: "auto" } } } })
  .flow(
    gf.spread({ by: "region", dir: "x", spacing: 24 }),
    gf.spread({ by: "product", dir: "x", spacing: 0 })
  )
  .mark(gf.rect({ h: "sales", fill: "product" }))
  .render(root, { w: 400, h: 210 });
```

At `w: 900` the product names fit upright and stay at 0°. At `w: 400` they
would overlap, so they slant to -45°. At `w: 220` only vertical names clear each
other, so they turn to -90°. At `w: 90` they collide even vertically, so the
product row is hidden; the color legend still names each product. The region
names (North, South, West) stay at 0° at every one of these widths.

A few rules:

- `"auto"` cannot be an entry of a per-level array. To set the outer rows'
  angles too, write the whole array.
- A chart that cannot be laid out again keeps upright labels, with a console
  warning. That is a chart with a node built before the render in it.
- Each axis has its own choice, so `x` and `y` can both be `"auto"`.
- When a category row is hidden and no legend shows its field, GoFish logs a
  console warning, because nothing on the chart names those categories any
  more. That happens when the legend is turned off (`legend: false`), when the
  marks are colored by a different field, or when the color comes from a
  function (`fill: (d) => ...`), which does not tell GoFish which field it
  reads. Coloring by the same field (`fill: "product"`) with the legend on
  keeps the categories named, so there is no warning.
- GoFish lays the chart out once for each angle it tries.

`axes` is most naturally a `chart()` option (e.g.
`gf.chart(data, { axes: true })`); it is also accepted directly on `.render()`, as
the examples below show. On `.render()` it overrides only the outermost chart's
`axes`. A chart nested inside keeps its own (see
[chart › Axes](/js/api/core/chart#axes)). A bare node or a combinator rendered
with no `axes` draws no axes of its own, and each chart inside it draws its own
axes and titles, as it would rendered alone:

```ts
gf.spread({ dir: "y" }, [
  gf.text({ text: "Catch by lake" }),
  gf
    .chart(seafood)
    .flow(gf.spread({ by: "lake", dir: "x" }))
    .mark(gf.rect({ h: "count" })),
]).render(container, { w: 400, h: 300 });
```

### Axes with inferred titles

When `axes: true` (or `{ title }` is omitted), each axis title is inferred from the
field that dimension encodes — `lake` on x, `count` on y here.

::: gofish

```js
gf.chart(seafood)
  .flow(gf.spread({ by: "lake", dir: "x" }))
  .mark(gf.rect({ h: "count" }))
  .render(root, { w: 400, h: 250, axes: true });
```

:::

### Only x-axis visible

::: gofish

```js
gf.chart(seafood)
  .flow(gf.spread({ by: "lake", dir: "x" }))
  .mark(gf.rect({ h: "count" }))
  .render(root, { w: 400, h: 250, axes: { x: true } });
```

:::

### Custom x-axis title, inferred y-axis title

::: gofish

```js
gf.chart(seafood)
  .flow(gf.spread({ by: "lake", dir: "x" }))
  .mark(gf.rect({ h: "count" }))
  .render(root, {
    w: 400,
    h: 250,
    axes: { x: { title: "Sampling Location" }, y: true },
  });
```

:::

### Suppress the inferred title on the x-axis

::: gofish

```js
gf.chart(seafood)
  .flow(gf.spread({ by: "lake", dir: "x" }))
  .mark(gf.rect({ h: "count" }))
  .render(root, {
    w: 400,
    h: 250,
    axes: { x: { title: false }, y: true },
  });
```

:::
