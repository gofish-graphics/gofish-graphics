---
order: 86
---

# bestFit

A choice among alternatives that are all compared. The render draws the
alternative whose layout costs the least, by the
[`minimize`](/js/api/cost) of the chart or layer around it.

::: gofish

```js
const circles = [46, 31, 24].map((n) =>
  gf.circle({ r: gf.datum(n), fill: "steelblue" })
);

gf.layer([
  gf.bestFit([
    gf.spread({ dir: "x", spacing: 8 }, circles),
    gf.spread({ dir: "y", spacing: 8 }, circles),
  ]),
]).render(root, { w: 400, h: 140 });
```

:::

At 400 by 140 pixels the circles are largest in a row. At 140 by 400 pixels they
are largest in a column:

::: gofish

```js
const circles = [46, 31, 24].map((n) =>
  gf.circle({ r: gf.datum(n), fill: "steelblue" })
);

gf.layer([
  gf.bestFit([
    gf.spread({ dir: "x", spacing: 8 }, circles),
    gf.spread({ dir: "y", spacing: 8 }, circles),
  ]),
]).render(root, { w: 140, h: 400 });
```

:::

[`firstFit`](/js/api/operators/first-fit) draws the row at both sizes, since a
row of circles can shrink until it fits. In the tall one the largest circle then
has a radius of 28 pixels, not 70:

::: gofish

```js
const circles = [46, 31, 24].map((n) =>
  gf.circle({ r: gf.datum(n), fill: "steelblue" })
);

gf.layer([
  gf.firstFit([
    gf.spread({ dir: "x", spacing: 8 }, circles),
    gf.spread({ dir: "y", spacing: 8 }, circles),
  ]),
]).render(root, { w: 140, h: 400 });
```

:::

## Signature

```ts
bestFit([alternative, ...], { by? });
bestFit(values, (value, i) => alternative, { by? });
```

`bestFit` returns a value. It goes where one of its alternatives would go, in
the same places as [`firstFit`](/js/api/operators/first-fit): a chart's
options, a mark position, an axis's `label` or `label.angle`, and a label's
`placement`. Anywhere else it is an error.

`bestFit(values, make)` is `bestFit(values.map(make))`.

`by` names a field, as in [`spread`](/js/api/operators/spread#path-aware-by).
Marks with the same value of the field share a decision.

## Which alternative is best

`minimize` is a list of terms. The first term is compared first, and a later term
only breaks the ties of the ones before it. When every term is a tie, the
earlier alternative is drawn. The default is
`[Cost.overflow(), Cost.overlap(), Cost.shrink(), Cost.rows()]`: nothing past its
room, then no label over another, then the largest scale, then the fewest rows.

With the rows ahead of the scale, category labels slant where they would
otherwise wrap onto a second row and leave the bars longer:

```ts
chart(fish, {
  minimize: [Cost.overflow(), Cost.overlap(), Cost.rows(), Cost.shrink()],
  axes: {
    x: { label: bestFit([{ wrap: true }, { angle: -45 }, { angle: -90 }]) },
  },
});
```

A [`chart`](/js/api/core/chart) or a [`layer`](/js/api/operators/layer) that
states `minimize` settles the choices and wraps inside it by its own terms. What is
around it cannot change them, and is charged for what is drawn there. One that states
none is settled together with what is around it.

## One decision per call {#one-decision-per-call}

Each call to `bestFit`, or to `firstFit`, is one decision. Where the call is
written says how many there are:

| Written                                              | Decisions                                                 |
| ---------------------------------------------------- | --------------------------------------------------------- |
| `placement: bestFit(["inset-left", "outset-right"])` | one for the chart                                         |
| `placement: bestFit([...], { by: "species" })`       | one for each species                                      |
| `placement: (d) => bestFit([...])`                   | one for each bar, since the function is called for each   |
| `placement: bestFit([(d) => ..., "outset-right"])`   | one for the chart, whose first alternative reads the data |

`d` is the rows of the bar. A function may return a different list for each
bar.

::: gofish example:labels-inside-or-after-bars
:::

```ts
// All the labels inside, or all after.
rect({ w: "count" }).label("species", {
  placement: bestFit(["inset-left", "outset-right"]),
});

// Each species on its own.
rect({ w: "count" }).label("species", {
  placement: bestFit(["inset-left", "outset-right"], { by: "species" }),
});

// Each bar on its own, with its own list.
rect({ w: "count" }).label("species", {
  placement: (d) =>
    d[0].count > 10 ? bestFit(["inset-left", "outset-right"]) : "outset-right",
});

// One decision, between a rule that reads the data and a fixed place.
rect({ w: "count" }).label("species", {
  placement: bestFit([
    (d) => (d[0].count > 10 ? "inset-left" : "outset-right"),
    "outset-right",
  ]),
});
```

A mark position works the same way: `.mark(bestFit([...]))` is one decision,
and `.mark((d) => bestFit([...]))` is one for each call of the function. A call
inside an alternative of another is decided only with that alternative.

## Notes

- **Wraps.** The `wrap` of a spread, a text and an axis `label` is a `bestFit`
  over every way to break the row, and is decided together with the other
  choices around it.
- **Many choices.** Rows, columns, labels beside bars and axis labels are
  settled together without laying out each combination. Where a choice cannot
  be settled that way, e.g., under a coordinate transform, the alternatives are
  laid out and compared, at most 64 of them for one
  `minimize`. Past that the best of the ones laid
  out is drawn, with a warning.
- **Rendering.** As with `firstFit`, a spec with choices must be rendered from
  a chart, a mark, or a component thunk passed to
  [`gofish()`](/js/api/core/render).
- **Serialization.** A `bestFit` crosses to the IR as
  `{ type: "bestFit", alternatives, by? }`. A `by` that is a function has no IR
  form.
