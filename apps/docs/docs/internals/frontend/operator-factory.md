---
title: The Operator Factory
section: Frontend
order: 30
status: draft
covers:
  - packages/gofish-graphics/src/ast/marks/createOperator.ts
  - packages/gofish-graphics/src/ast/marks/terminals.ts
---

# `createOperator`: turning a layout into a frontend operator

`createOperator` is the factory that wraps a low-level layout node-builder
(`Spread`, `Scatter`, `Table`, `Layer`) and produces the frontend operator
(`spread`, `scatter`, `table`, `group`, plus `stack` as a thin wrapper over
`spread`) used inside `chart(...).flow(...)` and as a combinator inside
`.mark(...)`.

It lives at `src/ast/marks/createOperator.ts`.

The design is inspired by Krist Wongsuphasawat's **Encodable** ("Encodable:
Configurable Grammar for Visualization Components", IEEE VIS 2020 —
[arxiv:2009.00722](https://arxiv.org/abs/2009.00722)). `createOperator`
extends Encodable's per-component channel-grammar pattern to layout
operators: the channel system carries over verbatim, with a `split` step
added in front and a `combine` (low-level layout) step added behind. See
"Prior art" at the bottom of this doc for the mapping.

This doc explains what the factory does, why it has two call shapes, and how
to add a new operator. It assumes you've read
[The Mark Factory](/internals/frontend/mark-factory) — this is the same idea
applied to layout containers instead of leaf shapes.

## 1. The two call shapes every operator has

Every layout operator is a single function that you can call in two ways:

```ts
// (A) Combinator form — pass marks directly:
spread({ dir: "x" }, [m1, m2, m3]);

// (B) Operator form — used inside .flow():
chart(data)
  .flow(spread({ by: "category", dir: "x" }))
  .mark(rect({ h: "value" }));
```

| form           | what varies   | what's shared               | meaning                                               |
| -------------- | ------------- | --------------------------- | ----------------------------------------------------- |
| **combinator** | n marks       | one datum                   | "arrange these n marks horizontally"                  |
| **operator**   | n data slices | one `mark`, one outer datum | "for each group of data, build a mark; arrange those" |

In combinator form, the user provides the array (of marks). In operator form,
`split` produces the array (of data slices) from `by`. Either way, the
factory ends up with N children to hand to the same low-level layout. The two
forms aren't strictly category-theoretic duals — they're two ways of getting
to the same N-children-then-layout shape, with different sources of the
multiplicity.

`createOperator` produces both forms from one config. Disambiguation is by
arg shape: a second positional argument means combinator form; no second
arg means operator form.

Both forms also get the standard structural `.translate({ x?, y? })` modifier.
The combinator form, a mark, also gets `.anchors({ ... })` from
`attachModifiers`, as every mark does (see the mark factory essay).
It wraps the operator's produced node instead of merging `x`/`y` into the
operator's own options. That distinction matters for operators like `scatter`:
`scatter({ by: "lake", x: "lake" }).translate({ y: 50 })` keeps `x: "lake"` as
scatter's discrete placement encoding, while `y: 50` belongs to the outer
translation wrapper.

The operator (traversal) form also gets `.label(accessor, options?)` — see
section 7 below. Unlike `.translate`, it's operator-form-only: the combinator
form has no `split` step to attach a per-group label to.

## 2. The split → fmap → combine shape

Pick any layout operator and you'll find the same three steps — a fan-out
into N pieces, followed by a fan-in back to a single node:

::: gofish example:internal-operator-factory-pipeline hidden
:::

1. **Split.** Partition the data into pieces. For `spread`, this is
   "groupBy `by`-field"; for `table`, it's the cartesian product of two
   fields; for `group`, it's groupBy. With no `by`, the split is by row
   identity (`chunk(1)`): one piece `[item]` per item.
2. **fmap.** Apply the user's mark to each piece, producing one
   `GoFishNode` per piece.
3. **Combine.** Hand the array of nodes to the low-level layout function
   (`Spread`, `Table`, `Scatter`, `Layer`), which positions them.

The combinator form skips `split` entirely — the user already supplied the
array of marks. The factory loops over them, applies each to the shared
datum, and hands the resulting nodes to the same `combine` step.

## 3. Anatomy of a `createOperator` call

From `src/ast/graphicalOperators/spread.tsx:430`:

```ts
export const spread = createOperator<any, SpreadOptions>(Spread, {
  split: ({ by }, d) => splitEntries(by, d),
  channels: { w: "size", h: "size", size: { type: "size", entry: true } },
});
```

Three pieces:

1. **The low-level layout function** — `Spread`, the existing
   `createNodeOperator`-built node builder that already knows how to position
   children along an axis. This is the **combine** step. It is called as
   `layout(opts, children)` in the registrar scope of the context the operator
   is applied in, so a layout that reads an input itself, in its synchronous
   part (`time.sequence`'s clock), registers it with that chart (see
   [Reactivity](/internals/frontend/reactivity)).
2. **`split(opts, d)`** — partition `d` into groups, each with a key: a `Split`
   (`rowTable.ts`), which reads as an ordered `Map<key, subdata>` and makes a
   group's list when it is asked for. The order matters (it determines layout order). Every piece is a
   list of the items the split was given, and a split never looks inside an
   item, so an item that is itself an array is still one item. When `by` is
   omitted, the split is by row identity, `chunk(1)` (`splitByOf` applies
   that default, in one place): each item becomes its
   own one-item group `[item]`, keyed by its position. `chunk(size)` is a `by`
   key over row position (row `i` goes to group `floor(i / size)`), so no
   `by` and `by: chunk(1)` are one split. A position key (no `by`, or any
   `chunk(n)`) marks its keys positional (`_syntheticKey`), so they draw no
   axis or labels. A key function's keys are values, like a field's: they
   label a category axis, which has no title, since no field names it. `spread`/`stack`/`group`/`scatter` all delegate to the shared `splitEntries` helper
   (`datumProjection.ts`, #700) rather than a bare `Map.groupBy`: it groups by
   `by` first (a `field(...)` accessor groups by its `.name`, identically to a
   bare string), then applies any pipeline ops the accessor carries — see
   [Field expressions](/internals/core/underlying-space#field-expressions-a-pipeline-orthogonal-to-channel-aggregation)
   for the domain-op (`sort`/`reverse`/`bin`) semantics. `by`-string/function
   callers carry no ops, so `splitEntries` gives them the groups
   `Map.groupBy` would. It finds each row's group first, over the data's columns
   where it has them, and the lists are made only for what reads them (see [Columns behind the
   rows](/internals/core/underlying-space#columns-behind-the-rows)). A key is a `SplitKey`: a value of the
   field, a `Cell` for a binned key (`field(x).bin(p)`), or a `PolygonCell`
   for a binned struct (`struct({ x, y }).bin(b)`), each of which stands for
   its id.
3. **`channels`** (optional) — per-opt data-aware encodings. Same idea as
   `createMark`'s channels: `w: "size"` means the user can pass a field name,
   and the factory will apply `inferSize` before handing opts to `Spread`.

That's it. Both call shapes (operator and combinator) fall out of the
factory.

## 4. What happens at render time

Both forms first check their options for lengths (`checkLengths`, from
`ast/length.ts`, against the descriptor's fields: `Frontend.acceptedFields`
with kind `"operator"` or `"combinator-mark"`). A `percent(n)` or `fr(k)` is
accepted only by a field whose type names `t.ref("Length")` (`spacing` and
`w`/`h` on `spread` and `stack`, `spacing` on `table`); anywhere else it
throws, so a length is never silently dropped by the wire's key filter.

### Operator form (`spread({ by, dir })` inside `.flow(...)`)

Walking `createOperator.ts:391-415`:

1. **Split** — `cfg.split(opts, d)` partitions the input into a
   `Split`. (Some operators also return `layoutOpts`, opts the
   split computed that get merged into the layout opts: `table`'s row/column
   labels, or a `stack`'s `origin` when its `by` column has `HasMidpoint`.) Each
   leaf (always an array) is re-tagged, when it is made, with `d`'s column types and keys (`copyColumnTypes`,
   see [Column
   types](/internals/core/underlying-space#column-types-typed-data)): a
   leaf is a fresh sub-array that wouldn't otherwise inherit them, so without
   this a _mark_ channel applied per leaf would lose its column's quantity
   and unit (`HasQuantity`, `HasUnit`) and fall back to the literal field
   name — see [underlying space](/internals/core/underlying-space) and
   #534 — and a nested split or a color channel would lose an ordered
   column. The data's domain rides along the same way, so a nested binned
   key sees the chart's cells. A cell key becomes its id for the mark and
   the node (`setKey`), and the node keeps the cell itself as `keyCell`,
   which the distribute fold reads to build an ordinal over cells, and a
   `partition` reads to give the node its cell. The node also keeps the
   `by` it was keyed by (`keyBy`), so a fused connector's default split can
   read a mark's key under each tier off its ancestors.
2. **One node for the rows**: when data alone places the marks of the split
   (`cfg.placesRows`, which `scatter` declares) and the mark can hold rows,
   `oneMark` builds one node over all the entries, and the steps below do not
   run. With a `by`, the node keeps the key of each row's group (`rowKeys`)
   next to `keyBy`, where a fused connector reads it. See [One node for many
   rows](/internals/frontend/mark-factory#one-node-for-many-rows).
3. **fmap** — for each `(key, subdata)` entry, call the user's mark with
   that subdata and a parent-prefixed key (`${key}-${i}`). The result is
   resolved to a `GoFishNode`. `node.setKey(...)` makes downstream
   coordinators able to look it back up. When `by` is a string **or a
   `field(...)` accessor** (its `.name`), each produced leaf is also stamped
   with `__splitBy` recording that field — the innermost grouping wins (a
   `??=`-style guard means an already-stamped node keeps its value). This is
   what lets a later `resolve(cols, { from })` infer its match key for free:
   it reads `__splitBy` off the resolved node to learn which field that node
   was grouped by (`scatter({ by: "id" })` ⇒ join on `id`), so the user need
   not restate the key. A function `by` has no field name to record, so
   `resolve` errors there unless given an explicit `key`.
4. **Apply channels** — `applyChannels` runs `inferSize` / `inferPos` /
   `inferColor` on annotated opts. A function value (`fun(...)`) in an
   operator's channel is an error that names the operator: only the shape
   form of `ribbon` and `line` reads one. For an entry-flagged channel
   (`{type, entry: true}`), the inference runs once per split entry,
   producing an array of values (one per child); otherwise it aggregates
   over all of `d` and produces one value. Inference is synchronous, so
   `buildLayoutOpts` first resolves any Python accessor in a channel with
   `resolveChannelAccessors` (#1080), one call per accessor over every row
   inference reads: the rows of `d` plus each split entry's rows, with
   `d`'s column types, so the bridge sends each column with its type. That
   row set is built only when some channel holds a Python accessor.
5. **Strip factory keys** — `by` and `debug` never reach the low-level
   layout; remove them from opts.
6. **Inject the grouping measure** — `by` is stripped, but a grouping operator
   needs its field to name the ORDINAL axis it builds. So the resolved per-axis
   grouping field (`cfg.axisFields?.(opts)`, e.g. `{ x: "lake" }`) is passed
   through to the low-level layout in opts as `axisMeasures`, where the node
   builder stamps it onto the ORDINAL space's `measure` as its title — the
   discrete analogue of a continuous channel's column becoming its space's
   title. A space's titles are the sole source for the axis title (a
   continuous space's quantity names or an ordinal space's grouping field);
   there is no longer any field-name title _hint_ or fallback (the former
   `__axisFields` tag is gone).
7. **Combine** — call the low-level `layout` with the encoded opts and the
   array of child nodes (`layOut`). The notes the channels found (a sum of an
   undeclared column, `assumed-sum`) and the ones the layout call finds (a
   `tile`'s sum) are collected in a `collectNotes` scope and kept on the node
   built (`GoFishNode.notes`), for the render to read.

### Combinator form (`spread({ dir }, [m1, m2, m3])`)

Same machinery, simpler:

1. Apply each mark in `marks` to the same `d`. Each child is a `MarkChild`
   (`src/ast/types.ts`): a `Mark<T>` function, an already-resolved node
   (e.g. `ref(...)`), a promise of one (e.g. a `cut(...)` slice), or a chart
   or layer builder. The list itself may be a promise (e.g. when produced by
   `map(...)`). Every child goes through `resolveMarkResult` with `d` and its
   index as its key, the one rule for a mark position: a mark is called with
   them, and an empty-scope chart or chain binds `d`. `layer` and the
   Porter-Duff combinators in `chart.ts` take the same `MarkChild` type and
   resolve each child the same way. The
   internal node-level operators (`Spread`, `Layer`, ...) that `layout` wraps
   are not exported; the combinator form is the public way to pass explicit
   children.
2. Apply channels (no per-entry inference — there's no split).
3. Strip factory keys.
4. Combine.

## 5. Channels in operator opts

The factory's channel system mirrors `createMark`'s, with one extra spec
shape — entry-flagged channels:

```ts
channels: {
  w: "size",                          // aggregate over all data, one value
  x: { type: "pos", entry: true },    // per-entry, produces array of values
}
```

| spec                                           | what it does                                                                         |
| ---------------------------------------------- | ------------------------------------------------------------------------------------ |
| `"size"` / `"pos"` / `"color"`                 | aggregate over all of `d`, produce one value (single number/string)                  |
| `{ type: "size", entry: true }`                | run once per split entry, collect into array (one value per child)                   |
| `{ type: "pos", entry: true, discrete: true }` | for nonnumeric categorical fields, emit evenly spaced discrete placement coordinates |
| user passed an array                           | already final form — pass through unchanged                                          |

`scatter` uses `entry: true` for `x`/`y`/`xMin`/`xMax`/`yMin`/`yMax` so a
field name like `x: "miles"` becomes a per-group mean position
(`src/ast/graphicalOperators/scatter.tsx:336`). Its point channels also set
`discrete: true`, so a grouped nonnumeric field such as `x: "lake"` becomes a
slot coordinate instead of an invalid numeric mean. Without a `by`, the entries
are rows and not categories, so a nonnumeric field is an error that points to
`spread`.

A `{ type: "dims", form }` channel is an axis-name-keyed bag
(`scatter({ dims: { theta: "bearing", r: "distance" } })`). `form` is the
same `AxisDimsForm` the operator later merges the bag with, and its
`topLevel` table names the top-level option each anchor stands for. For each
slot, `applyChannels` looks up that option's own channel spec and applies it,
so a slot infers exactly as its counterpart: scatter's bare value and
`center` as `x` (per entry, discrete for a nonnumeric field), its `min` as
`xMin` (per entry, never discrete). A counterpart with no channel leaves the
slot as given (`tile`'s `min` stands for its unannotated `x`), and the
counterparts on the two axes must share one spec.

A `size` or `pos` channel resolves its column (`resolveColumn`: its quantity
and its type from the data's column types) off the whole input once, and passes
it to every entry's inference, since a split entry's slice may not carry
the column types. The value then records the type (`fieldType`), which is
how a scatter's `x` over a `Unit.time()` column puts its points on a
calendar. Which axis `theta` means is
not known here: the scatter defers the constraints that need it to the
[axis-name pass](/internals/layout/passes#pass-5-5-axis-name-resolution).

`axisFields` returns its grouping fields keyed by axis **name**, the way the
operator names the axis (`spread({ by, dir: "theta" })` reports
`{ theta: by }`), and the node builder looks its own measure up by that same
name, so the measure needs no axis index at build time. The factory also
copies these fields onto the operator's `__arrangement` tag as `fields`, which
the relational-mark pass reads to tell whether a path tier draws its own `by`
on an axis (`inferred.parameterAxis`; see
[the mark factory](/internals/frontend/mark-factory)).

**Window maps on an entry-flagged `size` channel.** `spread`/
`stack` declare `size: { type: "size", entry: true }` (#700 Phase 2) — a
per-entry stack-axis extent, one value per split entry, that `Spread` wraps
each child in its own sized `layer` with (see [Underlying
Space](/internals/core/underlying-space#space-filling-spines-normalize-nests-each-part)
for the layout side). When that channel's value ends in maps with no fold
after them (`field(...).normalize()`, the built-in map `x / Σxs`, or a
user's `.map(fn)`; checked via `hasWindowMaps`), `applyChannels` takes a
different path than plain per-entry inference: it splits off the trailing
maps (`splitWindowMaps`, `fieldExpr.ts`) and runs only the expression before
them through the ordinary per-entry channel evaluation — one raw value per
split entry, exactly as any size accessor would produce — then hands that
whole array to `applyWindowMaps`, which runs the maps over it: normalize
replaces it with each entry's share of their sum. The **window** the maps
run over is exactly the operator's own split entries, which is why this
lives in `createOperator.ts` rather than in `fieldExpr.ts` itself: only the
factory knows what "this operator's entries" means. `channels.ts` gains no
knowledge of maps from this — it's `applyChannels` and `fieldExpr.ts`
splitting the responsibility, not a third aggregation mode bolted onto
`inferSize`.

**Python maps and reduces resolve over the groups.** A Python `map` or
`reduce` in a channel has only a batch form. `applyChannels` passes
`resolveChannelAccessors` the groups it will read (the whole input and each
entry), and the channel's Python steps are called once over all of them
before inference (`resolveGroupSteps` in `fieldExpr.ts`).

## 6. Adding a new operator: a worked example

Suppose you want a `wrap` operator that lays children out left-to-right
with line wrapping at a max width. (This isn't a real GoFish operator
today — it's an example.)

You already have the low-level node builder, `Wrap`, written with
`createNodeOperator`. Then:

```ts
export type WrapOptions = {
  by?: string;
  maxWidth: number;
  spacing?: number;
};

export const wrap = createOperator<any, WrapOptions>(Wrap, {
  split: ({ by }, d) => splitEntries(by, d),
});
```

Both forms now work without further code:

```ts
// Operator form:
chart(items)
  .flow(wrap({ by: "category", maxWidth: 400 }))
  .mark(rect({ w: "size" }));

// Combinator form:
wrap({ maxWidth: 400 }, [m1, m2, m3, m4]);
```

If `Wrap` accepts a width-per-child, you'd add `channels: { width: "size" }`
so consumers can pass a field name there.

If your operator needs to feed extra data (like `colKeys`/`rowKeys`) into
the layout opts, return the wrapped `{entries, layoutOpts}` form from `split`
instead of the bare groups — see `table.tsx` for an example, and `spread.tsx`'s
split for a stack's `origin`.

Operators created with `createOperator` automatically support
`.translate({ x?, y? })`. You do not implement this per operator; the factory
composes the ordinary split/channel/combine pipeline with a structural
translation wrapper around the produced node.

## 7. `.label()` and `.name()` on the operator (traversal) form

`stack({ by: "class", dir: "y" }).label(accessor, options?)` labels each
**group** the split produces, rather than each mark instance. It is the
mark-side `labelModifier` of section 8 applied to each group node: the
node(s) one split leaf produced. The operator cannot be decorated the way a
mark is, because `.label()` has to affect the _execution_ of a
still-being-called operator, after `.label()` has already returned. So:

- `dual`'s operator branch closes over a `let groupModifiers` list that
  starts empty. `.label()` (`attachChainedMethod`) appends one call to it: the
  modifier (`labelModifier`) and the arguments its `bind` gives (the
  accessor, the options, and the one call identity every group of the call
  shares). The operator's execution closure reads the current list each
  time it runs (once per `.flow()` render), so `.label()` can be called any
  time before render, in any position in the chain.
- In the per-leaf loop (where `applyMark` turns one split leaf into node(s)),
  when the list is not empty, every node the leaf produced gets `node.datum ??=
leaf` (the leaf's own subdata — usually the rows array `split` handed it),
  and then each call's `apply(node, layerContext, leaf, ...args)`, as a mark
  applies its modifiers to its node. For `.label()` that is
  `node.label(accessor, options, call)`, with a `selectAll(name)` in the
  label's `avoiding` resolved in the name registry the operator is built in
  (the chart's, or that of a `layer([...])` combinator nested in it, found by
  the widening lookup `LayerContext.lookup`, nearer registries first).
  Stamping `datum` here is what makes a ref to the group read the group's
  rows, and what makes the label-elaboration pass's `resolveLabelTargets`
  gate ("a node with its own datum keeps its own label instead of propagating
  it to children") fire at the group level — the same effect the pre-#702 manual workaround achieved
  by hand (see the "Label on Spread" story, which now uses the operator
  form instead).
- `.name(layerName)` (#802) appends a call to the same list: the
  `groupNameModifier`, whose `apply` gives the group node the name (its
  `_name`, unless it already has one: a group node can be the mark's own
  node, and the mark keeps its name) and adds the name to the node's
  `__layerRegistration` keys. The chart's registration walk files a node
  under each of its keys, so a node can be both a named mark and a named
  operator's group, and `selectAll(layerName)` yields one ref per group whose
  `datum` is the group's rows. A string name rides the wire as the
  operator's `name` field (`OPERATOR_BASE_FIELDS`); a token does not.
- `.translate()` wraps the operator in a _new_ function object (`translated`
  in `translateOperator`), so `.label()` needs to reach the SAME `groupModifiers`
  regardless of which wrapper the caller holds. `translateOperator` doesn't
  attach a fresh label-modifier — it delegates: `translated.label(...)`
  calls the base operator's own `.label(...)`, which mutates the base
  operator's closed-over `groupModifiers`. That's what makes both
  `.translate().label()` and `.label().translate()` work identically.
  `.name()` delegates the same way.
- `resolveLabelText` (`ast/labels/labelPlacement.ts`) resolves the accessor
  over the node's datum, which is always a list of rows, in one of three
  ways, depending on the accessor's shape:
  - A **bare string** must be constant across every row (true by
    construction for a `by`-field, since every row in the group shares that
    value) — `resolveLabelText` throws a loud error if it isn't, rather than
    silently reading just the first row.
  - A **`field(...)` aggregate** (`field("count").sum()`/`.mean()`/`.count()`/
    `.distinct()`) folds the group's rows to one value via `evalFieldValues`
    (the same evaluator the `by`/`size`/`pos` channel pipelines use) — this is
    the spelling for a group-total or group-mean label.
  - A **function** accessor is the raw escape hatch: it receives the whole
    leaf (the rows array) and returns whatever it wants, e.g.
    `(rows) => rows.length`.
- Serialization mirrors the mark-side `labelModifier`'s `tag` hook (the
  accessor-shape logic is factored into a shared `labelIRField` helper,
  checked in order string → field-expression → function): a string accessor
  becomes `tag.label = {accessor, ...options}`; a `field(...)` accessor
  serializes via its own `.toJSON()` (the `FieldExprWire` shape) into
  `tag.label = {accessor: {type: "field", name, ops?}, ...options}`;
  a function accessor warns and is dropped from the emitted IR (functions
  aren't serializable). The options are read through `withKindValues`, so a
  bare `Placement` kind (`placement: Placement.end`) is stored as its value; the
  emitter keeps only the `LABEL_OPTIONS` keys (`wireLabels` in `toJSON.ts`).
  `.translate()`'s wrapper has no tag of its own by
  default (the wrapped function is new), so `translateOperator` copies the
  base operator's wire tag (`wireOf`) onto the wrapper and stamps
  `tag.translate` — without that copy, a translated operator would silently
  serialize as the opaque `{type: "derive"}` fallback, losing both
  `translate` and any chained `.label()`. `translateMark` does the same for a
  mark (two translates add up), so a translated mark reaches the IR as its
  base mark's node with a `translate`.

`.transition(spec)` on the operator form (the build-in prototype, see
`src/animation/`) is built the same way. `dual` closes over a
`transitionState` that `.transition()` (`attachChainedMethod`) sets, and
the execution closure records it on the node `layout` builds
(`recordOperatorTransition`), so the build-in can read the operator's
arrangement of its children off the resolved tree. `translateOperator`
delegates `.transition()` to the base operator, as it does `.label()`. Which
phases can play depends on the chart's clock, so the build-in checks the
recorded phases when it reads them (`checkPhases`), including an arrangement
under a `time.sequence`, where it is not built yet. Animation is
JavaScript-only, so nothing reaches the IR.

An operator that follows each mark from one of its children to the next sets
`oneByOne` in its config (`time.sequence`), and so does the mark modifier that
acts on every mark inside what it is chained on (`.transition()`). An operator
with it chained on does the same. The marks
below are then built in the same registry read as `oneByOne`
(`LayerContext.matchedOneByOne`), so each is a node of its own.

## 8. The relationship with `createMark`

The two factories are siblings:

|                  | wraps                               | output                                    |
| ---------------- | ----------------------------------- | ----------------------------------------- |
| `createMark`     | a leaf shape (`Rect`, `Ellipse`, …) | a `Mark<T>` (one node from one datum)     |
| `createOperator` | a layout (`Spread`, `Scatter`, …)   | a dual-mode operator (one node from many) |

Both use channel annotations to encode opts; both produce mark types
supporting `.name(...)` and `.label(...)` chaining. That chaining is wired by
the **modifier factory** that also lives in this file — `ModifierConfig` +
`attachModifiers` — a single config-driven system shared by `nameableMark`
(combinator marks), `createMark` (leaf marks), and `makeRelatableMark`
(layer / Porter-Duff marks, which add `.relate()`). `.name(...)` also
stashes the passed name on the returned mark function via `stashLayerName`
(defined in `markResult.ts`, called by the `name` modifier's `tag` hook), so
[`.layer()`](/js/api/core/layer)'s producer-tier auto-naming can detect a
user-chained name without parsing the wire tag (`wireOf`). (An earlier
`ChartBuilder.connect()` method used this same stashed name; it was deleted
in favor of `.layer()`, which generalizes the pattern to every tier — see
[The Mark Factory](/internals/frontend/mark-factory#createrelationalmark-connectors-as-marks).)

`modifierMethod` also propagates any `__relationalFusable` tag from the base
mark onto the wrapped one (alongside the `__kind` tag it already carried) —
the blank-fusion descriptor `createRelationalMark` stamps on bag-form /
by-split-form relational marks (see
[The Mark Factory](/internals/frontend/mark-factory#blank-fusion-mark-r-opts-sugar)).
Without this, `ribbon(opts).name("area")` would lose the tag the moment
`.name(...)` wraps it in a new function, and `.mark(ribbon(opts).name("area"))`
would silently stop fusing. It carries the stashed `.name(...)` forward the same
way, so `.name("dots").transition(...)` or `.name("bars").label(...)` still
reads as named; without it, a tier that names its mark when the mark has no
name (`ensureNamedMark`, for a later `.layer()` tier or a `time.sequence`'s
transitions) would rename the mark and break `selectAll("dots")`.
The flow-step tag (`enclose(opts)`, `withFlowStep` in compose.ts) is carried
forward the same way, by `applyModifier` and `translateMark`, beside the
kind tag. `.flow()` wraps the final mark, so `enclose(opts).label("region")`
in `.flow(...)` labels each group's outline.
The `transition` modifier (`transitionModifier`, in `nameableMark`'s set)
tags nothing on the mark. It records the mark's effects on each produced node,
and every reader finds them there: the build-in, and under a `time.sequence`
the chart builder (`chainedUpdates`). So a spec chained on a mark inside
`time.history({ last }, [...])`, `spread({...}, [...])` or a `createMark`
component reaches them with no combinator having to pass it up.

A modifier's `apply` may return a promise, and the wrapped mark awaits it:
`relateModifier` does, because `.relate()` reifies its drawing clauses (marks
and operator calls) before it attaches them to the node.

A modifier's `apply(node, layerContext, datum, ...args)` receives the
**per-instance datum** the mark was called with — the same value the shape
factory saw — so a modifier can produce a _data-driven_ value rather than a
constant. `nameModifier` / `labelModifier` / `relateModifier` ignore it, but
`zOrderModifier` uses it: `.zOrder(value)` takes a `ZOrderValue<T> = number |
((datum: T) => number)` and, when handed a callback, calls it on this datum to
set each produced node's paint-order hint. That is what lets paint
order be data-driven (e.g. raise one category over the rest) without splitting a
mark into separately-named layers — the callback runs once per replicated
instance, and the [bake pass](/internals/layout/coord-flattening) already orders
each layer's children by `(zOrder, index)`. A constant hint round-trips through
the IR; a JS callback can't be serialized, so its `tag` hook drops it from the
emitted IR (the same as a function `.label` accessor).

A Python callback crosses as a bridge handle, which the deserializer rebuilds
as an accessor with only a batch form (`RESOLVE_ROWS`; see
[Frontend IR](/internals/frontend/serialization)). A `ModifierConfig` may
declare `resolveArgs` for such an argument, and `zOrderModifier` does: the
wrapped mark resolves the argument once per input it is called with (so an
expand mark's slices share one value), and `modifierMethod` also gives the
wrapped mark a form that resolves every link of its modifier chain over a
list of inputs at once. The split path calls it through `inputsResolver`
with the split's groups, right before it applies the mark to each group, so
a Python `zOrder` makes one bridge call per operator call, as the operator's
own channel accessors do. `hiddenModifier` (`.hidden(value = true)`, #1267)
works the same way: `value` is a boolean or a callback on the datum, resolved
per instance and through `resolveArgs`, and only a constant crosses the IR.
The two are made by one maker, `datumValueModifier(name, set, isConstant)`.
`.hidden()` sets the node's hidden flag and nothing else, so it has no
function form. `tooltipModifier` (`.tooltip(fields?)`, #1395) binds one
`call` object per chained call, so the chart can find every node one call
made; its `apply` records the box's rows and the node's key on each node
(`ast/tooltip/request.ts`), and its `tag` remembers the mark's wire, whose
channel options name the fields the mark draws.
`nameableMark` attaches one list of modifiers, `NAMEABLE_MODIFIERS` (`name`,
`label`, `zOrder`, `hidden`, `transition`, `tooltip`), and exports their method names as
`NAMEABLE_METHODS`, so a wrapper around a mark that must forward its chain
(the `image` mark's dimension-awaiting wrapper) forwards every one of them
from the same list. A mark that wraps marks forwards the same form by
one rule, `forwardInputsResolver`: a combinator over its children (`layer`,
the dual operators' combinator form, the compositing marks), a `.translate`,
the deserializer's scoped mark and its mark applied to a fixed input each
resolve their inner marks over the inputs they will apply them to, so a
batch accessor anywhere inside the mark an operator applies is still one
call. A mark whose inner marks have none gets no batch form, so it is
applied with no async step. A child list that is still a promise (`map(...)`)
cannot be read until the combinator is applied, so its children resolve per
input.

The **export terminals** — `render`, `toSVG`, `toSVGElement`, `save`,
`toDisplayList` — are the dual of modifiers: where a modifier mutates the
produced node and returns a chainable mark, a terminal _resolves_ the surface to
a final `GoFishNode` and calls through to that node's method, ending the chain.
They live in their own registry (`terminals.ts`): a `TERMINALS` list plus
`attachTerminals(target, resolveNode)`, where each surface supplies only its own
node-resolution strategy (a `withGoFish` promise resolves by awaiting). The
other surfaces go through the same list via `attachBuilderTerminals(target,
resolveForRender)`, which lets a surface also prepare the render options. Every
surface's `render` goes through `renderWithInteraction`, so a reactive read in
any spec registers, a chart's inside a combinator included (#1170): a
`wheel()` read in the `derive()` of a chart inside `spread([caption, chart])`
re-runs the whole resolve. A combinator mark resolves as a
root (`resolveMarkResult`, with `NO_ROWS`) and installs the build-in its own
`.transition({ enter })` asks for, reading the clock's `playing`/`at`.
`ChartBuilder` and `LayerBuilder` merge in the chart-level `axes`/`color` config,
and read the build-in clock's `playing`/`at` (which `TerminalMethods<Extra>` adds to
their options type). Every
resolve also sets `node.straightline` and `node.rebuild` on the resolved root:
the straightline spec it built, and the same resolve, for the same render pass,
as another straightline spec, which returns the tree and the render options
together. So a spec with `firstFit` choices, laid out once per straightline
spec it tries, gets a fresh tree for each try (see
[Choices](/internals/core/rendering#choices)). So the
set of
terminals is defined once — adding one (as `toDisplayList` was) touches a single
list and lands on every surface at once, instead of being hand-rolled per
surface (which previously left `toDisplayList` off the combinator surface and
off `LayerBuilder` entirely).

A second flavor, `attachTransformModifiers`, handles methods that map a mark to
a _different_ mark rather than mutating its nodes — e.g. `image(...).cut(opts)`
maps the image to an expand-kind `cut` mark (which slices the source into N
nodes 1:1 with data, built on the pure `cut(source, opts)` array primitive).
Because the transform replaces the mark before any node exists, it wraps the
existing `.name()`/`.label()` methods to re-apply itself, keeping `.cut`
available across a naming/labeling chain.

Expand marks consume a whole group at once, so the operator (traversal) form
hands them a single leaf containing all rows regardless of its own `split`
config. An expand mark therefore turns each group's rows into an _array_ of
nodes, whereas a `by`-grouped operator needs exactly one child node per group —
so an expand mark can't hang directly under a `by`-operator, and that case
throws. The fix is to interpose a layout operator between the grouping and the
expand mark (`.flow(spread({ by }), stack({ dir }))`): the inner operator
consumes the expand mark and collapses each group's slices into one node, which
the outer `by`-operator then arranges.

Naming-wise: `createOperator` is the frontend factory; the low-level helper
that produces `Spread`, `Scatter`, etc. is `createNodeOperator`
(`withGoFish.ts:297`). The "node" prefix reflects that it returns a function
whose output is a single `GoFishNode`, not the dual-mode shape that
`createOperator` returns.

## 9. Prior art

`createOperator` extends the per-component channel-grammar pattern from
**Encodable** (Wongsuphasawat, IEEE VIS 2020 —
[paper](https://arxiv.org/abs/2009.00722),
[code](https://github.com/kristw/encodable)) to layout operators. The
channel system maps onto Encodable's directly — see
[The Mark Factory](/internals/frontend/mark-factory)'s "Prior art" section for the
mark-level table. `createOperator` adds two pieces Encodable doesn't have:

| step                       | what it does                                          | Encodable analogue                                                                           |
| -------------------------- | ----------------------------------------------------- | -------------------------------------------------------------------------------------------- |
| `split`                    | partition the input data into ordered groups          | none — Encodable encodes a single component, not a layout                                    |
| `channels`                 | parse user opts into rendering parameters             | `Encoder` / `ChannelEncoder`                                                                 |
| `layout`                   | combine partitioned children into one node            | none — Encodable's encoders feed a renderer outside the grammar layer                        |
| `entry: true` channel flag | per-partition aggregation (e.g. mean x of each group) | extension; closest analogue is Encodable's per-channel scale resolution against grouped data |

The two-call-shapes design (combinator and operator/traversal) — where the
multiplicity comes from the marks array vs. the data partitions — is novel
to `createOperator`; Encodable doesn't address layout multiplicity.

## 10. Pointers

- The factory: `src/ast/marks/createOperator.ts`.
- Existing operators (each colocated with their low-level layout):
  - `spread` and `stack` — `graphicalOperators/spread.tsx`.
  - `scatter` — `graphicalOperators/scatter.tsx`.
  - `table` — `graphicalOperators/table.tsx`.
  - `group` — `graphicalOperators/group.ts` (sibling of `layer.tsx`,
    extracted to keep the chartBuilder ↔ createOperator import graph
    acyclic).
- The companion mark factory: [The Mark Factory](/internals/frontend/mark-factory).
- The `serialize` config field (the IR `type`, e.g. `"spread"`) attaches the produced operator's
  wire tag (`withWire`), which the frontend-IR emitter reads. The tag holds the
  options as the caller passed them, and the emitter keeps only the keys the
  operator's descriptor declares — see
  [Frontend IR (Serialization)](/internals/frontend/serialization).
- Encodable: paper [arxiv:2009.00722](https://arxiv.org/abs/2009.00722),
  source [github.com/kristw/encodable](https://github.com/kristw/encodable).
