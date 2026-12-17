---
title: legend
---

# legend

`legend(field, member?)` is the legend a field's scale would draw, as a node
to place by hand: beside the plot in a `spread`, or by a `.relate()` on a
layer around it. It reads the scale of the scope around it, as a chart of
[`domain(field)`](/js/api/legends/domain) does, and draws `member`, by
default the member the field's scale gives.

::: gofish

```js
gf.layer([
  gf
    .chart(seafood, { w: 320, h: 220 })
    .flow(
      gf.spread({ by: "lake", dir: "x" }),
      gf.stack({ by: "species", dir: "y" })
    )
    .mark(gf.rect({ h: "count", fill: "species" }))
    .name("plot"),
  gf.legend("species").name("key"),
])
  .relate(({ plot, key }) => [
    gf.Constraint.distribute({ dir: "x", spacing: 24 }, [key, plot]),
    gf.Constraint.align({ y: "start" }, [key, plot]),
  ])
  .render(root, { legend: false });
```

:::

## Signature

```ts
legend(field: string, member?: Legend.Legend): LegendBuilder;
```

## Parameters

| Parameter | Type            | Description                                                                                                           |
| --------- | --------------- | --------------------------------------------------------------------------------------------------------------------- |
| `field`   | `string`        | A key of `scales`: a declared unit's name, or the name of a column in no declared unit.                               |
| `member`  | `Legend.Legend` | A member of the [`Legend`](/js/api/legend) family. Omitted, `Legend.ramp()` for a gradient, else `Legend.swatches()`. |

Returns a node builder with `.name(name)`, which names the node for a
`.relate()` on a layer around it.

`field` must name a color scale. A length's legend as a node is not
supported yet
([#1322](https://github.com/gofish-graphics/gofish-graphics/issues/1322)).

The render root still draws its own legend block, so a figure that places a
field's legend by hand renders with `legend: false`.

## See also

- [`Legend`](/js/api/legend), what a field's legend is.
- [`domain(field)`](/js/api/legends/domain), the rows of a scale, for a
  legend written as a chart.
