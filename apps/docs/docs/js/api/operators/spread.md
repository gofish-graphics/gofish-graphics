---
order: 10
---

# spread

Partitions data by the `by` field and lays out one child per partition along an axis. The primary layout operator.

::: gofish

```js
gf.chart(seafood, { axes: true })
  .flow(gf.spread({ by: "lake", dir: "x" }))
  .mark(gf.rect({ h: "count" }))
  .render(root, { w: 400, h: 250 });
```

:::

## Signature

```ts
// Operator form (inside .flow):
spread({ by?, dir, spacing?, alignment?, glue?, baseline?, wrap?, slack?, ... })

// Combinator form (apply n marks to one datum):
spread({ dir, ... }, [m1, m2, ...])
```

## Parameters

::: gofish-ref spread
:::

## Examples

```ts
// Horizontal bar chart: one bar per "letter"
.flow(spread({ by: "letter", dir: "x" }))

// Vertical layout with fixed width per group
.flow(spread({ by: "category", dir: "y", w: 40 }))

// Combinator form: apply different marks to the same datum
spread({ dir: "x" }, [rect({ h: "v" }), text({ text: "n" })])
```

## Naming the axis with `dir`

`dir: "x"` and `dir: "y"` mean the first and second axis in any coordinate
space. `dir` also takes the names the enclosing coordinate space declares, so
under [`polar`](/js/api/coords/polar) you can write `dir: "theta"` or
`dir: "r"`, and under [`geo`](/js/api/coords/geo) `dir: "lon"` or `dir: "lat"`:

```ts
chart(data, { coord: Coord.polar() })
  .flow(spread({ by: "month", dir: "theta", spacing: 0 }))
  .mark(rect({ w: 0.5, h: "value" }));
```

`dir: "theta"` lays the months out exactly as `dir: "x"` does. A name the
enclosing space does not declare throws an error that lists the names it does.
[`stack`](./stack) takes the same `dir`.

On a full turn in `Coord.clock()` or `Coord.polar()`, an angular spread
with two or more groups reserves one more gap between the last group and
the first. With `spacing: fr(3)` and no explicit bar width, each bar takes
one quarter of its sector. A partial arc or a spread inside a sector has
gaps only between neighbors. A `Spacing.pitch` that is a share, such as
`Spacing.pitch(fr(1))`, also counts the last group to the first. A fixed one sets
the distance between anchors, and the rest of the turn is left after the last.

## Rows with `wrap` {#wrap}

`wrap: true` lets a spread along x start a new row between any two of its
children. Where it does is a [`bestFit`](/js/api/operators/best-fit) over every
way to break the row, settled by the [`minimize`](/js/api/cost) around it: by
default the largest scale, and then the fewest rows. `wrap: { w }` also limits
how wide a row may be, and `wrap: { cols }` puts that many children in each row
instead. The rows are under each other with no gap.

::: gofish

```js
gf.chart([
  { species: "Bluegill", count: 31 },
  { species: "Largemouth bass", count: 24 },
  { species: "Channel catfish", count: 18 },
])
  .flow(
    gf.derive((rows) => rows.flatMap((d) => gf.repeat(d, "count"))),
    gf.spread({ dir: "x", spacing: 0, wrap: true })
  )
  .mark(
    gf.rect({
      w: gf.fr(1),
      aspectRatio: 1,
      fill: "species",
      stroke: "white",
      strokeWidth: 1,
    })
  )
  .render(root, { w: 400, h: 160 });
```

:::

A child with an `aspectRatio` and one size, in `fr` or from data, keeps its shape,
and all of them are as large as fits. An inner spread is
one block of the outer one, and it may have a `wrap` of its own. `stack` does
not wrap, and a spread along y does not either. A spread
that wraps takes no `baseline`, which is a point on one row.

[`slack`](/js/api/slack) says where the room a row does not need goes.

## Path-aware `by` {#path-aware-by}

`by` accepts a **field name**, a **lodash path string**, a **function**, a
[`field(...)`](#field-expression-pipeline) accessor, or a
[`chunk(size)`](#chunk) key:

```ts
spread({ by: "species", dir: "x" }); // field name
spread({ by: "origin.country", dir: "x" }); // nested path
spread({ by: (r, i) => r.species, dir: "x" }); // function of the row and its position
spread({ by: field("species").sort(), dir: "x" }); // field(...) accessor
spread({ by: chunk(5), dir: "y" }); // consecutive rows, five to a group
```

## Without `by` {#without-by}

With no `by`, the split is by row identity: each row is its own group, keyed
by its position. The mark under it gets that group, a one-row array `[row]`,
just as it gets a group of rows under a `by` field. An item that is itself an
array is still one item, so it becomes `[item]`. The keys are positions, not
data, so they draw no axis and no labels.

## `chunk(size)` {#chunk}

`chunk(size)` groups consecutive rows: row `i` goes to group
`Math.floor(i / size)`. It is a bin of width `size` over row position, like
lodash `_.chunk`, Rust `chunks(n)` and Python `itertools.batched`. Like no
`by`, its keys name no field, so they draw no axis and no labels. `chunk(1)`
is the same split as no `by`.

```ts
chart(seafood)
  .flow(
    spread({ by: "lake", dir: "x" }),
    derive((d) => d.flatMap((row) => repeat(row, "count"))),
    spread({ by: chunk(5), dir: "y", reverse: true }), // rows of five units
    spread({ dir: "x" })
  )
  .mark(rect({ w: 8, h: 8, fill: "species" }));
```

The same bare field name works after a [`ref` / `selectAll`](/js/api/selection/ref)
selection. The stream items are then [`ref`](/js/api/marks/ref)s, not raw
records, but a ref is read through its [`.datum`](/js/api/marks/ref#datum) rows
automatically, so you still write `by: "species"`. Do **not** add a `datum.`
prefix: `by: "datum.species"` looks for a field named `datum` inside each row,
finds nothing, and puts every ref in one group.

### How `by` resolves on a ref (homogeneity collapse) {#homogeneity-collapse}

A ref's [`.datum`](/js/api/marks/ref#datum) is the **raw bag of rows** that
flowed into the node (an array; a fully-split leaf is a 1-row array). A
`by: "field"` path on a ref does **not** just `_.get` the field off the first
row — it **projects with homogeneity collapse**:

> `field` resolves to a scalar **iff every row in the node's bag agrees on that
> field**; otherwise it is `undefined` — the "this field is multi-valued here,
> grouping by it is ill-posed" signal.

This is exactly SQL's `ONLY_FULL_GROUP_BY` / functional-dependency rule: you may
only group by a column that is constant within each row-bag.

**Example.** After `selectAll("bars")` where each ref is a _lake_ aggregate of 5
species rows:

```ts
group({ by: "lake" }); // resolves — all 5 rows share one lake
group({ by: "species" }); // undefined — 5 distinct species; ill-posed
```

To group by a field that is multi-valued in the current bag, **disaggregate
first** (split the bag so each child is homogeneous in that field). A
fully-split cell (1 row) trivially collapses, so `by: "species"` works once each
node holds a single record. A function `by` gets the ref itself, not a row, so
it must read the bag through `r.datum` (an array) on its own.

To read _every_ value at a multi-valued path instead of collapsing to a scalar,
use [`pluck`](/js/api/selection/ref#pluck) — the un-collapsed counterpart of
`by`.

So a ribbon chart reads:

```ts
chart(selectAll("bars")) // stream of refs
  .flow(group({ by: "species" })) // bare field, read through each ref's rows
  .mark(ribbon({ opacity: 0.8 }));
```

## `spread` or `stack`

A `spread` keeps each child in a space of its own and puts `spacing` between
them. A [`stack`](./stack) adds its children's data amounts, so they share
one data axis on `dir`. A stack is for data: every part needs a data size on
`dir`, and a part sized in pixels or by its content is an error. Pixel boxes,
text, images and nested layouts only touch, so lay them out with
`spread({ spacing: 0 })`. `glue: true` makes a spread a stack, with the same
rule.

## Baselines

`baseline` sets where the spread puts its own 0, the point its parent lines
up with its other children. It takes a member of the
[`Baseline`](/js/api/baseline) family: `Baseline.start()`, `Baseline.end()`,
`Baseline.middle()` or `Baseline.at(part, point)`. The start of a spread is
the start of its first child, and its end is the end of its last child. The
gaps between children are part of the way from one to the other. Without
`baseline`, a spread's 0 is its start. `Baseline.wiggle()` is for `stack`
only, and on a spread it is an error.

A spread's baseline only places it. The spread keeps its space, a sequence
of separate spaces, so it draws no data axis along `dir`. Here each row's 0
is the middle of its Neutral bar, and the rows keep the gaps between their
bars:

```ts
chart(survey, {
  scales: { discrete: { color: likertColors } },
  axes: { x: false, y: true },
})
  .flow(
    spread({ by: "question", dir: "y" }),
    spread({
      by: "response",
      dir: "x",
      spacing: 3,
      baseline: Baseline.at("Neutral", 0.5),
    })
  )
  .mark(rect({ w: "count", fill: "response" }));
```

::: gofish example:diverging-likert-chart-with-gaps hidden
:::

A parent's `alignment: "start"`, `"middle"` or `"end"` draws the same
picture as giving each child that baseline and keeping the parent's
default, `alignment: "baseline"`.

## Field-expression pipeline {#field-expression-pipeline}

`field(name)` returns a chainable expression — a builder where each method
appends one op to an ordered pipeline. It works in two disjoint places:

- As `by` (a **domain** slot): `.sort(by?, order?)`, `.sort(values)` (an
  explicit order list), `.reverse()`, `.bin(partition?)`, and
  `.dropNulls()` decide **which groups exist and in what order**.
- As a mark or `size` channel value (a **value** slot): `.sum()`, `.mean()`,
  `.median()`, `.count()`, and `.distinct()` **fold a group's rows to one number**,
  overriding the channel's own default aggregation (sum for size, mean for
  position). `.map(fn)` and `.reduce(fn)` compute values with your own
  function ([below](#map-and-reduce)).

Mixing the two — an aggregate op on `by`, or a domain op on a value channel —
throws.

### `map` and `reduce` {#map-and-reduce}

```ts
field(name).map((x, i, xs) => y, { unit? })
field(name).reduce((xs) => result, { unit? })
```

`map` gives one new value per row: `fn(x, i, xs)`, where `xs` is all of the
group's values. Maps come before a reduce. On an operator's `size` channel, a
map with no reduce after it runs over the entries' values instead, as
`normalize` does. So does a map after a named method:
`field("n").count().normalize()` is each entry's share of the counts.

`reduce` runs once per group on the group's values. Its result is lifted by
its shape:

| The reduce returns          | The expression is                                                             |
| --------------------------- | ----------------------------------------------------------------------------- |
| a number                    | one value per group, for any value channel                                    |
| a [`Fun`](/js/api/core/fun) | one function of `t` per group, for the shape form of `ribbon` and `line`      |
| a record                    | an object with one method per member, read with `s.lo()`, each lifted in turn |
| an array                    | a type error and a run-time error; return a record instead                    |

A method member of a record keeps its arguments: `s.quantile(0.9)`. A channel
takes only a number or a function, so a record must be read down to one.
Nothing chains after a value: `field("v").reduce(f).sum()` is a type error
and a run-time error.

`unit` mirrors the result's shape. It is one unit for every number of the
result, or a record with a unit per member. A number whose unit is not
declared cannot be summed or stacked.

```ts
const box = field("body_mass_g").reduce(
  (xs) => {
    const s = [...xs].sort((a, b) => a - b);
    const q = (p: number) => quantile(s, p)!;
    return { lo: s[0], q1: q(0.25), median: q(0.5), q3: q(0.75), hi: s.at(-1) };
  },
  { unit: "g" }
);

chart(penguins)
  .flow(spread({ by: "species", dir: "x" }))
  .mark(
    layer([
      rect({ w: 1, y: box.lo(), y2: box.hi() }),
      rect({ w: 16, y: box.q1(), y2: box.q3() }),
    ])
  );
```

Each named method is a built-in callback, on the same path:

| Method         | Stands for                                              |
| -------------- | ------------------------------------------------------- |
| `.sum()`       | `reduce((xs) => Σ xs)`, missing values aside            |
| `.mean()`      | `reduce((xs) => Σ xs / n)`, missing values aside        |
| `.median()`    | `reduce((xs) => d3.median(xs))`, missing values aside   |
| `.count()`     | `reduce((xs) => xs.length)`, in the unit "count"        |
| `.distinct()`  | `reduce((xs) => new Set(xs).size)`, in the unit "count" |
| `.normalize()` | `map((x, i, xs) => x / Σ xs)`, a share of the whole     |

`.sum()` keeps the column's unit and checks that it adds up first. A map or a
reduce holds a JS function, so a spec that holds one does not serialize it.

`map` and `reduce` read one column. A computation over several columns, such
as a fit, belongs in [`derive`](/js/api/operators/derive)
([why](/internals/design/api-design#data-types)).

### Distribution members {#distribution-members}

A column can hold a distribution, a [`Dist`](/js/api/dist), instead of
numbers: `derive(kde("x"))` smooths each group's values into a kernel density
that the column then holds ([`kde`](/js/api/dist#kde)). A field of such a column reads the
distribution through these methods:

| Method         | Gives                                                                      |
| -------------- | -------------------------------------------------------------------------- |
| `.density()`   | a function of `t`: the distribution's density                              |
| `.domain()`    | a function of `t`: `t` itself, over the interval the density is drawn over |
| `.cdf()`       | a function of `t`: the share of the mass at or below `t`, a ratio          |
| `.quantile(p)` | one value per group: the inverse of the cdf at `p`                         |
| `.median()`    | one value per group: `.quantile(0.5)`                                      |
| `.mean()`      | one value per group: the distribution's mean                               |

A kernel density is in the column's count per unit, so the densities of
several groups add up and stack. `.domain()` is in the column's unit, so its
axis joins the column's. Every row of a group holds the same distribution;
different ones in one group are an error. In a cell of a
[`partition`](/js/api/operators/partition#a-distribution-s-cells) by the same field, each method reads the
distribution restricted to the cell. The other methods are an error on such
a column.

On a column of numbers, `.median()` and `.mean()` are the data's, and
`.density()`, `.domain()`, `.cdf()` and `.quantile(p)` are an error that
names `derive(kde("x"))`.

```ts
const mass = field("Body Mass (g)");

chart(penguins)
  .flow(stack({ by: "Species", dir: "y" }), derive(kde("Body Mass (g)")))
  .mark(ribbon({ x: mass.domain(), h: mass.density(), fill: "Species" }));
```

One method is neither: `.between(lo, hi, { closed })` returns a **row
predicate** for [`filter`](/js/api/operators/filter) rather than appending an op,
because a predicate never takes part in grouping, folding or scaling. For the
same reason it throws if the expression already carries ops.

```ts
// Keep the rows whose day falls in (100, 120]
.flow(filter(field("day").between(100, 120, { closed: "right" })))
```

`closed` is polars' `is_between` argument: `"both"` (the default), `"left"`,
`"right"` or `"none"`, choosing which ends of the interval are inclusive. The
comparison is by **value**, not by row count. `lo` and `hi` are plain numbers.

The same test on a bare value is exported as `between(v, lo, hi, { closed })`,
which is how a window follows a [`timer()`](/js/reactivity#timer-options): the
clock read goes in the predicate.

**Sort a stack's groups by another field's total**, instead of data order:

```ts
// Bars ordered ascending by their own total `value`
.flow(spread({ by: field("category").sort("value"), dir: "x" }))
.mark(rect({ h: "value" }))
```

Omit the `by` argument to sort by the group key itself; pass
`order: "desc"` for descending.

**Sort groups by an explicit order**, for a domain-specific sequence no
aggregate expresses (severity, calendar order, a fixed ranking):

```ts
// Weather categories in a fixed order, not alphabetical or by aggregate
.flow(stack({ by: field("weather").sort(["sun", "fog", "drizzle", "rain", "snow"]), dir: "y" }))
```

Groups whose key isn't in the list are appended after, in natural sort
order.

**Bin a field into cells** — a histogram, with no precomputed bins:

```ts
// One bar per half-point cell of `rating`, height = row count per cell
.flow(spread({ by: field("rating").bin(Binning.step(0.5)), dir: "x" }))
.mark(rect({ h: field("rating").count() }))

// One bar per month of the year, all Junes in one bar
.flow(spread({ by: field("date").bin(Calendar.month), dir: "x" }))
.mark(rect({ h: field("value").sum() }))

// One bar per month of each year, labeled "Jun 2015"
.flow(spread({ by: field("date").bin([Calendar.year, Calendar.month]), dir: "x" }))

// The months of each year: a month level and a year level on the axis
.flow(spread({ by: field("date").bin(Calendar.year).bin(Calendar.month), dir: "x" }))
```

`.bin(partition)` maps each value to its **cell**: an interval
`[start, end)` that holds its start and not its end. The partition is one of:

| Partition                                 | Cells                                                                                                                                                                                                                                                                                       |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| a [Calendar](/js/api/core/calendar) value | The calendar cells of a time column, in the column's zone. A level that is a part of a larger one gives its parts, a cycle: `Calendar.month` is the month of the year, so all Junes are one cell. `Calendar.year` and `Calendar.week` are parts of nothing and give cells of the time line. |
| a list of Calendar values                 | A product, `[Calendar.year, Calendar.month]`: one cell where one cell of each level meets one of the next (the June of 2015), labeled `"Jun 2015"`.                                                                                                                                         |
| `Binning.step(size)`                      | Cells `size` wide, starting at multiples of `size`.                                                                                                                                                                                                                                         |
| `Binning.thresholds(n)`                   | About `n` cells, with the step a numeric axis with `n` ticks uses. Default: `Binning.thresholds(10)`.                                                                                                                                                                                       |
| `Binning.thresholds([t1, t2, ...])`       | Cells cut at the given edges, with the smallest and largest values as the outer edges.                                                                                                                                                                                                      |

`Binning.step` and `Binning.thresholds` are members of the [`Binning`](/js/api/binning)
family. A thresholds partition includes its top edge, so the largest value
falls in the last cell. Each partition takes `.format((cell) => string)` for
its labels, as in `Binning.step(10).format((c) => String(c.start))`. A partition
with a format is JS-only, and serializing it is an error.

A second `.bin(...)` splits each cell of the first, a chain:
`.bin(Calendar.year).bin(Calendar.month)` gives the months of each year, and
each cell keeps the cell it was split from. See
[Calendar › Bins](/js/api/core/calendar) for which levels a product or a
chain combines.

The groups are the cells over the column's values in the **chart's data**
(or the result of the last `derive`), not over the rows of one group. So
every group of a nested split has the same cells in the same order, a cell
with no rows is kept as an empty group, and a count picks its step from the
chart's values. Ops after `.bin` reorder the cells. The mean of an empty
group has no value, so a mark whose color is that mean is not drawn, and
keeps its slot; a sum or a count of no rows is 0, and draws.

Each group's key is its cell. Its id is the cell's start, as text, or, for
a part of a cycle, its field values (`"6"` for June). An axis over cells
labels each cell (its edges, `"0.5–1"`, or the calendar label `"Jan"`),
with no ticks. A chained key adds a level per bin before the last, e.g.
years under months, each year label at the start of its run of months, just
past the divider between neighboring years. A part of a cycle covers the whole
cycle: an axis over the months of the year shows all twelve. See
[chart › Axes](/js/api/core/chart#axes) for the `levels` and `label.align`
options.

`spread` gives each cell an equal slot. To place each cell at its true width
on a continuous axis, use [`partition`](/js/api/operators/partition) with the same key.

**Drop rows with a missing/null grouping field**, before grouping:

```ts
// Rows with a null/undefined "genre" are excluded entirely, instead of
// forming their own "null" group
.flow(tile({ by: field("genre").dropNulls(), size: "worldwideGross" }))
```

**Override a channel's default aggregation:**

```ts
// The bar height is each species' MEAN weight, not the sum
.flow(spread({ by: "species", dir: "x" }))
.mark(rect({ h: field("weight").mean() }))
```

`.count()` and `.distinct()` are in the unit `"count"` (they're counts, not the
source field's own units).

## Space-filling spines (mosaic / marimekko)

`size: field(<name>).normalize()` turns a stack's entries into a
**space-filling spine**: each entry's size becomes its SHARE of the window
(the operator's own split entries, `v_e / Σv_e`), so the axis reads as a local
0–100% conditional distribution. It replaces the removed `normalize: true`
layout flag — `.normalize()` is a **data** transform on the `size` channel
(a windowed share, computed once up front), not a layout mode, so the same
field can drive both a cross-axis marginal size and the normalized fill with
no preprocessing.

That is exactly a mosaic. Nest two stacks on alternating axes: the outer sizes
each column by its raw total (`size: "count"` — the marginal), the inner
`size`s by each entry's share (the conditional). Both come off one raw
field — no per-cell aggregation or precomputed totals:

```ts
chart(passengers, { axes: true })
  .flow(
    // columns by class — width ∝ each class's count (marginal)
    stack({ by: "pclass", dir: "x", size: "count" }),
    // survival share within each column (conditional), filling height
    stack({ by: "survived", dir: "y", size: field("count").normalize() })
  )
  .mark(rect({ fill: "survived", stroke: "white", strokeWidth: 1 }))
  .render(container, { w: 400, h: 300 });
```

::: gofish example:titanic-survival-mosaic hidden
:::

`.normalize()` composes to any depth: a third alternating level gives a nested
mosaic (`class → sex → survived`). Because each level's stacking axis is a
local self-scaling region and the count is read raw everywhere, the marginal ×
conditional × … area factorization holds all the way down.

::: warning
Inner conditional axes are local scopes, so they don't yet render 0–1 tick
labels — only the outermost marginal axis is labeled.
:::
