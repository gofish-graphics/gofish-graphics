---
title: legend
---

# legend

`legend(field, legend=None)` is the legend a field's scale would draw, as a node
to place by hand: beside the plot in a `spread`, or by a `.relate()` on a
layer around it. It reads the scale of the scope around it, as a chart of
[`domain(field)`](/python/api/legends/domain) does, and draws the member given, by
default the one the field's `scales` entry states, else the one its scale
gives.

```python
from gofish import Constraint, chart, layer, legend, rect, spread, stack

layer(
    [
        chart(seafood, w=320, h=220)
        .flow(spread(by="lake", dir="x"), stack(by="species", dir="y"))
        .mark(rect(h="count", fill="species"))
        .name("plot"),
        legend("species").name("key"),
    ]
).relate(
    lambda plot, key: [
        Constraint.distribute([key, plot], dir="x", spacing=24),
        Constraint.align([key, plot], y="start"),
    ]
).render()
```

## Signature

```python
legend(field, legend=None) -> Mark
```

`from gofish import legend` is this function, and `gofish.Legend` is the
[`Legend`](/python/api/legend) family.

## Parameters

::: gofish-ref legend
:::

Returns a mark. `.name(name)` names it for a `.relate()` on a layer around it.

`field` must name a color scale. A length's legend as a node is not
supported yet
([#1322](https://github.com/gofish-graphics/gofish-graphics/issues/1322)).

The chart's own legend block does not draw the field's legend again.

## See also

- [`Legend`](/python/api/legend), what a field's legend is.
- [`domain(field)`](/python/api/legends/domain), the rows of a scale, for a
  legend written as a chart.
