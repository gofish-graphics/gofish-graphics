---
title: The Mark Factory
section: Frontend
order: 20
status: draft
covers:
  - packages/gofish-graphics/src/ast/withGoFish.ts
  - packages/gofish-graphics/src/ast/channels.ts
  - packages/gofish-graphics/src/ast/columns.ts
  - packages/gofish-graphics/src/ast/marks/rowMarks.ts
  - packages/gofish-graphics/src/ast/marks/chart.ts
  - packages/gofish-graphics/src/ast/marks/markResult.ts
  - packages/gofish-graphics/src/ast/constraints/relationalPaint.ts
  - packages/gofish-graphics/src/ast/tooltip/tooltip.ts
  - packages/gofish-graphics/src/ast/tooltip/request.ts
  - packages/gofish-graphics/src/ast/tooltip/content.ts
  - packages/gofish-graphics/src/ast/tooltip/place.ts
---

# `createMark`: turning a shape into a frontend mark

`createMark` is the factory that wraps a low-level shape function (`Rect`,
`Ellipse`, `Petal`, `Text`, `Image`) and produces the frontend mark (`rect`,
`ellipse`, `petal`, `text`, `image`) used inside `chart(...).mark(...)`.

It lives at `src/ast/withGoFish.ts:419`.

The design is inspired by Krist Wongsuphasawat's **Encodable** ("Encodable:
Configurable Grammar for Visualization Components", IEEE VIS 2020 —
[arxiv:2009.00722](https://arxiv.org/abs/2009.00722)), which factors a
visualization component's grammar into per-component channel declarations
plus a parser that turns user-supplied encoding specs into rendering
parameters. `createMark` is the same idea adapted to GoFish's shape +
node-tree model (see "Prior art" at the bottom of this doc).

This file explains what `createMark` does, why it exists, and how to add a new
mark by calling it.

## What it does

A low-level shape takes plain pixel-space numbers:

```ts
Rect({ w: 50, h: 100, fill: "tomato" });
```

A frontend mark takes _data-aware_ inputs — either a plain value, or a field name to
pull from the data:

```ts
rect({ w: 50, h: "value", fill: "category" });
//        ^^         ^^^^^^^         ^^^^^^^^^^
//        literal    sum the         look up category
//                   "value" field   in the color palette
```

`createMark` is the bridge. You give it the low-level shape and a per-prop
**channel annotation** describing how that prop encodes data; it returns a
function that performs the encoding at render time and forwards the resulting
shape props to the underlying low-level builder.

## Anatomy of a `createMark` call

From `src/ast/shapes/rect.tsx:631`:

```ts
export const rect = createMark(Rect, {
  w: "size",
  h: "size",
  fill: "color",
  stroke: "color",
});
```

Two arguments:

1. **The low-level shape function** (`Rect`). Takes `ShapeProps`, returns a
   `GoFishNode`. This is the thing that actually allocates layout and renders.
2. **Channel annotations** (`{ w: "size", h: "size", fill: "color", ... }`).
   A partial map from prop name → channel type. Props not in this map pass
   through unchanged.

The factory's signature (`withGoFish.ts:419`):

```ts
function createMark<ShapeProps, C extends ChannelAnnotations<ShapeProps>>(
  shapeFn: (opts: ShapeProps) => GoFishNode,
  channels: C
): <T>(opts: DeriveMarkProps<ShapeProps, C, T>) => NameableMark<T | T[] | ...>;
```

## Channel types

Two are wired up today, both defined at `src/ast/channels.ts`:

| channel   | accepts                                 | does                                                                 |
| --------- | --------------------------------------- | -------------------------------------------------------------------- |
| `"size"`  | `number \| (keyof T & string) \| Value` | string → `inferSize` (sums field across data); number → pass-through |
| `"color"` | `string \| (keyof T & string) \| Value` | string → `inferColor` (color palette lookup if field, else literal)  |

If your prop should be a position offset (mean rather than sum), see the
`inferPos` helper — `createOperator` uses it via channel annotations of its
own; `createMark` could grow a `"pos"` channel the same way if a future shape
needs one.

`inferSize` and `inferPos` are two instantiations of one numeric-inference
factory, `inferNumeric(agg)` — they differ only in the aggregation
(`sumIn` vs `meanOf`, `fieldExpr.ts`), which `agg` holds with whether it sums
and the channel's name for errors. Before it folds, a channel given a column
name alone over a value of a table with keys draws the value's merges
(`combineRows`, see [Underlying
Space](/internals/core/underlying-space)), and a sum of several rows of an
undeclared column, or of values a map computed, reports the note
`assumed-sum`. Both name the channel by
its site, `rect({ h: "price" })` (`channelSite`), which `CHANNEL_INFER`
takes as a fourth argument. `buildCreatedMark` runs the channels in a
`collectNotes` scope and keeps the notes on the node it builds
(`GoFishNode.notes`). `agg` also gets the column's
quantity, so `inferSize`'s sum checks that the column's unit can be summed
(`sumIn`, #1197). When a pipeline op already folded the rows
(`evalFieldValues` reports it as `folded`), the channel takes the op's value
and applies no aggregation of its own. Both skip a missing value (null or undefined,
`isMissing`, the rule `dropNulls` and the schema's classes use; NaN is a
number). A mean divides by how many values there are, and over none it is
undefined. A sum over no rows is 0, and over rows whose values are all
missing it is undefined, as in SQL. An aggregation with no value makes the
channel undefined, so a position read off a group with no rows has no
value. A pipeline's fold with no value (`field(x).mean()` over no rows) is
the singleton `[undefined]`, which the channel takes as it is, so a size
read as a mean of no rows has no value either, while a size read as a sum of no rows is 0. A `count`
counts rows, missing values included. Both take an optional third argument, the accessor's
resolved column (`ColumnInfo`, from `resolveColumn(data, accessor)`): its
`Quantity` and the column type its data was `typed` with. A string/`field()` accessor's
produced value is tagged with its quantity so the underlying-space
layer can unify units and title axes (see
[Underlying Space](/internals/core/underlying-space)). When the caller doesn't
pass a column (e.g. `createMark`'s size channel), the inferer resolves it
locally from `data`. The quantity comes from `resolveColumn`: named by the
column's declared quantity (`HasQuantity`), else by the column, in the
column's declared unit (`HasUnit`, or an instant for a time column), else in
an unknown unit.
`createOperator` hoists `resolveColumn` to once per channel and passes the
result down, since the accessor and what the data carries are loop-invariant
across split entries. A value read from a column with a type also records
that type (`DatumValueImpl.fieldType`) and the field it read, so a position
over a `Unit.time()` column builds a space on that column's calendar (see
[Underlying Space](/internals/core/underlying-space#column-types-typed-data)).

Inference is synchronous. A Python lambda reaches JS as an accessor with a
batch form (`RESOLVE_ROWS`), and it is resolved over the mark's rows before
inference: `resolveChannelAccessors` (`channels.ts`) calls each one once with
all the rows and hands inference a synchronous accessor that reads each row's
value back. It also walks a `dims` bag, so a nested accessor is resolved the
same way. With no Python accessor in any channel it returns the options as
they are, without awaiting. The operator factory uses the same helper before
its own channel inference. A JS `async (d) => ...` accessor is not
supported.

A prop that does not appear in the annotations map (e.g. `Rect.cornerRadius`)
is passed through to `shapeFn` exactly as the user wrote it.

A built-in mark's annotations map is generated from its descriptor in
gofish-ir: `markChannels.generated.ts` (`MARK_CHANNELS`, written by
`pnpm --filter gofish-graphics gen`, checked for freshness in CI) lists each
field that can hold a channel (`carriesChannel`) with its inference kind
(`ch.size`, `ch.area`, `ch.pos`, `ch.color`, `ch.raw`, or `dims` for a `dims` bag), and
the mark passes it to `createMark`. It is generated as a literal, not built at
run time, so `DeriveMarkProps` still types each key. The Python factories wrap
a callable as an accessor at exactly the same fields, so a Python lambda works
exactly where a JS per-datum accessor does.

A shape function may also work on the inferred values before it builds the
node. `circle` (in `chart.ts`) is `createMark` over `Ellipse` with
`aspectRatio: 1`. Its `r`, `w`, and `h` are all size channels, and the body
turns whichever one was given into the ellipse's diameter. For `r` it doubles
the inferred value, keeping its measure (`value(2 * v, measure)`), so the
diameter is `2r` for a number, a field, and an accessor alike. A data `w` or
`h` stays on its own axis, and the aspect lock derives the other.

## What happens at render time

Walking `withGoFish.ts:431-477`:

1. **Read the input.** A mark is called as `(d, key)`, and `d` is always a
   list of rows: every operator split hands each mark a group (with no `by`,
   the one-row list `[row]`), a chart hands its data (a `ref` or `selectAll`
   resolves to a list of refs), a combinator child gets the combinator's own
   list, which is `[]` at the root, and a mark called directly is called on a
   list (`rect({...})([box])`, so the rect's datum is `[box]`). Nothing
   inspects the input's shape; the `infer*` helpers all read it as the list
   it is.
   Before that, the options are checked for lengths (`checkLengths` in
   `ast/length.ts`): a `percent(n)` or `fr(k)` is allowed only in a field
   whose descriptor type names `t.ref("Length")` (a box's `w`/`h`, a rect's
   `inset`); a length anywhere else throws rather than being dropped. A
   length passes the channels through unchanged (`inferNumeric`), and the
   shape keeps it as the size in its own box, which it gives its node
   (`elaborateOwnDims` in `ast/dims.ts`; `GoFishNode.ownDims`), where the
   node reads it once it is in its tree (`GoFishNode.lengthOn`).
2. **Apply each channel.** For each prop in the user's `markOpts`:
   - `Value`-wrapped (`v(...)`) → each kind's inference reads it
     (`CHANNEL_INFER`): every kind passes it through unchanged, except an
     area, which roots it, since `datum(9)` given to an area is an area of 9.
     An entry-flagged size passes it through as well.
   - **No value means not drawn**, for every data channel, in one place: a
     mark given a channel whose value it reads from its rows (a size, a
     position, a color, a text) that has no value over them (the mean of no
     rows, a field of no first row) is **not drawn**. The factory makes its
     whole subtree emit nothing (`INTERNAL_emitNothing`, over
     `breadthFirst`), and it keeps its place in the layout, so a heatmap's
     empty day is a blank square in its slot and a bar whose height is the
     mean of no rows leaves its slot empty. This is Vega-Lite's default
     (`invalid: "filter"`). A sum or a count of no rows is 0, a value, so it
     draws. Whether a channel has no value is one rule per kind,
     `hasNoValue` in `channels.ts`: a channel of one value has none when it
     is undefined, and a `dims` bag has none when any slot it was given has
     none, since each slot is a channel of its own, so
     `rect({ dims: { x: field("v").mean() } })` is not drawn where
     `rect({ x: field("v").mean() })` is not. A scatter follows the same rule for a child whose placement has
     no value, with the one difference the domain forces: that child has no
     place to keep, so the scatter leaves it out of the layout too
     (`placedChildren` in `scatter.tsx`).
   - `"size"` channel → `inferSize(markValue, data)`. If `markValue` is a
     string, sum that field across `data`; if a number, use as-is.
   - `"area"` channel → `sqrtArea(inferAreaSum(markValue, data))` (#972): sum as a size
     does, since areas add up, then hand the mark the square root of the
     sum, the side of the square of that area. A number is square pixels,
     so its root is pixels. A data value of quantity `q` roots to a length in
     the unit `√q` (`sqrtQuantity` in `measure.ts`), which never unifies with
     `q` itself. The square root is the channel's, not the mark's: the mark
     lays the length out as any data size, scaled by a σ it is linear in, so
     every σ the layout solves keeps the area proportional to the value.
     `circle({ area })` takes the diameter of the disc of that area, `2/√π`
     times the side.
   - `"color"` channel → `inferColor(markValue, data)`. If the string matches
     a field in the first datum, wrap it as a `Value` so the color scale
     picks it up; otherwise treat the string as a literal color. A value
     read from a named field (a field-name string or `field(...)`) records
     that field as its provenance, `DatumValueImpl.field`, so the color
     scale knows which field it maps; a function accessor records none. A
     `field(...)` with an aggregate (`field("a").count()`) is the
     exception: it folds all of `data` (`evalFieldValues`), as a size
     channel does, with the column's quantity, so a `.sum()` checks that
     the column adds up, and records no field, because the value is the
     fold's.
     A fold with no value (the mean of no rows) gives no color. A text
     (`"raw"`) channel folds the same way, and `DeriveMarkProps` types
     both kinds to accept a `FieldExpr`, as it does a size. It
     also records the field's type from the data's column types
     (`DatumValueImpl.fieldType`), read off `data`, so a color scale over an
     ordered column lists its domain in that order. (A `derive` types its
     result with `applySchema`, like chart data: a column keeps its input's
     type while its values still fit it, and a function that returns
     `typed` rows overrides that, so the types reach the mark. A unit's values fit it
     when they are numbers or distributions as data, so the column that
     `derive(kde("x"))` fills with a distribution keeps `x`'s name and unit.
     `kde` is a function of rows, in `chart.ts` beside `normalize` and
     `repeat`. A `filter` carries its input's types over as they are.)
     A color channel's value may instead be a pattern
     (`fill: Pattern.lines({ color: "sex" })`, `isPatternChannel` in
     `paint.ts`). It is built here, over the same rows: `resolvePattern`
     (`patternUnits.ts`) turns a named member into the `Pattern.repeat` it
     means and resolves the unit with `resolveMarkResult`, so a field name in
     the unit reads this mark's rows. The result is a `ResolvedPattern`, which
     `inferColor` passes through (it returns a `PaintValue`); the shape hands
     its `fill` and `stroke` to its node as `paints`, the patterns among them
     become the node's `patterns`, and layout lays out their units later (see
     [Rendering: Pattern paints](/internals/core/rendering#pattern-paints)).
   - `"dims"` channel → the axis-name-keyed `dims` option
     (`rect({ dims: { theta: { size: "count" } } })`). Each slot is its own
     channel, and its kind comes from its structure, not its name: `size` is
     a `"size"` channel, and a bare value or `min`/`center`/`max` is a
     `"pos"` channel (`mapAxisDims` in `dims.ts`; `axisSlotKind` in
     `channels.ts`). A `Value` in a slot passes through, as it does at the top
     level. The kind does not depend on which axis the name means, so it can
     run here, before the [axis-name
     pass](/internals/layout/passes#pass-5-5-axis-name-resolution) knows the
     enclosing coord and writes the slots onto the mark's dims. So
     `dims: { r: { size: "count" } }` aggregates exactly like `h: "count"`.
   - Anything else → pass through.
3. **Call the low-level shape.** The encoded shape props go into `shapeFn`,
   producing the `GoFishNode`. A component body (the no-`channels` form) may
   instead return a mark, such as `layer([...])` or `spread(opts, [...])`, or
   a chart builder. That result goes through `resolveMarkResult`, the same
   path a combinator uses for each child, with a fresh name context because the
   component is a naming boundary (a root `LayerContext` that keeps the
   chart's registrar). The body, like the channel functions, is called in the
   registrar scope of the mark's context (`withRegistrar`, see
   [Reactivity](/internals/frontend/reactivity)). So a component is written with the same
   lowercase operators as a chart, and there is no separate node-level
   spelling to reach for. An expand mark's array of slice nodes passes through
   unchanged, each slice stamped with its own one-row group `[row]`, tagged
   with the column types like a split leaf.
4. **Tag the node** with `datum = d` so downstream coordinators (label
   placement, `selectAll` projections) can find its row. The factory does not
   name the node after its data key: the key is data, and a name made from it
   could clash with a name the user wrote (see
   [Name Resolution & Scoping](/internals/core/names-and-scoping)). The same
   step makes the node a scope root and a component, where string-name lookup
   stops. It is one helper, `sealComponent`, which the deserializer also calls
   for a Python `@mark` component, so both build the same node.

### `live()` channels

A `color` or `raw` channel value may be a `live(...)` reactive callback (the
[reactivity layer](/internals/frontend/reactivity)); `channels.ts` widens those
two channel unions to accept a `LiveValue`. One helper does the split for every
mark factory — `splitLiveChannels(opts, datum)` in `interaction/live.ts` — and it
does two things: it evaluates each live callback **once, untracked and under the
`inLiveEval` flag**, to get the resolve-time value the pipeline measures and
infers scales with (so its input reads wire event dispatch but do _not_ become
pipeline dependencies), and it hands back the raw callbacks to stamp on the
produced node as `__gfLive[channel]`. Lowering (`_node.ts`) later bakes each
callback, bound to the node's datum, into the paint-time side table so paint
re-evaluates it reactively.

The split has one implementation and two callers: `createMark`'s channel loop,
and `createRelationalMark` — which needs the two halves separately (which
channels are live is known at construction, before any datum exists), so the
helper is composed from `liveChannelsOf` and `withLiveStatics`. `withLiveStatics` is also where the `LiveValue` arm leaves the
TYPE: it returns `StripLive<O>`, which is why `line`/`ribbon`'s `produce` reads
`o.fill` and `o.opacity` straight through instead of casting each channel back.

### What an operator accepts as a child

The other half of `withGoFish.ts` is `createNodeOperator` /
`createNodeOperatorSequential`, which every low-level operator (`layer`,
`spreadX`, `Frame`, …) is built from, and `reifyChildren`, which
`createNodeOperator` and `combinator` (`marks/chart.ts`) share. `combinator`
makes the mark a user writes from a function of the built children: `position`,
`offset`, `arrow` and the combinator form of a relational mark. They
flatten the children array, await its promises, and then reify each child into a `GoFishAST`, through one `reifyChild`
shared by both loops: every child goes to `resolveMarkResult`
(`marks/markResult.ts`), the single place that knows all the shapes. Five get in:

- an already-built node (or a `GoFishRef`) — used as is;
- a **mark** (a function) — invoked with the rows it is given, `NO_ROWS` (the
  empty list a root gets) by default (a node built from it has no datum,
  unlike an empty group a filter left), which is how a bare
  `rect({ … })` becomes a node inside `spreadX([...])`, and how a control mark
  (`slider(...)`) is rebuilt on every resolve;
- a **thunk** (sequential form only) — called, then reified again;
- a **chart builder** — `chart(...).mark(...)`, with or without `.layer(...)` tiers
  — resolved through its own `resolve()`. A `LayerBuilder` must go through its
  own, not the root tier's: that is where a root `coord` is hoisted around every
  tier, so resolving the tiers by hand would drop the shared projection;
- a **`.relate()` operand** (a `RelateOperand`, a child of a drawing clause such
  as `arrow(opts, [a, b])`) — becomes a string `ref` of the name it carries,
  which resolves from the layer whose `.relate()` bound it (see
  [Name Resolution & Scoping](/internals/core/names-and-scoping)).

`markResult.ts` imports neither `chartBuilder` nor `createOperator`, so
`withGoFish`, `createOperator` and `chartBuilder` all use the one
`resolveMarkResult` rather than each keeping a local builder-child dispatch,
and the dependency between the two builder modules runs one way:
`chartBuilder` imports `createOperator` (for `nameableMark`), never the
reverse. `resolveMarkResult` knows a builder by the methods it calls,
`inScope` and `withLayerContext`, not by its class, which is what lets it sit
below `chartBuilder`.

The builder case is the reverse direction of `.layer(node)`, which has always
accepted low-level nodes: a chart composes inside an operator (`spreadY([map,
controls])`) exactly as a node composes inside a chart.

`resolveMarkResult` also resolves every mark position, against the rows of
the partition it sits in: a chart's `.mark(...)` (through the operators of
its flow, which hand their mark to it), each child of a combinator (`spread`,
`stack`, `layer`, the compositing operators), and a mark tier of a
`.layer(...)` chain. It takes the rows and the key beside the child. A mark
function is called with them, and what it returns is resolved as a root,
with `NO_ROWS`. A builder is bound to the rows when its own rows are the
enclosing scope's, by one method on the builders' shared base
`RenderableBuilder`: `inScope(rows)` binds the rows when
`usesPreviousLayerMarks()` is true (an empty `chart()`, or a `.layer(...)`
chain whose first tier is one, #1181) and is the builder itself otherwise.
A `.layer(...)` chain binds an empty-scope tier differently, with
`withData(marks)`, since what it binds is the previous tier's marks, not
rows. The two differ only for a relational mark placed directly in the
empty scope's `.mark(...)`: over rows it fuses, over marks it connects them
(see Blank-fusion below). So
`.mark(chart())` stores the chart itself as the chart's mark, and an empty
`chart()` binds its partition's rows the same way as a `spread([...])` child,
a `layer([...])` child or the mark of a flow, and a chain sits in each of
them by the same rule as a chart.

### One node for many rows

`chart(rows).flow(scatter({ x, y })).mark(circle({ r }))` draws the circle
once per row, and nothing in it asks for the circles one by one. So the
circle is one node that holds every row (`GoFishNode.rowCount`), instead of
a node per row that every pass visits and the solver places (#1009). It is
the same mark by the same rules, and a spec does not say which it is.

A shape that can hold rows is written once, over rows, and a mark of one row
is the case where there is one. `createMark(Ellipse, channels, "ellipse", { overRows: true })` says that the shape is written that way. Its channels may
then be **columns** (`columns.ts`): a `DataColumn` is a data value of one
quantity whose numbers are a `Float64Array`, and a `CodeColumn` holds
anything else, a color above all, as an integer code per row and the list of
the distinct values, in the order they first appear. The shape reads a
channel with `at(value, row)`, and what it declares once for the whole mark
(its type, its paints) with `rangeOf` and `valuesInOrder`. A value that is
the same in every row is not a column, and `at` gives it back as it is, so
the body does not ask which it has. `circle`, `ellipse`, `rect`, `blank` and
`text` hold rows.

`createMark` reads each row's channels with the rules above, over the group the
row's mark is drawn for (one row of the data, or several under a `scatter` with
a `by`). `inferOver` (`channels.ts`) reads a column, or a function of a row,
over every group in one pass, so no group's list is made for it. An expression
with steps is read a group at a time. Either way the result is a `PerGroup`
(what each group gave, and how that is made a value), and `channelOver` makes
it a column. The operator's own positions are read the same way. Where there
is a node per group after all, its layout function is given the values as
lists. The
operator gives the node its positions as a column on each axis, the centers
in `ownDims`. So a circle with rows under a scatter is `circle({ cx, cy, r
})` with columns: its own data places it, and the scatter's layer has one
child and no constraint.

The passes read the node like this:

- Its **type** covers the rows' values, and its **claim** is the envelope of
  the rows' claims (`centeredExtent` in `extent.ts`). A size in data reaches
  half of itself on each side of the row's datum, whether it is a glyph's or
  a length of the axis.
- A **text** is as big as its glyphs, which no option states, so the shape tells
  the node the measured box of each row (`GoFishNode.measuredBox`). The claim is
  then the hull of the rows' boxes, each centered at its datum, in pixels. Each
  distinct text is measured once. The texts need one font: when the font is read
  from a column, there is a node per row.
- **Layout** runs the shape's `layout` once per row and keeps the boxes in
  one array. The node's box is the box around them, and `rowDims(row)` is
  one row's. On an axis with no scale every row sits at the origin, where the
  solver puts a node per row (it reads a data position at σ 0).
- **Lowering** makes one item that holds the rows' boxes and styles as numbers
  (see [Items held as numbers](/internals/core/rendering#items-held-as-numbers)),
  or runs `lower` once per row where a row needs an item of its own. Either way each
  row has its own datum (`rowDatum`) and an id, the node's `uid` and the row
  (`rowId`; `drawerOf` reads both back off it). A coordinate space that
  leaves out what lies past its frame, or behind its surface, leaves out rows.
- A row that some channel has **no value** in draws nothing
  (`INTERNAL_emitNothing`, given the row), and a connector still goes
  through its place. In a `DataColumn` such a row is NaN, and `at` reads it as
  undefined. If the size is what is missing, the row does what a mark with no
  size does. It claims nothing, and layout gives it the room of the whole plot,
  centered on its datum. Where that room has no size (a coordinate space with no
  `w` or `h`), the row has no place, and the node's box leaves it out.
- A **connector** goes through one point per row of each operand, so a line
  over ten thousand rows has one operand.

The rows and their columns are one object, `HeldRows` (`marks/rowMarks.ts`), which
the node is given. The rows are the operator's `Split`, so a row's datum, a list,
is made when a hit, a tooltip or a function asks for it, and is the same list
each time. In a live chart it outlives the node: a re-run that has the same
rows and the same channels gives the new node the same object, and with it the last
run's boxes and display item ([What a re-run
keeps](/internals/frontend/reactivity#what-a-re-run-keeps)).

`oneMark` in `marks/rowMarks.ts` decides whether the mark is one node, when
an operator that can place rows (`OperatorConfig.placesRows`, which only
`scatter` has) meets a mark that can hold them. Its comment lists every case
that needs a node per row, with the reason: a `.transition()`, a
`.translate()` or a `.cut()`, a scatter with `overlap` or a span, a position
on one axis or at a category, a size that is a share of a room, and so on. In each of them it
returns why (`needsNodes`), and the operator builds a node per row. A mark
is also a node per row where something further out matches marks one by one:
a `time.sequence`, or a `.transition()` on what the mark is part of
(`LayerContext.oneByOne`, which the operator or the modifier sets on the
scope it builds its marks in).

Everything else that reads marks reads a **mark**, not a node: a node, and
which of its rows (`MarkAt` in `_ref.tsx`; `marksOf(node)` lists them). So a
modifier can have a second form, `ModifierConfig.applyRows`, which is given
the one node and the data of every row. `modifiedLeaf` puts it on the mark's
record over rows, so the modified mark holds rows too:

- `.name()` files the one node, and a selection has one ref per row (see [Name
  Resolution](/internals/core/names-and-scoping)).
- `.zOrder()` with a callback gives each row a place among the node's rows,
  and `.hidden()` with one hides rows. A constant sets the node.
- `.tooltip()` in a static drawing gives each row a `title`. In a live chart it
  records one request for the node, whose rows, keys and content are made
  for a row when they are read.
- `.label()` keeps one label spec on the node, and the label pass makes one label
  node that holds a label for each row (see
  [Labels](/internals/frontend/labels#one-label-node-for-many-rows)).

A modifier with no such form gives the mark no record over rows, so the mark is
a node per row.

## `.name()`, `.label()`, `.zOrder()`, and `.translate()`

`createMark` returns a `NameableMark`, which is the base mark plus chainable
methods:

- `mark.name("layerName")` — registers each produced node into the chart's
  layer context so `selectAll("layerName")` can pull the array of refs (or
  `ref("layerName")` the one-ref list, when the layer holds exactly one: being
  singular is a check on the match count, not a different data shape). It also
  stashes the passed name on the returned mark function via `stashLayerName`
  (defined in `markResult.ts`, called by every `.name()` implementation, and
  carried forward by every modifier chained after it), so `.layer()`'s
  producer-tier auto-naming and a sequenced tier's naming can detect a
  user-chained name without parsing the wire tag (`wireOf`). A `createName`
  token is filed in the layer context under its own symbol (`layerKey`), so
  those tiers, and `selectAll(token)`, find a token-named mark's nodes too,
  while no string `selectAll` or `ref` can reach them. (An earlier `ChartBuilder.connect()`
  method used this same stashed name; it was deleted in favor of
  [`.layer()`](/js/api/core/layer), which generalizes the pattern to every
  tier — see below.) `LayerBuilder.wireTiers()` looks for the stashed name on
  the previous tier's mark the same way `.connect()` used to.
- `mark.label(accessor, options?)` — calls `node.label(...)` on every produced
  node, deferring label placement to the layout phase.
- `mark.zOrder(value)` — sets each produced node's paint-order hint, where
  `value: ZOrderValue<T> = number | ((datum: T) => number)`. A callback is
  evaluated against the per-instance datum, so paint order can be data-driven
  (e.g. raise one category over the rest) without splitting the mark into
  separately-named layers; the [bake pass](/internals/layout/coord-flattening)
  orders each layer's children by `(zOrder, index)`. The constant form
  round-trips through the IR; a callback is dropped from the emitted IR (like a
  function `.label` accessor). A Python callback is resolved once for every
  input an operator applies the mark to, also when the mark sits inside a
  `layer([...])` or a compositing mark, which forward their children's batch
  form (see [The Operator Factory](/internals/frontend/operator-factory)).
- `mark.tooltip(fields?)`, in a static drawing, writes on every produced
  node the rows a box describing it would show, as the node's `title`. In
  a live chart, which paints no titles, it records on every node a request:
  for each row the node holds, its rows, a key from its call and its data, and the rows its box shows when the call
  names its fields (checked there, so a missing field fails the render);
  without a list, the rows are made only for the focused node. On a mark
  that is another mark, moved (`.translate`) or with others attached to it
  (`attach`, `.anchors`), the tooltip is that mark's, wherever it is in the
  chain (`marks/describedMark.ts`). The mark
  also registers its chart's focus, the input a pointer moves
  (see [Reactivity](/internals/frontend/reactivity)). The box is not in the
  chart's tree. `tooltipItems` (`ast/tooltip/tooltip.ts`) draws it over the
  chart on screen, when the focus changes and at the end of a render that has
  one, so opening it moves nothing and the chart is not laid out again
  ([The kept frame](/internals/core/rendering#the-kept-frame)). It paints over
  the marks, their labels and the chrome. The box is ordinary marks (an
  `enclose` of two `spread` columns of `text`), laid out alone, and no
  pointer lands on it. It describes the first mark with the focused key, which
  it reads through a ref made as `selectAll` makes one. That ref is in no
  tree, so it stands on the canvas: its box is where the chart draws the mark,
  through a coordinate space too. `seatBeside` (`place.ts`) says where the box
  goes: right of the mark, else left, centered on its
  row; else under or over it, flush with its end; else moved into the
  graphic's box. On a row of a line it goes beside the row's
  point instead, with a marker on the point. The row values come from `content.ts`:
  with no list, every field with one value on the mark's rows, and a size
  or position channel's field with the value it draws, inferred as the
  channel infers it (a sum for a size). On a node drawn through its rows
  (`GoFishNode.throughRows`, which `Band` sets on a line built from rows),
  a list names the rows' fields: a name need only be a column, the box
  shows the focused row's values, less the listed fields that row lacks
  (`rowTooltipRows`), and the title keeps only the listed fields with one
  value on the whole line (none: no title).
- `mark.transition({ enter, update, exit })` records how the mark looks in
  each phase of an animation (`Animation.grow()`, `Animation.fadeIn()`, and
  so on) on every produced node. With no `time.sequence` in the flow, the
  build-in reads the `enter` effects back off the resolved tree
  (`src/animation/install.ts`). Under a sequence, the chart builder reads the
  records off the tier's resolved marks (`chainedUpdates`) and draws one
  `time.transition()` for each way of moving it finds (the same curve and
  ease, `sameTween`), inside the tier's own frame, so the next `.layer(...)`
  still takes the tier's marks as its scope. Each transition moves only the
  marks that chained its tween, however many of them a keyframe holds. The
  chained mark may sit anywhere inside the tier's mark
  (`layer([trail, head.transition(...)])`, a `createMark` component), because
  the records are on the nodes. This is the build-in prototype (draft PR
  #901) and is JavaScript-only.
- `mark.translate({ x?, y? })` — wraps the produced node in a structural
  translation node. This is deliberately not equivalent to merging `x`/`y` into
  the mark's own options: a mark or operator may already give `x`/`y`
  domain-specific channel meanings. The wrapper carries the base mark's wire
  with the translate (the IR's mark `translate`), and a `.tooltip()` chained
  after it goes on the base mark, which the tooltip describes, so the two
  chain in either order. `.name()` and `.zOrder()` stay on the wrapper: they
  act on the placed node.

These methods wrap or rebuild the base mark rather than mutating it, so naming,
labeling, or positioning one mark never affects another.

These methods are not hand-rolled here. `createMark` calls `nameableMark`,
which is one application of the shared **modifier factory** in
`createOperator.ts`: a `ModifierConfig` (`{ name, apply, tag?, resolveArgs? }`) plus
`attachModifiers(base, configs)`. `apply(node, layerContext, datum, ...args)`
mutates each produced node (once per node — every slice for an expand mark like
`cut`) and receives the per-instance datum, so a modifier like `.zOrder` can
derive a value from the data; `resolveArgs`, when a modifier declares it,
resolves a Python callback argument over the mark's inputs in one bridge call
(see [The Operator Factory](/internals/frontend/operator-factory)); `tag`
stamps metadata on the
wrapped mark function once (propagating the wire tag, `wireOf`, and stashing the
layer name — a mark no longer carries an axis-field tag, since axis titles now
derive from each node's resolved space `measure`).
`attachModifiers` wires the set onto the base and
adds the export terminals (`render` / `toSVG` / `toSVGElement` / `save` /
`toDisplayList`) from the shared `terminals.ts` registry, re-decorating each
method's result with the same set so chains stay extensible and the mark-kind tag
rides along. `.name()`
defers its layer registration via a `__layerRegistration` tag, which a walk of
the chart's finished content reads (`collectLayerRegistrations`). The registry
gives the marks of a name in tree order, whichever chart filed them first. The
registries nest: a `layer([...])` combinator's is a child of the one it is built in, and
`resolveRefData` reads a name with the widening lookup `LayerContext.lookup` (see
[Name Resolution & Scoping](/internals/core/names-and-scoping)). The same factory
backs `makeRelatableMark` (which adds `.relate()`, and hands the rows the mark
was called with to `GoFishNode.relate`, so a drawing clause binds them; the
`layer([...])` combinator keeps the registry it resolved its children in as
the node's `_names`, so a drawing clause is resolved in a fresh registry
nested in it, which the call that replaces the clause discards) and the
combinator marks — one wiring, not three copies. The region-compositing
combinators share one factory (`makeCompositeCombinator`), typed by their
options: `union`, `intersect`, `subtract` and `exclude` take paint (`fill`,
`stroke`, `strokeWidth`, `opacity`), and `union`, `intersect` and `atop` take
`blendMode`. A `fill` and a `stroke` are color channels, read off the rows of
its input by `resolveGroupPaint`, the same resolution a connector's paint
goes through: `paintChannelsOf` finds them in `MARK_CHANNELS`, which holds
the combinator-only marks' channels as well as the leaf marks'. The
`layer([...])` combinator reads its box the same way: its `x`, `y`, `w`, `h`
and `dims` are its channels there, inferred over its input as a leaf mark's
are, so `layer({ w: "length" }, [...])` has a data-valued size, as
`spread({ w: "length" }, [...])` has.

`.translate()` is structural: `attachModifiers` maps the base mark to a new mark
whose produced node is wrapped by a translation node. This keeps the modifier
independent from the wrapped mark's channel grammar.

`.anchors({ in: ..., out: ... })` is structural the same way (#47,
`marks/attach.ts`). It is short for the public `attach` combinator: each set
becomes an `attach({ at, alignment }, [...])` (an `Attach` node,
`graphicalOperators/attach.tsx`) of the mark so far and the set's chart,
`flow(...).mark(blank({ h: size }).name(createName(key)))` (`w` on a y
edge), which `flow(...).anchor(...)` makes `axes: false`, since hidden marks
have nothing to label. An anchor is a `blank`: there is no mark of its own for
it. `anchor(...)` is `flow().anchor(...)`. `attach` is one-sided: it lays
its first child, the mark, out alone, so its box, space and claim are the mark's, then lays each
other child out in the space of the mark's edge `at`: as long as the edge,
with the scales the mark got, and with no room across. The others change
nothing about the mark. The edge is a side of the mark's box. A data size
there is on the mark's scale when the mark has a data size along the edge.
When neither the mark nor its siblings have one, there is no scale to share,
and the content takes the edge's length in proportion. `attach` pins each
content on the edge and, by `alignment`, at the edge's middle (the default),
start or end. The whole is then made a component (`componentMark`, the mark
a Python `@mark` makes), so the sets' names are its own. The seal draws
nothing, so nested `attach`es a user writes out draw the same. The wire is
that written-out form: nested `attach` combinators, the outermost with
`__scope: true`, and each anchor named by a token sentinel. A set is read
back by its name, as any scoped name is: `selectAll("nodes").in` is a path
([names and scoping](/internals/core/names-and-scoping)). `join`
takes its key as one shared field name or as one `{ left: "right" }` pair.

## Adding a new mark

Suppose you write a new low-level shape `Diamond({ w, h, fill, stroke })`.
The high-level `diamond` mark is one line:

```ts
export const diamond = createMark(Diamond, {
  w: "size",
  h: "size",
  fill: "color",
  stroke: "color",
});
```

Now consumers can write:

```ts
chart(data).mark(diamond({ w: "value", fill: "category" }));
```

…and the encoding (sum `value`, look up `category` in the palette) happens
for free. Anything Diamond's `ShapeProps` adds that isn't a "size" or "color"
channel — say `rotation: number` — passes through verbatim.

## Adding a new channel type

Today's channels are `"size"` and `"color"`. To add (say) `"angle"`:

1. Add `"angle"` to the `ChannelType` union in `channels.ts`.
2. If a numeric aggregation fits, instantiate the existing factory —
   `export const inferAngle = inferNumeric({ fold: meanOf, sums: false, where: "An angle channel" })` (or whatever aggregation
   makes sense) — and measure tagging comes along for free. Otherwise write
   `inferAngle(accessor, data, column?)` next to it with the same signature.
3. Extend `DeriveMarkProps`'s conditional with the input type for `"angle"`.
4. Extend the `if (channelType === "size") ... else if (channelType === "color")`
   chain in `withGoFish.ts` to handle it.

`createOperator` has its own channel handling
(see [The Operator Factory](/internals/frontend/operator-factory)) and would need
the same treatment if the new channel should be available in operator opts as
well.

## `createRelationalMark`: connectors as marks

`line`, `ribbon` and `enclose` (`src/ast/marks/chart.ts`) are not built on `createMark` —
they aren't a single low-level shape with channel-annotated props, they're a
connector that consumes _other_ marks' produced nodes. They're built on the
sibling factory `createRelationalMark(type, produce)`, where `produce(opts,
children, inferred, layerContext)` builds the underlying node (`connect` for
`line` and `ribbon`, the enclosure built by `encloseNode` in
`graphicalOperators/enclose.tsx` for `enclose`); everything else is shared
dual-form plumbing the factory handles once for all three. `layerContext` is
the chart's named layers where the mark is applied to a chart's data (the bag
and pairwise forms), so an option that names a layer (a blob's
`avoiding: selectAll(name)`) resolves against it; it is undefined in the
combinator form.

`createRelationalMark` dispatches on the shape of its arguments into four call
forms:

- **Low-level combinator form** — an explicit children array is passed as the
  second argument (used standalone inside a manual `layer([...])`). It is
  reified the way every combinator reifies its children (`reifyChildren` in
  `withGoFish.ts`: nested arrays and promises flatten, marks are called, chart
  builders resolve), so `enclose(opts, [spread(...)])` takes a fresh child
  and `line(opts, [ref("a"), ref("b")])` takes refs. Connects exactly those
  children.
- **Pairwise `{ from, to }` form** — `opts.from`/`opts.to` name two columns
  holding refs; one connector per row (node-link edges), after
  [`resolve`](/js/api/operators/resolve) has turned endpoint ids into refs.
- **Bag form** — applied directly to a `GoFishRef[]` (e.g. `selectAll(...)`
  or the previous tier's marks via `.layer()`): one connector through all the
  refs, UNLESS the mark is fused over a flow, in which case `ChartBuilder`
  computes a split and partitions the bag as the flow's tiers grouped its
  rows (`splitByTiers`), producing one connector **per
  group** (e.g. `ribbon({})` fused over `stack({ by: "species" })` draws one
  band per species; see "Default grouping" below). A refs-bag chart spells
  the same split structurally instead, via an upstream `group()`.
- **Flow-step form** (`enclose` only, `flowStep: true`): the bag mark is
  tagged as one that may stand in `.flow()` (`withFlowStep` in compose.ts),
  and `.flow()` and `compose()` wrap it in one generic step
  (`flowStepOperator`) that applies it to each group's subtree as its one
  fresh operand, with its paint resolved off that operand's rows. Position alone tells the two meanings apart; see
  [Enclose and the Shape Family](/internals/frontend/enclose).

### The shape form of `line` and `ribbon`

`line` and `ribbon` also have a shape form, which is not a connector. A
position channel picks it: `ribbon({ x, h })`, `ribbon({ y, w })` or
`line({ x, y })`. The exported `line` and `ribbon` in `chart.ts` check the
options first. With no `x` and no `y` they return the connector built by
`createRelationalMark`, unchanged. With one, they return `shapeForm(...)`.

`shapeForm` builds an ordinary leaf mark, the way `createMark` builds one. The
mark is called with its group's rows, like `rect`. It resolves its accessors
from `MARK_CHANNELS`, resolves its paint once per group (`resolveGroupPaint`,
the same check a connector makes), and builds one `Band` node
(`src/ast/shapes/band.tsx`). It is sealed with its rows and carries its wire,
so `.name()`, `.label()` and the round trip through the IR work as they do for
`rect`.

`bandOfRows` turns the rows into two edges, the lower and the upper. Each is a
`Fun<number>` of the parameter in data units, made by `through` over the rows
sorted by the parameter. A band's lower edge is 0 and its upper edge is `h`.
A line's two edges are the same curve. Two rows of one group at one parameter
value are an error, and so is a parameter column with levels.

The node reports a pinned space on the parameter's axis. On the other axis a
band reports a free space over `[min(0, h), max(0, h)]`, with its
cross-section as the space's `profile`, and a line reports a pinned space over
its values. In layout it reads its edges through the axis maps into local
pixels (`reparameterize` in `fun.ts` for the parameter). It draws them as exact
lines and Béziers, and resamples them only under a coordinate transform. Its
geometry gives the box, the outline of the drawn path, and the exact
cross-section along its value axis. A line built from rows also keeps each
row's parameter (`rows`), and its geometry gives the point where it draws
each row (`rowPoints`), which a tooltip seats a row's box beside. It marks
itself `throughRows`, which the tooltip's content reads before layout.

A band sets the node's `shearAxis` to its value axis, so a stack can move it
by an offset that changes along the parameter (a stacked area, see
[the underlying space](/internals/core/underlying-space)). Options that only a
connector reads (`dir`, `from`, `to`, `along` and the anchor keys) are an
error in the shape form.

A channel of the shape form may hold a function expression instead of a
column: `ribbon({ x: f.domain(), h: f })` with `f` made by `fun(at, { domain
})` (`src/ast/groupExpr.ts`). The mark then has one parameter t, and
`bandOfFunctions` builds the edges from the functions instead of the rows:
`groupFun` reads each channel's function for the group, their domains must be
equal, a number in the value channel is a constant over t, and a column
beside a function is an error. The position must be one increasing line in
t, so the values are read through it with `reparameterize`. An opaque edge
has no pieces, so `edgePath` draws it by sampling it to half a pixel
(`sampledEdgePath`). Any other mark given a function value throws, in the
channel loop of `withGoFish.ts` (`functionInChannelError`) and in an
operator's `applyChannels`.

A function expression may also be a `field(x).reduce(fn)` whose `fn`
returns a `Fun`, one function per group. Whether a reduce gives a function
is known only when it runs, so the shape form decides per group, inside the
mark: `groupFun(o[parameter], rows)` asks each channel for the group's
function (undefined for a column, or a reduce that gives a number), and
`ofT` is true when either channel has one. The reduce runs once per group
(the step cache in `fieldExpr.ts`), so asking here and again in
`bandOfFunctions` costs one call. The guard in `withGoFish.ts` asks
`groupFun` the same way, so a reduce that returns a function in a `rect`
channel throws there.

### A connector's datum, and its `live()` channels

A leaf mark carries the rows it was drawn from, and so does a connector: its
datum is the rows it was drawn through, in draw order (its operands' datums,
concatenated, with their column types; `groupDatumOf`). A path through one
species' daily positions has one row per day, so a channel callback, and
`pointer().datum()` when that path is hovered, reads the species off any row
(`d[0].species`), or off all of them with `project(d, "species")`. A
pairwise `{ from, to }` connector is drawn from one row, so its datum is
`[row]`.

`live(...)` channels on a connector are treated exactly as a leaf mark's, by one
path: `liveChannelsOf` collects them and the factory stamps them on each produced
node, where `INTERNAL_lower` bakes them into the datum-bound paint slots, so a
later pulse patches the attribute with no re-resolve; and the opts `produce` is
built from are the author's opts with each live channel replaced by its value at
the connector's datum (`withLiveStatics`). That resolve-time read is also what
REGISTERS the input with the interaction runtime, and it is what makes the FIRST
paint already draw the right thing. (The factory used to delete the live channels
from the opts first, on the theory that the connector would fall back to its own
defaults; `withLiveStatics` put them straight back, so the deletion only ever hid
them from the serialized opts.)

### zBelow-by-default paint order

Every node a relational mark produces, in every call form above, is tagged
with the operand nodes/refs it was built from (`tagRelationalOperands`, which
stashes `__relationalOperands` on the node). One pass,
`applyRelationalZBelowDefaults` (`constraints/relationalPaint.ts`), reads
that tag and installs a default
`zBelow(self, operand)` paint-order **constraint** — not a hardcoded z-index —
so the connector paints under whatever it references. Because it's a real
constraint, it composes with any other constraint in the layer; an explicit
`.zOrder(...)` or `.relate(...)` chained on the connector's own mark
overrides the default (the tag is only consulted when neither has been set).
This is what lets `line()`/`ribbon()` sit under the marks they connect with no
zOrder incantation needed, in every call form including the low-level
combinator one. Two refinements: an operand that is the connector's own fresh
child (`enclose(opts, [spread(...)])` lays its children out and paints them
itself, over its outline) is not tagged; and the `layer` combinator runs the
pass over its children, and `GoFishNode.relate` over its drawing clauses. The
constraint holds a node operand as the node itself (`NodeOperand`). A
clause's operand is a ref that holds the node its name was bound to, so the
constraint holds that node, and the layer claims it only when the node lies
in its children: an operand an enclosing `.relate()` bound is left for that
layer. A ref the author wrote by name has no node until the round, so the
constraint holds the ref, and paint order reads its target. A token ref
gets no default, so its connector paints in child order (see [Names and Scoping](/internals/core/names-and-scoping)).
The defaults `layer` installs for its children are kept apart, as
`_paintDefaults`: a later `.relate()` on the layer replaces the author's
constraints with its own and keeps them.

### Blank-fusion: `.mark(R(opts))` sugar

The bag form above is also reachable through a syntactic rewrite at
`ChartBuilder.mark()` (`src/ast/marks/chartBuilder.ts`): placing a relational
mark directly in `.mark()` position elaborates to an invisible anchor tier
plus a connector tier —

```
.mark(R(opts))  ⇒  .mark(blank(anchor(opts))).layer(R(opts))
```

The anchor tier is invisible in the strong sense: a `blank` node is a hidden
rect, and the bake stops at a hidden node no compositor reads, so it lowers to
no display items at all (see [Render Pass 4](/internals/layout/passes)). The
anchors are one node that holds the rows where nothing needs one each (see
[One node for many rows](#one-node-for-many-rows)), and a connector goes
through a point per row of it. They cost layout but no
DOM element and no hit-test entry. Never painting is the blank's own: a label on it shows unless
the blank is `.hidden()`. Since no option makes it paint, `blank()` takes no paint-only
options (no stroke or corner radius); its `fill` stays only to seed the color
scale.

`anchor(opts)` is exactly `opts`'s `{w, h, emX, emY}` subset (`pickAnchorOpts`
in chart.ts) — the rest (fill, stroke, curve, `along`, …) stays on the
connector unchanged, since `produce` only reads the fields it knows about.
The factory tags every bag-form mark it returns with a `__relationalFusable =
{ opts, inferred, makeAnchor }` descriptor (`makeAnchor` is a pre-bound
`blank(...)` call, kept out of chartBuilder.ts to avoid a chart.ts ↔
chartBuilder.ts import cycle); `modifierMethod` in createOperator.ts
propagates the tag through `.name()`/`.label()`/`.zOrder()` chaining so those
still target the connector. The pairwise `{from, to}` form is never tagged.

`ChartBuilder.mark()` only rewrites when the chart's own data still needs
anchors drawn for it (`!usesPreviousLayerMarks() && !isSelection(data)`) — a relational mark applied directly to an already-drawn refs
bag (`chart(selectAll("bars")).mark(ribbon(opts))`, or an empty-scope
`chart()` tier inside `.layer(...)`) keeps its direct bag-form meaning
unfused, since there's nothing to anchor; `along` or an anchor key on
either of those, or `along` on the pairwise form, is an error rather than a
silent no-op (`rejectUnfusedOptions` in chartBuilder.ts, and the pairwise
branch in chart.ts).

An empty-scope `chart()` does not know its data when `.mark()` is called, so
it does not decide there (#1232). It keeps the relational mark as given, and
the binding decides. In a mark position (a `layer([...])` child, a
`.relate(...)` clause, a flow's mark) `inScope(rows)` binds the partition's
rows and replays `.mark(R)` over them, so the mark fuses and the result is the
fused `LayerBuilder` (a chain whose first tier fuses gets the anchor and
connector tiers in its place). In a `.layer(...)` chain `withData(marks)`
binds the previous tier's marks, and the mark connects them, so it is checked
there as one over refs is checked in `.mark()`. That is why
`chart().flow(scatter({ x })).mark(ribbon({ h: "pdf" }))` draws one ribbon per
partition inside a `spread`, while the same chart as a `.layer(...)` tier
throws on its `h`. A connector's paint (`fill`, `stroke`: the color channels of
its generated channel map) may be a field name, or an accessor (a field name
is shorthand for one), rather than a literal color, and so may a raw channel
(enclose's `padding`), whose value is used as it is. Every call form (split
bag, plain bag, pairwise edge row, low-level children) runs the same step,
`resolveGroupPaint` in chart.ts, once per connector: Python accessors are
resolved over exactly the rows the group's walk reaches (`rowsReached`,
`resolveChannelAccessors`), then `projectByValues` (the projection `by`
uses) reads the value. One value is the connector's color (`colorValue`, the
helper `inferColor` uses), or a raw channel's value; several throw; none passes a literal color string
through and drops an accessor, so a raw function never reaches `Connect`.

The types follow the same split. A relational factory returns a
`RelationalMark` (chart.ts): a `NameableMark` with a type-only brand that
`.name()`/`.label()`/`.zOrder()`/`.transition()` keep, since they carry the
tag, and `.translate()` drops, since it does not. `ChartBuilder.mark()` is
overloaded on it. A `RelationalMark` gets `ChartBuilder | LayerBuilder`,
because whether it fuses also depends on the chart's data, which the types do
not track. An empty scope always gets the `ChartBuilder`, since it has not
decided yet. Every other mark gets a plain `ChartBuilder`, so
`chart(...).mark(petal(...)).name("flower")` typechecks. The pairwise form
carries the brand too, so its type is the wider union even though it never
fuses.

### Default grouping: a fused connector's split, and `along`

A fused relational mark doesn't fall back to one connector through the whole
bag — it gets a **default split and travel direction computed from the flow
it fuses over** (issue #752; full rule in
`notes/design/relational-mark-default-split.md`). This is what lets a
ridgeline write `ribbon({ h: "count" })` with no split option at all, when
`spread({ by: "month", dir: "y" })` already said the grouping one line up,
and what makes the barley slope chart draw one line per `site`×`variety`
instead of a single zigzag across every panel. Relational marks have no
option that spells the split directly — `by` was removed entirely; the only
option is `along`, which names the flow tier that becomes the path (the
split is always the complement, and is never user-spelled).

The computation happens in `ChartBuilder`, not `chart.ts`, because it needs
`this.operators` — the flow tiers assembled by `.flow(...)` — which only the
builder has in hand. Two call sites run it:

- The `.mark(R(opts))` blank-fusion rewrite (above), right before it splits
  `opts` into anchor and connector.
- `ChartBuilder.layer(child)`, when `child` is a bare relational-mark tier
  (`.mark(blank({h})).layer(ribbon({}))`) consuming _this_ tier's own marks —
  the two-tier form the sugar above elaborates into.

Both guard on the same "fuses over THIS chart's own flow" boundary
`dataNeedsAnchors` already checks — `!usesPreviousLayerMarks() &&
!isSelection(this.data)` — so a chart over a selection
(`chart(ref(...))`, `chart(selectAll(...))` or a list of `selectAll(...)`s) or the
nested `chart().flow(group({by})).mark(line())` idiom never gets a default
injected; both keep their pre-#752 meaning exactly, and using `along` on
either throws instead (see the previous section).

Crucially, the computed default is written into a **separate mutable cell**,
`inferred`, not into `opts` — `tagRelationalFusable` stamps `{ type, opts,
inferred, anchorKeys, makeAnchor }`, and `opts` stays the untouched record of
what the user wrote (the same object the wire tag's `opts` reads, so mutating it
would corrupt the emitted IR and make an inferred split look
user-specified). The connector's mark closure reads the split off `inferred`
only — there's no `opts.by` to check anymore — and resolves `dir = opts.dir
?? inferred.dir`. The by-split-vs-plain-bag dispatch that used to happen at
`createRelationalMark` call time happens _inside_ the closure, at
bag-arrival time: the computation can only run after the mark is constructed
(it needs the rest of the flow), so the branch it feeds has to be decided
later too.

The rule itself, briefly: resolve a travel axis (an explicit `dir`; else a
data-driven `h`/`w` on the mark or its anchor tier — `h` puts the value in y
so travel is x, and vice versa; else the innermost flow tier that positions
anchors) and a path tier (the innermost tier positioning along the travel
axis). `along`, when given, replaces this whole resolution: `findTierIndexByAlong`
(chartBuilder.ts) scans the flow tiers for one whose `by` names the given
field (`fieldNameOf` in data.ts matches a string `by` on itself, a
`field(...)` accessor on `.name`, and never a function-form `by` — the design
note's "Matching" clause), and throws, naming the field and the flow's available
keys, if none match. The matched tier's travel axis mirrors
`classifyOperator`'s own arrangement/value split (`alongTravelAxis`): an
arrangement tier (`spread`/`stack`) travels its own `dir`; anything else
(a scatter) travels flow order, leaving `dir` unset so `line`/`ribbon`'s own
`?? "x"` applies — an explicit `opts.dir` still wins over either.

The same pass writes one more cell, `inferred.parameterAxis`: the axis the
path tier places its groups on by its own `by` field, when it does. It reads
the path tier's `fields` (its `axisFields`, which `createOperator` copies onto
the `__arrangement` tag), so `scatter({ by: "year", x: "year" })` and
`spread({ by: "year", dir: "x" })` both report `"x"`, and
`scatter({ by: "year", x: "miles" })` reports nothing. That axis draws the
connection variable itself. `line`/`ribbon` pass it to `connect`, where the
`step` curve lets that coordinate advance while every other one holds (a
staircase on a line chart over years, straight jumps on a connected
scatterplot). The smooth curves ignore it.

Either way, once the path tier index is settled, the path tier's own `by`
orders the path and never splits; every _other_ flow tier's `by` becomes one
term of a composite split key (`ChartBuilder`'s `computeDefaultSplit` lists
the tiers, and `splitByTiers` in datumProjection.ts reads them off the bag).
A ref's term for a tier is the key that tier's split gave the group the
ref's mark is in: the `key` of the mark's ancestor that the split made,
which `createOperator` stamps with the split's `by` (`GoFishNode.keyBy`).
So string/field/function `by` forms key a ref exactly as the real operator
keyed its group, a position key (`chunk(n)`, or a key function's second
argument) is the position the operator read within the tier's parent group,
and a binned tier keys it by the cell over the domain the split ran over,
which the mark's own row does not carry. The group's key is handed to the
connector (`produce`'s `key`), so `time.transition()` names a run by it
without reading a key back off a row.
Each operator declares how it arranges its groups (`createOperator`'s
`arrangement` config, read back by `chartBuilder.ts`'s `classifyOperator`), so
an operator that declares nothing simply takes no part in the rule. One
subtlety that declaration has to resolve, which the design note's step-3 prose
doesn't spell out: a `spread`/`stack` tier's `dir`
is the axis it _lays its groups out along_, so a bare fallback (no `h`/`w`,
no explicit `dir` anywhere) resolves the travel axis to that SAME axis
(walking the arrangement is the natural path); a `scatter`'s `x`/`y` are
literal per-item coordinates — a value channel exactly like `h`/`w` — so the
travel axis there is the axis it does _not_ position. Both resolutions are
validated against the design note's worked examples (its own "Intended?"
column), not just its prose.

The path tier's own `by` is also written into the cell, as `inferred.along`.
It is the connection variable: the field the connector threads its operands
along, whether `along` named the tier or the rule above inferred it. `line`
and `ribbon` receive the cell as `produce`'s third argument and pass the key
on to `Connect`. Only a smooth connector reads it: it projects each operand's
value of the key through its underlying rows (`projectBy` in
`datumProjection.ts`, which applies a key function to each row rather than to
the ref) and uses the values as the knots of its monotone curve when they
are numbers in order along the run (issue #635). So a connected scatterplot
threaded along `year` bends by years rather than by the distances between its
points on screen (`runKnots` in `connect.tsx`). A line that threads a
sequence's keyframes uses the keyframes' own times first, which are what its
cut is made by.

### A temporal connector: `time.transition()`

The factory takes a third argument, `config`, whose only key today is
`temporal: true` — and `time.transition()` (`src/ast/marks/time.ts`) is the one
mark built with it. A temporal connector is a relational mark in every respect
that matters here: it consumes a run of already-placed marks, owns no size
claim, and gets its split from the complement of its path tier. What it cannot
do is _infer_ its path tier from the spatial arrangement, because the tier it
threads (`time.sequence(...)`) positions nothing in x or y. So
`applyDefaultRelational` resolves `along` from the flow's time tier
(`findTimeTier`, reading the `__timeTier` tag a sequence stamps on its
operator) when the fusable is temporal, and the rest of the rule runs
unchanged: the time tier orders the run, every other tier splits, and the
Gapminder animation gets one moving dot per country without an option being
written.

What the connector moves is the whole keyed mark. The `tween` node behind it
(`src/ast/graphicalOperators/tween.tsx`) builds one run per leaf of each
keyframe mark, counting the label `Text`s the label pass attached to it, and
pairs the leaves across keyframes by position. So a labeled bar in a bar chart
race carries its name with it.

A keyed mark may also be missing from some keyframes, as a brand is from the
years it is not in a top ten. The time tier carries the sequence's keyframes
(`knots`), and between two neighboring keyframes the mark moves if it has a row
at both, fades in place (held at its keyframe, opacity ramping over the
stretch) if it has a row at only one, and is absent if it has neither. Options
to restyle that enter and exit are not built. With no sequence in the flow the
run's own knots count as neighbors, so the mark bridges its gaps.

The clock reaches the mark the same way the split does. `produce` now receives
the `inferred` cell as a third argument, so `time.transition`'s `produce` reads
`inferred.time.clock()` during resolve — which is what registers the playhead as
a pipeline dependency and makes the chart re-resolve per emitted value. The
cell therefore moved up one scope inside the factory (it used to be declared
inside the bag branch), since every call form now passes it to `produce`.

The paint fix from the same design note rides along for free: split and
plain-bag now share one code path in `createRelationalMark`'s bag-form mark,
so the paint step (now `resolveGroupPaint`) runs on both — per group on the split branch (where
it's a no-op safety net, since each group is homogeneous by construction),
and over the _whole bag as one group_ on the plain-bag branch, where it now
throws a loud, specific error if a field-valued `fill` disagrees across the
bag instead of silently painting whatever the first row happens to have.

## Prior art

`createMark` is most directly inspired by **Encodable** (Wongsuphasawat,
IEEE VIS 2020 — [paper](https://arxiv.org/abs/2009.00722),
[code](https://github.com/kristw/encodable)). Encodable's
`createEncoderFactory({ channelTypes, defaultEncoding })` produces an
`Encoder` that the component author uses internally; users of the
component supply encoding specs (field, scale, format) that the encoder
resolves into rendering parameters. The shape map is one-to-one:

| Encodable                                  | `createMark`                                        |
| ------------------------------------------ | --------------------------------------------------- |
| `createEncoderFactory({ channelTypes })`   | `createMark(shapeFn, channels)`                     |
| `channelTypes: { x: "X", color: "Color" }` | `channels: { w: "size", fill: "color" }`            |
| `Encoder` returned to component author     | `Mark<T>` returned, called per datum                |
| `ChannelEncoder` parses field/literal      | `inferSize`/`inferPos`/`inferColor` parse the value |

GoFish's twist is that a mark also produces a node in a layout AST rather
than a render directly, and the channel set is smaller (`size`, `pos`,
`color`) — Encodable's vega-lite-flavored channel taxonomy is richer.
[The Operator Factory](/internals/frontend/operator-factory) extends the same pattern
to layout operators (split + per-partition application). Operator channels add
one layout-only wrinkle: entry-position channels may opt into categorical
`discrete` placement, which produces layout slots rather than datum-scaled
positions.

## Pointers

- The factory: `src/ast/withGoFish.ts:419`.
- The channel helpers (`inferSize`, `inferPos`, `inferColor`) and the
  `DeriveMarkProps` conditional: `src/ast/channels.ts`.
- The five existing call sites: `rect`, `ellipse`, `petal`, `text`, `image`
  in `src/ast/shapes/`.
- The companion factory for layout operators:
  [The Operator Factory](/internals/frontend/operator-factory).
- The factory's optional `serialize` config (third argument, the IR `type`)
  attaches the produced mark's wire tag (`withWire`) that the frontend-IR
  emitter reads. The tag holds the options as the caller passed them; the
  emitter keeps only the keys the mark's descriptor declares — see
  [Frontend IR (Serialization)](/internals/frontend/serialization).
- Encodable: paper [arxiv:2009.00722](https://arxiv.org/abs/2009.00722),
  source [github.com/kristw/encodable](https://github.com/kristw/encodable).
