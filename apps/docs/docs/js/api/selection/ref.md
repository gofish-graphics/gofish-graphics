# ref / selectAll

`ref` is the single reference noun in GoFish, and it works in two positions:

- **Inline in a layout** — `ref("a")` inside a
  [`.relate()`](/js/api/constraints/relate) clause, `ref(token).row[2]` anywhere
  — it resolves at layout time against the name tree, hygienically scoped (see
  [scoping](#hygienic-scoping)). This is the [`ref`](/js/api/marks/ref) mark.
- **As chart data** — `chart(ref("maxBar")).mark(text(...))` — it resolves at
  build time against the named-layer registry to a list of one ref, the node
  registered under that name. Like all chart data it is a list; being singular
  is a check that exactly one node matched.

`selectAll(name)` is the **plural** chart-data verb: it returns an **array of
refs**, one per node a named mark produced (node-unit; aggregate or not, no
flattening). Pass either form as the data argument to a second
[`chart()`](/js/api/core/chart) call to build overlays and connectors.

Think of `selectAll` as the DOM's `querySelectorAll` (always a collection) and
`ref(name)`-as-data as `querySelector` (the one-or-bust singular).

::: gofish

```js
const lakeTotals = Object.entries(_.groupBy(seafood, "lake")).map(
  ([lake, items]) => ({
    lake,
    count: items.reduce((sum, item) => sum + item.count, 0),
  })
);

gf.layer([
  // Step 1: name the mark
  gf
    .chart(lakeTotals)
    .flow(gf.spread({ by: "lake", dir: "x" }))
    .mark(gf.rect({ h: "count" }).name("bars")),

  // Step 2: selectAll those nodes as data for a connector
  gf
    .chart(gf.selectAll("bars"))
    .mark(gf.line({ stroke: "coral", strokeWidth: 2 })),
]).render(root, { w: 400, h: 250, axes: true });
```

:::

## Signature

```ts
ref(name: string): GoFishRef;                // singular; see ref mark for all forms
selectAll(layerName: string | Token): SelectAll; // one ref per matching node
selectAll(layerName).a.b;                    // the nodes a path finds in each
chart([selectAll("a"), selectAll("b")]);     // one selection after another
```

`ref` has several other inline forms (Token, path, direct node) — see the
[`ref` mark](/js/api/marks/ref) for the full signature. This page covers its use
as chart data alongside `selectAll`.

## Parameters

| Parameter   | Type              | Description                                                                            |
| ----------- | ----------------- | -------------------------------------------------------------------------------------- |
| `name`      | `string`          | The name of the layer to reference (registered via `.name()` on a mark or an operator) |
| `layerName` | `string \| Token` | The name `selectAll` gathers: a string, or a `createName` token given to `.name()`     |

## Singular as data: exactly one

When you pass `ref(name)` as chart data it must resolve to **exactly one** node:

- **Zero matches → error.** Nothing was registered under that name in scope.
- **More than one match → error**, with a hint to use `selectAll(name)` instead.
  A named mark that produced several nodes is a collection, and the singular
  reference refuses to silently pick one.

```ts
gf.layer([
  gf
    .chart(data)
    .flow(/* ... */)
    .mark(gf.rect({ h: "total" }).name("kpi")),
  // ref("kpi") as chart data: a list of one ref; throws on 0 or >1 nodes
  gf.chart(gf.ref("kpi")).mark(gf.text({ text: "peak" })),
]);
```

## Node-unit selection

`selectAll` selects at **node granularity**: one ref per node the named mark
produced, never flattened and never merged. Each ref points at a placed node, so
overlay marks position themselves relative to it, and `ref.datum` is **that
node's data bag**.

```ts
gf.chart(gf.selectAll("bars")).flow(
  // bars: GoFishRef[]; bar.datum: the raw row-bag behind one bar
  gf.derive((bars) => bars.filter((bar) => bar.datum.length > 1))
);
```

See [`ref.datum`](/js/api/marks/ref#datum) for what the bag contains (a 1-row
array for a fully-split leaf, all the partition's rows for an auto-summed
aggregate).

An operator can be named too. `spread({ by: "lake", dir: "x" }).name("lakes")`
files each group the spread makes under `"lakes"`, so `selectAll("lakes")` is
one ref per lake, and `ref.datum` is that lake's rows. A callout on one group:

```ts
chart(seafood)
  .flow(
    spread({ by: "lake", dir: "x" }).name("lakes"),
    stack({ by: "species", dir: "y" })
  )
  .mark(rect({ h: "count", fill: "species" }))
  .layer(
    chart([{ ref: "Lake B", note: "most fish" }])
      .flow(resolve(["ref"], { from: selectAll("lakes") }))
      .mark((rows) =>
        layer(
          rows.map((r) =>
            spread({ dir: "y", spacing: 4, alignment: "middle" }, [
              text({ text: r.note }),
              r.ref,
            ])
          )
        )
      )
  );
```

See [`.name()` on operators](/js/api/core/mark#operator-name).

## Paths {#paths}

`selectAll(name).a.b` is the plural of [`ref(token).a.b`](/js/api/marks/ref).
Each segment steps into every node selected so far and keeps every node it
finds. A string segment is a name in the node's scope: a part a
[`createMark`](/js/api/core/mark) component named with `createName`, or
a set of its [anchors](/js/api/core/mark#anchors). A number is the child at that
position.

```ts
gf.chart(nodes)
  .flow(
    gf.spread({ by: "depth", dir: "x" }),
    gf.spread({ by: "name", dir: "y" })
  )
  .mark(
    gf
      .rect({ w: 12, h: "value" })
      .anchors({
        in: gf
          .flow(
            gf.join(links, { on: { name: "target" } }),
            gf.stack({ by: "id", dir: "y" })
          )
          .anchor({ at: "x-start", size: "value" }),
        out: gf
          .flow(
            gf.join(links, { on: { name: "source" } }),
            gf.stack({ by: "id", dir: "y" })
          )
          .anchor({ at: "x-end", size: "value" }),
      })
      .name("nodes")
  )
  .layer(
    gf
      .chart([gf.selectAll("nodes").out, gf.selectAll("nodes").in])
      .flow(gf.group({ by: "id" }))
      .mark(gf.ribbon({ fill: "source", opacity: 0.45 }))
  );
```

- **Order** — the nodes keep the order of the nodes they were found in and,
  within one, tree order.
- **A missing name** — a node with no such name gives nothing. When none of
  the nodes has it, it is an error that lists the names there are.
- **`.path(...segments)`** — `selectAll("nodes").path("in")` is
  `selectAll("nodes").in`. A name that a ref uses itself, such as `name`, needs
  `.path("name")`.

## Lists of selections {#lists}

`chart([selectAll("days").down, selectAll("moods").up])` is the nodes of each
selection, one after another. Every item of the list is a `selectAll(...)`.

## Why a ref, not a "selection"?

GoFish models a selection as a plain array of [`ref`](/js/api/marks/ref)s rather
than a bespoke selection object, and this is deliberate:

- **A ref is structurally a one-element selection.** `ref(name)` (one ref) and
  `selectAll` (an array of refs) are the singular/plural of the very same noun,
  so there is nothing new to learn — the ref you get from a selection behaves
  exactly like a ref you wrote by hand inline.
- **Geometry is decoupled from data.** A ref points at a placed node; you read
  its placement off the ref (that is how `line`/`ribbon` draw) and its bound datum
  via [`ref.datum`](/js/api/marks/ref#datum). Selecting does not flatten or
  reshape your data.
- **Batch operations live in `.flow`, not on the noun.** Unlike D3, where the
  selection object owns `.data()`, `.attr()`, `.filter()`, etc., GoFish keeps a
  selection inert. To partition, re-key, or re-encode a selection you run it
  through operators in `.flow` (e.g. `group`, `spread`) — see
  [path-aware `by`](#path-aware-by-after-a-selection) below.

## Hygienic scoping {#hygienic-scoping}

Layer-name lookup is **hygienic**: a name registered via `.name()` is visible
only within its scope and does **not** cross component boundaries. A name
registered on a mark inside a [`createMark`](/js/api/core/mark) component is
internal to that component — it is not selectable from outside. This is the same
component-boundary rule that string-name `ref` resolution always followed
inline, so the inline-layout and chart-data lookup paths now share one scoping
rule.

Within that boundary, chart data follows the same widening rule as inline `ref`: the lookup starts at the scope the chart is built in, searches the scopes nested in it, nearest first, then widens one enclosing scope at a time. Every `layer` is a scope. The nearest scopes that have the name all contribute, so a mark repeated per row or per cell carries one name: a `selectAll` outside a `spread` gathers every cell's marks, and one inside a cell finds its own. The singular form reports how many marks it matched when there is more than one. Inline, a string `ref` (and a `.relate()` operand) takes the nearest match to the layer that relates it; see the [`ref`](/js/api/marks/ref) mark.

## Inline `selectAll` is not supported yet

`selectAll` is a chart-data verb only. Using it inline inside a layout throws —
pass it as the data argument to a `chart()` instead. (Inline plural references
may arrive later; for now use a named layer + `selectAll` as data.)

## Connectors take `selectAll` directly

[`line`](/js/api/marks/line) and [`ribbon`](/js/api/marks/ribbon) consume an array
of refs and read placed geometry off them, so feed them `selectAll`:

```ts
gf.chart(gf.selectAll("points")).mark(gf.line({ stroke: "black" }));
```

When the connector traces a chart's _own_ marks, chaining
[`.layer()`](/js/api/core/layer) with a bare connector mark (or with `by`) is
sugar for this two-layer `selectAll` recipe — only reach for `selectAll` by
hand to connect _another_ chart's marks.

## Path-aware `by` after a selection {#path-aware-by-after-a-selection}

After `selectAll`, the stream items are refs, not raw records. Operators' `by`
option reads a ref through its [`.datum`](/js/api/marks/ref#datum) rows, so you
write the same bare field name you would on raw records:

```ts
gf.chart(gf.selectAll("bars"))
  .flow(gf.group({ by: "species" })) // not "datum.species"
  .mark(gf.ribbon({ opacity: 0.8 }));
```

On a ref, a field resolves to a scalar **only if every row in the ref's bag
agrees on that field** (homogeneity collapse — SQL's `ONLY_FULL_GROUP_BY` rule);
otherwise it is `undefined`. So `by: "lake"` works on lake-aggregate bars (all
rows share a lake) but `by: "species"` does not until you disaggregate. See
[`spread`](/js/api/operators/spread#path-aware-by) for the full explanation.

## `pluck(source, path)` — every value at a path {#pluck}

Where `by`'s path projection **collapses** a row-bag to a single scalar (and goes
`undefined` when the bag disagrees), `pluck` is its un-collapsed counterpart: it
returns the full set of **distinct values** present at a path — "every possible
value here."

```ts
import { pluck } from "gofish-graphics";

pluck(ref, "species"); // → ["Bass", "Trout", ...] (distinct across the bag)
```

`source` may be a [`ref`](/js/api/marks/ref) (reads its
[`.datum`](/js/api/marks/ref#datum) bag), a row array, or a single row. Reach for
`pluck` when a field is multi-valued in the current bag and you want to enumerate
its values rather than group by it — the case where `by: "field"` would
resolve to `undefined`.

## `project(source, path)` — the single value at a path {#project}

`project` is the **collapsing** counterpart to `pluck`: it returns the one value
at a path **when the bag agrees on it** (the same homogeneity collapse `by`
performs), and `undefined` otherwise. Where `pluck(ref, "site")` gives you the
whole multiset `["Morris"]`, `project(ref, "site")` gives you `"Morris"`
directly — no indexing.

```ts
import { project } from "gofish-graphics";

project(ref, "site"); // → "Morris"  (undefined if the bag disagrees on "site")
```

Reach for `project` to read a field off the datum a mark is bound to — for
example inside a [`.zOrder(d => …)`](/js/api/core/mark#modifiers) callback, where
`d` is the bag of refs flowing into the mark:

```ts
const isEmphasized = (site: unknown) =>
  site === "Morris" || site === "Grand Rapids";

area({ opacity: 0.7 }).zOrder((d) =>
  isEmphasized(project(d, "site")) ? 1 : 0
);
```

`source` accepts the same inputs as `pluck` (a `ref`, a row array, or a single
row).

::: info JavaScript only
`project` is exported from the JS package (`gofish-graphics`). The Python wrapper
does not expose it yet.
:::
