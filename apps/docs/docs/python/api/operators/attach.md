---
order: 85
---

# attach

Lays marks out along one edge of a mark. The first child is the mark. It is
laid out alone, and it makes the space. The other children are laid out along
its edge `at`, on its scale, and change nothing about it: the result has the
mark's box, space and claim.

Each of the other children is given a room as long as the edge and with no
width across it, and sits on the edge. `alignment` places it in the length of
the edge.

```python
from gofish import attach, rect, spread

attach(
    [
        rect(w=40, h=120, fill="#9ecae1"),
        spread(
            [rect(w=10, h=30, fill="#fdae6b"), rect(w=10, h=50, fill="#a1d99b")],
            dir="y",
            spacing=4,
        ),
    ],
    at="x-end",
    alignment="middle",
).render(w=200, h=200)
```

[`mark.anchors(...)`](/python/api/core/mark#anchors) is written with `attach`:
each set of anchors is attached to the mark at its edge.

## Signature

```python
attach(children, *, at, alignment=None) -> Mark
```

`children` is `[mark, *contents]`.

## Parameters

::: gofish-ref attach
:::

## Notes

- The mark needs straight named edges, such as a rect's. A mark with no edge
  `at` (a circle, an ellipse) is an error.
- A content's size along the edge is on the mark's scale: a content sized by
  a field takes the length that field's value has on the mark's axis. A
  content sized with `fr(1)` shares the edge's length.
- The contents do not take part in the mark's layout, so a sibling of the
  result sees the mark alone.
