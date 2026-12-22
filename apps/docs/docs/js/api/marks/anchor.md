---
order: 95
---

# anchor

A hidden mark that connectors end on. It draws nothing. A size it is not
given is 0, so with neither it is a point.

An anchor is most often made by [`flow(...).anchor(...)`](/js/api/core/flow#anchor)
inside [`mark.anchors({ ... })`](/js/api/core/mark#anchors), which names each set.
It can also be used as a mark of its own:

```js
gf.attach({ at: "x-end" }, [
  gf.rect({ w: 12, h: "value" }),
  gf
    .flow(gf.stack({ by: "id", dir: "y" }))
    .mark(gf.anchor({ h: "value" }).name("ends")),
]);
```

## Signature

```ts
anchor({ w?, h? });
```

## Parameters

::: gofish-ref anchor
:::
