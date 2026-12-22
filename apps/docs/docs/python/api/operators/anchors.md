---
order: 145
---

# anchors

Goes from marks to their anchors. For each incoming ref to a mark built with
[`.anchors(...)`](/python/api/core/mark#anchors), it gives the refs to the
anchors in that mark: all of them, or those of the set `name`. The refs keep
the order of the marks and, within a mark, the order of the anchors.

```python
from gofish import anchors, chart, flow, group, join, rect, ribbon, spread, stack

(
    chart(nodes)
    .flow(spread(by="depth", dir="x"), spread(by="name", dir="y"))
    .mark(
        rect(w=12, h="value").anchors(
            in_=flow(
                join(links, on={"name": "target"}), stack(by="id", dir="y")
            ).anchor(at="x-start", size="value"),
            out=flow(
                join(links, on={"name": "source"}), stack(by="id", dir="y")
            ).anchor(at="x-end", size="value"),
        )
    )
    .layer(
        chart()  # the nodes from the tier before
        .flow(anchors(), group(by="id"))
        .mark(ribbon(fill="source", opacity=0.45))
    )
)
```

Here each link has an anchor in its source's `out` set and one in its target's
`in` set. `group(by="id")` puts the two together, and the ribbon joins them.

## Signature

```python
anchors(name=None) -> Operator
```

## Parameters

::: gofish-ref anchors
:::

Returns an `Operator` for use inside [`.flow()`](/python/api/core/flow).

## Semantics

- **The marks it reads** are the incoming rows: the marks of the tier before,
  in a `.layer(...)` tier with no data of its own, or a
  [`select_all(name)`](/python/api/selection/ref).
- **Marks with no anchors** — it is an error when none of the marks was built
  with `.anchors`, or when none has the set `name`.
- **In `resolve`** — [`resolve`](/python/api/operators/resolve) takes the name of
  a set as its `anchors` option, e.g.,
  `resolve(["from"], from_=select_all("boxes"), anchors="out", key="key")`,
  so an edge table can name the anchors its lines end on.
