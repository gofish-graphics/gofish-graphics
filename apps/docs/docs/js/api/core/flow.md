# flow

Applies one or more operators to the data pipeline. Operators are composed left-to-right.

## Signature

```ts
.flow(...operators)
```

## Parameters

| Parameter   | Type         | Description                                |
| ----------- | ------------ | ------------------------------------------ |
| `operators` | `Operator[]` | One or more operators to apply to the data |

Returns a new `ChartBuilder` — `flow` is immutable.

## Example

```ts
chart(data)
  .flow(
    derive((d) => d.filter((row) => row.year === 2020)),
    spread({ by: "category", dir: "x" })
  )
  .mark(rect({ h: "value" }));
```

## Reusable flow fragments

Use `compose` to package a sequence of operators as one reusable operator.
The operators retain the same left-to-right order they have in `.flow()`:

```ts
const waffle = ({ count, chunkSize, dir }) =>
  compose(
    derive((rows) => rows.flatMap((row) => repeat(row, count))),
    spread({ by: chunk(chunkSize), dir, reverse: true }),
    spread({ dir: dir === "x" ? "y" : "x", alignment: "end" })
  );

chart(batches)
  .flow(
    spread({ by: "category", dir: "x", alignment: "end" }),
    waffle({ count: "count", chunkSize: 10, dir: "y" })
  )
  .mark(bottleUnit);
```

Composed fragments may be nested. `compose()` with no arguments is an identity
operator. When a fragment is added to `.flow()`, GoFish expands it into its
constituent operators, so a composed flow behaves exactly like the same
operators written out one by one.

## `anchor(...)` and `flow(...).anchor(...)` {#anchor}

`flow(...operators)` is `chart().flow(...operators)`: a chart with no data of
its own, which takes the rows of the place it sits in.

`.anchor({ at, size?, alignment? })` ends such a flow in anchors, for a mark's
[`.anchors({ ... })`](/js/api/core/mark#anchors). An anchor is a hidden mark (a
[`blank`](/js/api/marks/blank)) that connectors end on. With no flow,
`anchor({ at, size?, alignment? })` is one anchor for the whole mark. Neither
is a chart or a mark on its own.

```ts
rect({ w: 12, h: "value" }).anchors({
  in: anchor({ at: "x-start" }),
  out: flow(
    join(links, { on: { name: "source" } }),
    stack({ by: "id", dir: "y" })
  ).anchor({ at: "x-end", size: "value", alignment: "middle" }),
});
```

| Parameter   | Type                                           | Description                                                                                            |
| ----------- | ---------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| `at`        | `"x-start" \| "x-end" \| "y-start" \| "y-end"` | The edge of the mark the anchors are laid out along, as in [`attach`](/js/api/operators/attach)        |
| `size`      | `number \| string \| fr`                       | Each anchor's length along the edge: its `h` on an x edge, its `w` on a y edge. Omitted, it is a point |
| `alignment` | `"start" \| "middle" \| "end"`                 | Where the anchors sit in the length of the edge, as in `attach`. Default `"start"`                     |

The flow's chart draws no axes.
