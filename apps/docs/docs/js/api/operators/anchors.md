---
order: 145
---

# anchors

Goes from marks to their anchors. For each incoming ref to a mark built with
[`.anchors({ ... })`](/js/api/core/mark#anchors), it gives the refs to the
anchors in that mark: all of them, or those of the set `name`. The refs keep
the order of the marks and, within a mark, the order of the anchors.

```js
gf.chart(nodes)
  .flow(
    gf.spread({ by: "depth", dir: "x" }),
    gf.spread({ by: "name", dir: "y" })
  )
  .mark(
    gf.rect({ w: 12, h: "value" }).anchors({
      in: gf
        .flow(
          gf.join(links, { on: { name: "target" } }),
          gf.stack({ by: "id", dir: "y" })
        )
        .anchor({ at: "x-start", size: "value" }),
      out: gf
        .flow(
          gf.join(links, { on: { name: "source" } }),
          gf.stack({ by: "id", dir: "y" })
        )
        .anchor({ at: "x-end", size: "value" }),
    })
  )
  .layer(
    gf
      .chart() // the nodes from the tier before
      .flow(gf.anchors(), gf.group({ by: "id" }))
      .mark(gf.ribbon({ fill: "source", opacity: 0.45 }))
  );
```

Here each link has an anchor in its source's `out` set and one in its target's
`in` set. `group({ by: "id" })` puts the two together, and the ribbon joins
them.

## Signature

```ts
anchors(name?);
```

## Parameters

::: gofish-ref anchors
:::

Returns an `Operator` for use inside [`.flow()`](/js/api/core/flow), or as the
`from` of [`resolve`](/js/api/operators/resolve).

## Semantics

- **The marks it reads** are the incoming rows: the marks of the tier before,
  in a `.layer(...)` tier with no data of its own, or a
  [`selectAll(name)`](/js/api/selection/ref).
- **In `resolve`**, `resolve(["from"], { from: anchors("out"), key: "key" })`
  matches the column against the anchors of those marks, so an edge table can
  name the anchors its lines end on.
