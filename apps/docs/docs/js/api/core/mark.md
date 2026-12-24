# mark

Sets the visual mark used to render each data group.

## Signature

```ts
.mark(mark)
```

## Parameters

| Parameter | Type                                       | Description                                                                                                             |
| --------- | ------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------- |
| `mark`    | `Mark` \| `ChartBuilder` \| `LayerBuilder` | A mark (e.g. `rect()`, `line()`, `ribbon()`), or a nested `chart(...)` or `chart(...).layer(...)` chain drawn per group |

## Example

```ts
chart(data)
  .flow(spread({ by: "category", dir: "x" }))
  .mark(rect({ h: "value" }));
```

## Function as a mark

A mark can be a function of the group's rows, called once per group, which
returns a mark or a chart. The rows are read-only. To sort them, copy the list
(`[...rows].sort(...)`), and to change a row, copy the row (`{ ...row }`):

```ts
chart(seafood)
  .flow(spread({ by: "lake", dir: "x" }))
  .mark((rows) => {
    const largest = [...rows].sort((a, b) => b.count - a.count)[0];
    return rect({ h: "count", fill: "species" })([largest]);
  });
```

## Nested chart as a mark

A mark can be a whole nested `chart(...)` — one sub-chart drawn per group (a pie
glyph per scatter point, a small multiple per facet). Leave the nested chart's
**data off** and it inherits the incoming partition (the group's rows), so you
don't thread the data through a callback:

```ts
chart(catchLocationsArray)
  .flow(scatter({ by: "lake", x: "x", y: "y" }))
  .mark(
    chart({ coord: Coord.clock() }) // no data → inherits this lake's partition
      .flow(
        stack({
          by: "species",
          dir: "x",
          h: 20,
          size: field("count").normalize(),
        })
      )
      .mark(rect({ fill: "species" }))
  );
```

`chart()` / `chart(options)` with no data is an **empty scope**: as a `.mark(...)`
it binds the incoming group, and inside [`.layer(...)`](/js/api/core/layer) it
binds the previous tier's marks. (The older `.mark((data) => chart(data, ...))`
callback still works and is equivalent.)

The same binding applies to an empty-scope `chart()` used as a child of the
[`layer([...])`](/js/api/operators/layer) combinator, so a per-group overlay
(e.g. bars plus an area that selects them) can be a mark without a callback:

```ts
chart(barley)
  .flow(spread({ by: "variety", dir: "x" }))
  .mark(
    layer([
      chart() // inherits this variety's rows
        .flow(spread({ by: "year", dir: "x" }), stack({ by: "site", dir: "y" }))
        .mark(rect({ h: "yield", fill: "site" }).name("bars")),
      chart(selectAll("bars")) // scoped to this variety's layer
        .flow(group({ by: "site" }))
        .mark(ribbon({ opacity: 0.7 })),
    ])
  );
```

A `.layer(...)` chain sits where a chart does (#1181). Leave its first tier's
data off and that tier binds the incoming group; each later tier sees the
previous tier's marks, as it does at the root. Here each store draws its own
small line chart, dots with a line over them:

```ts
chart(sales)
  .flow(spread({ by: "store", dir: "x", spacing: 32 }))
  .mark(
    chart({ axes: false }) // inherits this store's rows
      .flow(scatter({ by: "quarter", x: "quarter", y: "sales" }))
      .mark(circle({ r: 4, fill: "#08519c" }))
      .layer(line({ stroke: "#6baed6", strokeWidth: 2 })) // connects this store's dots
  );
```

A chain may also be a child of a combinator, such as `layer([...])`.

Marks can also call `.name("layerName")` to register their output nodes for later use with [`ref` / `selectAll`](/js/api/selection/ref):

```ts
.mark(rect({ h: "value" }).name("bars"))
```

## Mark modifiers {#modifiers}

Marks support a few chainable modifiers:

```ts
rect({ h: "count" }).name("bars").label("count").translate({ y: 8 });
```

Calling `.label()` more than once appends rather than overwrites — each call
adds its own label (e.g. a value centered inside a bar plus a category name
above it), and all of them round-trip through the IR as an array. See the
[labels guide](/js/guides/labels#multiple-labels-per-mark) for the full
options list, including `font`. A label's
`placement` may also be a value of the [`Placement`](/js/api/placement) family, which
reads the mark's outline and keeps the labels of one call off the marks, off
each other, and off the nodes in `avoiding`; `halo` and `background` draw an
outline or a box behind the text. See
[How to place labels](/js/api/howto/label-placement).

### `.zOrder(value)` — paint order {#zorder}

`.zOrder(value)` sets the mark's paint-order hint: higher values paint **later**
(on top). `value` is either a constant or a **callback** resolved per-instance
against the datum the mark is bound to, so paint order can be data-driven without
splitting the mark into separately-named layers:

```ts
// Constant: raise this whole mark above its siblings.
rect({ h: "count" }).zOrder(1);

// Data-driven: raise the emphasized category over the rest. `d` is the bag the
// mark is bound to, so read the field with `project` (see ref / selection).
const isEmphasized = (site: unknown) =>
  site === "Morris" || site === "Grand Rapids";

ribbon({ opacity: 0.7 }).zOrder((d) =>
  isEmphasized(project(d, "site")) ? 1 : 0
);
```

Within a layer, children are painted in `(zOrder, document order)` order, so a
higher `zOrder` lifts a mark in front of its lower siblings. The constant form
round-trips through the [IR](/internals/python/bridge); a callback can't be
serialized, so it is applied at render time and omitted from the emitted IR (the
same as a function [`.label`](#modifiers) accessor).

### `.hidden(value?)` — laid out, not drawn {#hidden}

`.hidden()` lays the mark out and draws nothing. A hidden mark still feeds
scales, axes and legends, can be read by [`ref` / `selectAll`](/js/api/selection/ref),
and takes no pointer events. `value` is a boolean (default `true`) or a
callback resolved per instance against the datum the mark is bound to:

```ts
// A guide shape other marks are placed against.
ribbon({ h: "pdf" }).name("density").hidden();

// Data-driven: draw only the emphasized categories.
rect({ h: "count" }).hidden((d) => project(d, "lake") !== "Lake Michigan");
```

An ancestor's `.hidden()` wins over a descendant's `.hidden(false)`. A
[region compositing](/js/api/operators/region-compositing) operator reads a
hidden child's region and draws none of its paint. `chart(...)` and
`layer([...])` take `.hidden()` too.

### `.tooltip(fields?)` — a box on hover {#tooltip}

`.tooltip()` shows a box that describes the mark under the pointer: every
field with one value on the mark, or `fields`, in order. See
[tooltip](/js/api/core/tooltip).

```ts
rect({ w: "share" }).tooltip(["path", "n", "share"]);
```

### `.translate({ x?, y? })` — pixel offset

`.translate({ x?, y? })` applies a structural pixel translation around the
produced mark. It is different from passing `x` or `y` to the mark itself:
mark options are data/geometry channels, while `.translate()` is an outer
offset. This is useful when a mark or operator already uses `x`/`y` for its own
placement semantics and you still need a fixed visual shift.

Operators returned by `.flow(...)` factories also support `.translate()`:

```ts
chart(data)
  .flow(scatter({ by: "lake", x: "lake" }).translate({ y: 50 }))
  .mark(rect({ w: 0.1, h: "count" }));
```

### `.anchors({ ... })` — named sets of anchors {#anchors}

`.anchors(sets)` hangs named sets of anchors, hidden marks, off a mark, for
connectors to end on. Each key is a set's name, and its value is an
[`anchor({ at, size?, alignment? })`](/js/api/core/flow#anchor), or a
`flow(...).anchor(...)` over the mark's own rows for several anchors. Each set is laid out along the mark's edge `at`, as
[`attach`](/js/api/operators/attach) does, and changes nothing about the mark.
[`selectAll(name).in`](/js/api/selection/ref#paths) reads the set `in` of every
mark with that name.

```ts
rect({ w: 12, h: "value" }).anchors({
  in: flow(
    join(links, { on: { name: "target" } }),
    stack({ by: "id", dir: "y" })
  ).anchor({ at: "x-start", size: "value" }),
  out: flow(
    join(links, { on: { name: "source" } }),
    stack({ by: "id", dir: "y" })
  ).anchor({ at: "x-end", size: "value" }),
});
```

It is short for one [`attach`](/js/api/operators/attach) per set, each around
the one before, of the mark so far and the set's
`flow.mark(blank({ h: size }).name(createName(key)))` (`w` on a y edge),
sealed as a component. The seal changes no drawing. The sets' names are local to the mark, so two charts with the same set names
do not see each other's anchors. A name set on the mark before `.anchors` is
local too; chain `.name()` after it to name the result.

### `.label()` on operators {#operator-label}

Every dual-mode operator (`spread`, `stack`, `group`, `scatter`, `table`,
`tile` — anything with an operator (traversal) form inside `.flow(...)`)
also accepts `.label(accessor, options?)`, with the same signature as a
mark's `.label()` (see the [labels guide](/js/guides/labels)). Chaining it on
the operator instead of the mark labels the **group**, not each individual
mark instance:

```ts
chart(data)
  .flow(
    stack({ by: "class", dir: "y" }).label("class", { placement: "center" })
  )
  .mark(rect({ h: "count" }));
```

At execution time, every node a split leaf (one group's rows) produces gets
stamped with that leaf's own subdata, and the accessor resolves one of three
ways:

- **A bare field name** (`"class"` above) must be constant across every row
  in the group — true by construction for a `by` field, since every row in
  the group shares that value. If it isn't actually constant, this is a
  spec error and `.label()` throws loudly rather than silently reading one
  row's value:

  ```
  [gofish] .label("count"): field is not constant within the group; use an
  aggregate like field("count").mean()
  ```

- **A `field(...)` aggregate** (`field("count").sum()` / `.mean()` /
  `.median()` / `.count()` / `.distinct()`) folds the group's rows to one value — use this
  for a group total or mean, e.g. `.label(field("count").sum())` to label a
  stacked segment with its total row count.
- **A function accessor** receives the **whole group** (an array of rows),
  so it can compute any custom aggregate label (e.g. `(rows) => rows.length`).
  The rows are read-only.

This replaces the older pattern of manually stamping `node.datum` before
calling `node.label(...)` on an already-resolved chart (see the "Label on
Spread" story for the equivalent hand-rolled version). As with mark-level
`.label`, a string or `field(...)` accessor round-trips through the
[IR](/internals/python/bridge); a function accessor does not, and is dropped
with a console warning.

`.label()` and `.translate()` chain in either order:

```ts
stack({ by: "class", dir: "y" }).translate({ y: 8 }).label("class");
stack({ by: "class", dir: "y" }).label("class").translate({ y: 8 });
```

### `.name()` on operators {#operator-name}

The same dual-mode operators accept `.name(layerName)`, with the same argument
as a mark's `.name()`: a string, or a `createName` token. Each node a split
leaf produces is filed under the name, so
[`selectAll(name)`](/js/api/selection/ref) yields one ref per group, and
`ref.datum` is that group's rows:

```ts
chart(seafood)
  .flow(spread({ by: "lake", dir: "x" }).name("lakes"))
  .mark(rect({ h: "count" }))
  .layer(chart(selectAll("lakes")).mark(/* one mark per lake */));
```

The name follows a mark name's scoping rules, and a node can carry both: a
named mark that is also a named operator's group is filed under each name. A
string name round-trips through the [IR](/internals/python/bridge). `.name()`,
`.label()` and `.translate()` chain in any order.
