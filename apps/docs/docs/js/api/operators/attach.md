---
order: 85
---

# attach

Lays marks out along one edge of a mark. The first child is the mark. It is
laid out alone, and it makes the space. The other children are laid out along
its edge `at`, and change nothing about it: the result has the mark's box,
space and claim.

Each of the other children is given a room as long as the edge and with no
width across it, and sits on the edge. `alignment` places it in the length of
the edge.

```js
gf.attach({ at: "x-end", alignment: "middle" }, [
  gf.rect({ w: 40, h: 120, fill: gf.color.blue[2] }),
  gf.spread({ dir: "y", spacing: 4 }, [
    gf.rect({ w: 10, h: 30, fill: gf.color.orange[2] }),
    gf.rect({ w: 10, h: 50, fill: gf.color.green[2] }),
  ]),
]).render(root, { w: 200, h: 200 });
```

[`mark.anchors({ ... })`](/js/api/core/mark#anchors) is written with `attach`:
each set of anchors is attached to the mark at its edge.

## Signature

```ts
attach({ at, alignment? }, [mark, ...contents]);
```

## Parameters

::: gofish-ref attach
:::

## Notes

- The edge is a side of the mark's box. A rounded rect's edge is its whole
  side, and a circle's is its box's.
- When the mark has a data size along the edge, a content's data size is on the
  mark's scale: it takes the length that value has on the mark's axis. When
  only its siblings have one, it is on their scale. When none of them has one,
  the content shares the edge's length in proportion. A content sized with `fr(1)` takes a share
  of the edge's length.
- The contents do not take part in the mark's layout, so a sibling of the
  result sees the mark alone.
