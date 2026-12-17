---
order: 95
---

# anchor

A hidden mark that connectors end on. It draws nothing. It has a length along
the direction of the operator that lays it out (a spread or a stack), and none
across it.

An anchor is most often made by [`flow(...).anchor(...)`](/js/api/core/flow#anchor)
inside [`mark.anchors({ ... })`](/js/api/core/mark#anchors), which names each set.
It can also be used as a mark of its own:

```js
gf.attach({ at: "x-end" }, [
  gf.rect({ w: 12, h: "value" }),
  gf
    .flow(gf.stack({ by: "id", dir: "y" }))
    .mark(gf.anchor({ size: "value" }).name("ends")),
]);
```

## Signature

```ts
anchor({ size? });
```

## Parameters

::: gofish-ref anchor
:::
