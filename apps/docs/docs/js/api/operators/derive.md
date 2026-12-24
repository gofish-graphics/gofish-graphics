---
order: 130
---

# derive

Transforms data before it reaches the next operator or mark. The function receives the current data group and returns a new one.

::: gofish

```js
gf.chart(seafood, { axes: true })
  .flow(
    gf.derive((d) => d.filter((row) => row.species === "Salmon")),
    gf.spread({ by: "lake", dir: "x" })
  )
  .mark(gf.rect({ h: "count", fill: "steelblue" }))
  .render(root, { w: 400, h: 250 });
```

:::

## Signature

```ts
derive(fn);
```

## Parameters

`fn` (required, `(rows: readonly T[]) => U[] | Promise<U[]>`) receives the rows at
this point in the flow (inside `.flow()`, the current group's rows) and returns
the list of rows the rest of the pipeline sees. It returns a list even for one
row (`(d) => [d[0]]`). It may be `async`. To give the result column types,
`fn` returns [`typed`](/js/api/core/typed) rows.

The rows are read-only: `fn` returns new rows, and does not change the ones it
is given. Sorting or adding to the list throws a `TypeError`. To sort, copy the
list; to change a row, copy the row:

```ts
derive((rows) => [...rows].sort((a, b) => a.count - b.count));
derive((rows) => rows.map((r) => ({ ...r, count: r.count * 2 })));
```

When a [signal](/js/reactivity) changes, `fn` is called again if it reads the
signal or if its rows are new. See
[When the data is read again](/js/api/core/chart#when-the-data-is-read-again).

`derive` takes no options:

::: gofish-ref derive
:::

## Column types of the result

Each column of the returned rows is typed like chart data:

- A column whose values still fit the type it had in the input keeps that
  type. A time column of unchanged instants stays a time, and an ordered
  column whose values are still text or numbers keeps the order, so a
  value outside its levels is an error where the order is used.
- A column of `Date` values is a time in UTC.
- Any other column has no type. A `derive` that rewrites a date to `"Mar"`
  makes the column plain text.
- When `fn` returns `typed(rows, { values })`, an entry in `values`
  overrides these for its column and converts the values as chart data's
  does: an ISO 8601 string in a `Unit.time()` column becomes an instant.

A result that is one object, not an array, is typed as one row the same way.
A column of `Date` values that had a time type in the input keeps it, time
zone included. Fitting reads the values, not what they mean: a `derive`
that turns a time column into plain numbers, such as years, keeps the time
type, because any number is a valid instant
([#1089](https://github.com/gofish-graphics/gofish-graphics/issues/1089)).
Give the column its type with `typed`.

[`filter`](/js/api/operators/filter) carries the input's types over as they
are, since its rows are the input's rows.

```ts
// Monthly highs, months in calendar order
derive((rows) =>
  typed(monthlyHighs(rows), {
    values: {
      month: Unit({
        domain: Domain.discrete(MONTHS),
        traits: [Trait.ordered()],
      }),
    },
  })
);
```

## Examples

```ts
// Filter before spreading
.flow(
  derive(d => d.filter(row => row.year === 2020)),
  spread({ by: "category",  dir: "x" })
)

// Compute a per-group sum (after spread, d is scoped to one group)
.flow(
  spread({ by: "category",  dir: "x" }),
  derive(d => [{ ...d[0], total: sumBy(d, "value") }])
)

// Reshape wide-to-long
.flow(
  derive(d => d.flatMap(row => [
    { ...row, measure: "a", value: row.a },
    { ...row, measure: "b", value: row.b },
  ]))
)
```

## Data helpers

Helpers for the function `derive` takes:

- `normalize(rows, field)`: each row with `field` divided by the column's
  total.
- `repeat(row, field)`: the row, `row[field]` times.
- [`kde(column, { bandwidth })`](/js/api/dist#kde): the function itself.
  It gives one row whose `column` holds the rows' values smoothed into a
  kernel density, a [`Dist`](/js/api/dist), with the columns that are the
  same in every row.

```ts
// Each month's highs as a kernel density, cut at its own quintiles
.flow(
  spread({ by: "month", dir: "y" }),
  derive(kde("temp_max")),
  partition({ by: field("temp_max").bin(Binning.quantiles(5)), dir: "x" })
)
.mark(ribbon({ x: field("temp_max").domain(), h: field("temp_max").density() }))
```

## Units: keeping axes shared across a transform

A channel that encodes a column carries the column's **unit**. GoFish uses
units to decide when two axes may share a scale. A column with no declared
unit has an unknown unit, which shares an axis with any column, so the
columns a `derive` computes (`lo`, `hi`, a box plot's quartiles) share an
axis with no annotation. Two different declared units on one axis are an
error. See [`Unit`](/js/api/core/typed).

- **A column's type** (its declared quantity and unit, `HasQuantity` and
  `HasUnit`) rides the data array, so a column the input declares keeps it
  through `derive`.
- **An arbitrary `derive`** can declare the unit of a column it makes by
  returning `typed` rows:

  ```ts
  derive((rows) =>
    typed(quartiles(rows), { values: { lo: Unit("USD"), hi: Unit("USD") } })
  );
  ```

An axis is titled by the quantities of its columns (each column's name,
unless its type declares a quantity), then a declared unit in parentheses:
`"Pay (USD)"`. See [`typed`](/js/api/core/typed).

If an axis combines two different units, you have two remedies:

1. If the units really are the same, declare the same unit for both columns.
2. If the units really differ, give the inner chart an explicit `w`/`h` so it
   becomes a [self-contained scale region](/js/api/core/render#explicit-size-makes-a-self-contained-scale-region)
   and never shares that axis.
