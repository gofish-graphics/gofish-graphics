---
title: Legend
---

# Legend

The `Legend` family holds what a field's legend can be. A legend is the value
of the `legend` part of the field's entry in a chart's
[`scales`](/js/api/core/chart#scales). The chart that owns the field's scale
draws it in its legend block, which the chart's own
[`legend`](/js/api/core/chart#legend) option places.

::: gofish

```js
gf.chart(seafood, {
  w: 320,
  h: 220,
  legend: { side: "top" },
  scales: {
    species: { legend: gf.Legend.swatches({ dir: "x", title: "Species" }) },
  },
})
  .flow(
    gf.spread({ by: "lake", dir: "x" }),
    gf.stack({ by: "species", dir: "y" })
  )
  .mark(gf.rect({ h: "count", fill: "species" }))
  .render(root);
```

:::

## Signature

```ts
Legend.swatches; // or Legend.swatches({ dir?, title?, mark? })
Legend.ramp; // or Legend.ramp({ dir?, title? })
Legend.bracket; // or Legend.bracket({ title? })
```

No legend has a required option, so each member is a legend as it is, and
calling it sets options: `Legend.ramp` and `Legend.ramp()` are the same
legend. A legend is a plain object, `{ kind, ...params }`, of type
`Legend.Legend`, for example `{ kind: "swatches", dir: "x" }`. The same object
is the legend's wire form; a swatch's `mark` crosses as that mark's IR.

The family is also a module of its own:

```ts
import { Legend } from "gofish-graphics";
import { swatches } from "gofish-graphics/legend"; // the same value as Legend.swatches
```

## Members

| Member              | What it draws                                                        | Default for             |
| ------------------- | -------------------------------------------------------------------- | ----------------------- |
| `Legend.swatches()` | One sample per value, painted through the scale, beside its text.    | a palette               |
| `Legend.ramp()`     | A strip of the gradient over the whole domain, with its round ticks. | a gradient              |
| `Legend.bracket()`  | A bracket of one round amount of a length, with the amount's text.   | a length with no origin |

Each member is a chart over the field's scale, made once the render has fixed
the scale: `Legend.swatches()` is a chart of
[`domain(field)`](/js/api/legends/domain), one row per value, and
`Legend.ramp()` a chart of `domain(field).sample(40)` beside a chart of
`domain(field).ticks()`. Its rows read the scale and add nothing to it.

The sample of `Legend.swatches()` follows the plot. When every mark the field's
scale paints is a circle, it is a circle, and when every one is a line, a short
line, painted on the channel the marks are (a hollow circle stays hollow) in the
fixed style they share: a stroke's width and dash, an opacity, a pattern. A
fill the marks differ in is the field's color, and any other part they differ in
is left out. For any other mark, or marks of two kinds, it is a square. `mark` replaces it.

With no `legend` in the field's entry, the field gets the member its scale's
kind gives. `legend: false` draws none, and the marks keep their colors and
sizes. In place of a member, the slot also takes a chart, a mark or a node,
which is drawn where the member would be. None of these has a wire form yet.

A field states one legend. When it drives both a color and a length (a stream
colored by its lengths), the member stated is the only one drawn, for the
scale of its kind. A member with no scale of its kind to draw is an error.

```ts
chart(rows, {
  scales: {
    series: { legend: false },
    count: { legend: Legend.bracket({ title: "unemployed (thousands)" }) },
  },
});
```

## `Legend.swatches()`

::: gofish-ref Legend.swatches
:::

## `Legend.ramp()`

::: gofish-ref Legend.ramp
:::

## `Legend.bracket()`

::: gofish-ref Legend.bracket
:::

## See also

- [`legend(field)`](/js/api/legends/legend), a field's legend as a node to
  place by hand.
- [`domain(field)`](/js/api/legends/domain), the rows of a scale, for a
  legend written as a chart.
