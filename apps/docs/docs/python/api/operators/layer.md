---
order: 70
---

# layer

Overlays multiple children in the same coordinate space without any layout offset.

```python
from gofish import layer, rect, ellipse

layer([
    rect(w=100, h=80, fill="#9ecae1"),
    ellipse(w=60, h=60, fill="#fcae91"),
]).render()
```

Both shapes occupy the same space. The ellipse is drawn on top of the rectangle
because it appears second in the list.

## Signature

```python
layer(children, **options) -> Mark
```

The children are a positional list of marks; layout options are passed as
kwargs. A child may also be a nested `chart(...)`, a `.layer(...)` chain, or a
layer of charts, as in a chart's
[`mark(...)`](/python/api/core/mark#nested-chart-as-a-mark). `layer` always
returns the combinator mark, whatever its children are, so it renders on its
own or sits in a mark position. Children typically carry `.name(...)` tags so they can be referenced
from a [`.relate(...)`](/python/api/constraints/relate) callback or by a
sibling relational mark like [`line`](/python/api/marks/line) / `ref`.

## Parameters

::: gofish-ref layer
:::

A layer with `minimize` settles the [`best_fit`](/python/api/operators/best-fit)
choices and the wraps inside it by its own terms, on their own. See
[`Cost`](/python/api/cost).

## Alignment

`alignment` aligns the children on `x`, `y` or both, one anchor per axis. It is
shorthand for a [`.relate(...)`](/python/api/constraints/relate) with one
`Constraint.align` over every child, and a later `.relate(...)` replaces it. An
omitted axis leaves each child at its own origin.

```python
from gofish import layer, rect, Constraint

layer([
    rect(w=40, h=20),
    rect(w=80, h=60),
], alignment={"x": "middle", "y": "start"})
# is
layer([
    rect(w=40, h=20).name("a"),
    rect(w=80, h=60).name("b"),
]).relate(lambda a, b: [Constraint.align([a, b], x="middle", y="start")])
```

## Coordinate space

With `coord=`, the layer is the box of that coordinate space: its children are
drawn in it, and `axes` and `padding` apply to it.

```python
from gofish import layer, chart, stack, rect, Coord

layer([
    chart(seafood)
    .flow(stack(by="species", dir="x"))
    .mark(rect(w="count", fill="species")),
], coord=Coord.clock(), w=300, h=300)
```

## Z-ordering

By default, children are drawn in the order they appear in the list — later
children appear on top. You can override this with `.z_order(n)` on any child.
Children are sorted by z-order value before rendering; lower values are drawn
first (underneath). Children with the same z-order value keep their original
list order.

```python
from gofish import layer, rect, ellipse

layer([
    ellipse(w=60, h=60, fill="#fcae91").z_order(1),  # forced on top
    rect(w=100, h=80, fill="#9ecae1").z_order(0),     # forced underneath
])
```

`.z_order()` is available on every `Mark`. The chart-composing form of
[`layer`](/python/api/core/chart) (which overlays whole charts) exposes the
same control on a `ChartBuilder` as `.z_order()`.

## Notes

- This is the **low-level combinator-form** `layer`, which wraps an explicit list
  of marks and renders directly. To overlay whole charts — for example to draw
  one chart's marks on top of another and relate them with cross-chart
  constraints — use the chart-composing form [`layer([chart1, chart2])`](/python/api/core/chart),
  which composes `ChartBuilder` instances and accepts `.relate(...)`.
- Naming a child (`rect(...).name("a")`) makes it addressable from a
  `.relate(...)` callback and from a sibling
  [`line`](/python/api/marks/line) or [`ribbon`](/python/api/marks/ribbon) drawn over the same layer.
