---
order: 70
---

# layer

Overlays multiple children in the same coordinate space without any layout offset.

::: gofish

```js
gf.layer([
  gf.rect({ w: 100, h: 80, fill: gf.color.blue[3] }),
  gf.ellipse({ w: 60, h: 60, fill: gf.color.red[3] }),
]).render(root);
```

:::

Both shapes occupy the same space. The ellipse is drawn on top of the rectangle because it appears second in the array.

## Signature

```ts
layer(options?, [child1, child2, ...])
```

## Parameters

::: gofish-ref layer
:::

A layer with `minimize` settles the [`bestFit`](/js/api/operators/best-fit) choices
and the wraps inside it by its own terms, on their own. See [`Cost`](/js/api/cost).

## Alignment

`alignment` aligns the children on `x`, `y` or both, one anchor per axis. It is
shorthand for a [`.relate()`](/js/api/constraints/relate) with one `Constraint.align`
over every child, and a later `.relate()` replaces it. An omitted axis leaves
each child at its own origin.

```ts
layer({ alignment: { x: "middle", y: "start" } }, [
  rect({ w: 40, h: 20 }),
  rect({ w: 80, h: 60 }),
]);
// is
layer([
  rect({ w: 40, h: 20 }).name("a"),
  rect({ w: 80, h: 60 }).name("b"),
]).relate(({ a, b }) => [
  Constraint.align({ x: "middle", y: "start" }, [a, b]),
]);
```

## Coordinate space

With a `coord`, the layer is the box of that coordinate space: its children are
drawn in it, and `axes` and `padding` apply to it.

```ts
layer({ coord: Coord.clock(), w: 300, h: 300 }, [
  chart(seafood)
    .flow(stack({ by: "species", dir: "x" }))
    .mark(rect({ w: "count", fill: "species" })),
]);
```

## Z-ordering

By default, children are drawn in the order they appear in the array — later children appear on top. You can override this with `.zOrder(n)` on any child. Children are sorted by z-order value before rendering; lower values are drawn first (underneath). Children with the same z-order value keep their original array order.

```ts
layer([
  chart(data)
    .flow(scatter({ by: "x", y: "y" }))
    .mark(line())
    .zOrder(0),
  chart(data)
    .flow(scatter({ by: "x", y: "y" }))
    .mark(circle({ r: 5 }))
    .zOrder(1),
]);
```

`.zOrder()` is available on `ChartBuilder` (the object returned by `chart()`) and on `GoFishNode` instances.
