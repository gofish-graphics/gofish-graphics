---
order: 50
---

# group

Partitions the data by a field and draws the partitions in one
[`layer`](/python/api/operators/layer), overlaid. Without `by`, each row is its
own group. `alignment` aligns the groups on both axes, as
[`layer`'s](/python/api/operators/layer#alignment) does. Pair it with another
operator — or a nested mark — to lay the groups out.

::: gofish example:grouped-bar-chart hidden
:::

```python
from gofish import chart, spread, group, stack, rect

chart(seafood, axes=True).flow(
    spread(by="lake", dir="x"),
    group(by="species"),
).mark(rect(h="count", fill="species")).render(w=400, h=300)
```

## Signature

```python
group(*, by=None, alignment=None, **options) -> Operator
```

## Parameters

::: gofish-ref group
:::

For the simple case — one ribbon or stream band per group, re-partitioning the
marks a chart already drew — reach for a bare `.layer(ribbon(...))` instead,
with no `by` at all: a ribbon or line fused over a chart's own flow splits at
the flow's own grouping by default (see [`ribbon`'s Default
grouping](/python/api/marks/ribbon#default-grouping)). `group()` is for nested
splits (composing with a connector's own `by`, or an explicit `by` override)
and for operator pipelines generally — anywhere you need a named per-partition
group without a connector mark driving the partitioning. `group`'s own `by` reads
refs when it runs after a `select_all`, and a ref is read through its rows, so the
bare field name works — `by="species"`:

```python
chart(select_all("bars")) \
    .flow(group(by="species")) \
    .mark(ribbon(opacity=0.8))
```

On a ref, a field resolves to a scalar only when every row in the ref's bag
agrees on that field (homogeneity collapse); otherwise it is `None`. See
[`spread` → path-aware `by`](/python/api/operators/spread#path-aware-by) for the
full explanation.

Returns an `Operator` for use inside [`.flow()`](/python/api/core/flow).

## How it works

`group` only **partitions** — it draws each partition's contents in a shared
layer but does not move the partitions apart, and with `alignment` it lines
them up on an anchor. Use it when a later operator (or the
mark itself) is responsible for layout, or when you need the grouping boundary
for scales and color.

## Notes

- For most charts, [`spread`](/python/api/operators/spread) or
  [`stack`](/python/api/operators/stack) — which partition **and** position — are
  what you want. Reach for `group` when you need the partition without the
  layout.
- Without `by`, each row is its own group:
  `group(alignment={"x": "middle", "y": "start"})` overlays one mark per row,
  sharing a center on x and a bottom on y.
