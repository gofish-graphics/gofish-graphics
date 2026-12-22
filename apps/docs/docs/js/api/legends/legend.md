---
title: legend
---

# legend

`legend(field, legend?)` is the legend a field's scale would draw, as a node
to place by hand: beside the plot in a `spread`, or by a `.relate()` on a
layer around it. It reads the scale of the scope around it, as a chart of
[`domain(field)`](/js/api/legends/domain) does, and draws the member given, by
default the one the field's `scales` entry states, else the one its scale
gives.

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
  .render(root);
```

:::

## Signature

```ts
legend(field: string, legend?: Legend.Legend): Mark;
```

## Parameters

::: gofish-ref legend
:::

Returns a mark. `.name(name)` names it for a `.relate()` on a layer around it.

`field` must name a color scale. A length's legend as a node is not
supported yet
([#1322](https://github.com/gofish-graphics/gofish-graphics/issues/1322)).

The chart's own legend block does not draw the field's legend again.

## See also

- [`Legend`](/js/api/legend), what a field's legend is.
- [`domain(field)`](/js/api/legends/domain), the rows of a scale, for a
  legend written as a chart.
