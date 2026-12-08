---
title: pack
order: 65
---

# pack

Places its children so that their enclosing circles touch and do not overlap.
This is circle packing. With a `by`, `pack` makes one child per group. Without a
`by`, it makes one child per row, from the one-row group `[row]` (see
[spread](./spread#without-by)). Two `pack` operators in a row give a nested
packing.

::: gofish

```js
gf.chart(seafood)
  .flow(gf.pack({ by: "lake" }), gf.pack())
  .mark(gf.circle({ r: 12, fill: "species" }))
  .render(root);
```

:::

## Signature

```ts
pack({ by?, spacing? })
pack({ spacing? }, marks)
```

## Combinator form

Given a list of marks, `pack` packs those marks instead of rows of data. It
returns a mark, so a `pack` can hold another `pack`.

::: gofish

```js
gf.pack({}, [
  gf.circle({ r: 60 }),
  gf.ellipse({ w: 90, h: 44 }),
  gf.pack({}, [
    gf.circle({ r: 26 }),
    gf.circle({ r: 18 }),
    gf.circle({ r: 14 }),
  ]),
]).render(root);
```

:::

## Parameters

::: gofish-ref pack
:::

## Packing

`pack` packs each child's enclosing circle with d3's front-chain algorithm
(`packSiblings`). It has no option to choose another way to pack, because there
is no other way yet.

Each child is packed by its enclosing circle, which depends on its shape.

- A circle is its own enclosing circle.
- An ellipse uses the circle of its larger radius.
- A polygon uses the smallest circle through its vertices.
- A rect or text uses the circle through the corners of its box.
- A nested `pack` uses the smallest circle around its own children.
- An [`enclose`](./enclose) around fresh children uses the smallest circle
  around its outline, stroke included.

`spacing` adds half of itself to each child's circle before packing, so it is
the gap in pixels between two touching siblings.

## Sizes

- Children with a size in pixels, e.g., `circle({ r: 12 })`, keep it. The pack is as
  large as its children pack into.
- Children with a size from data, e.g., `circle({ r: "count" })`, are drawn on one size
  scale. The pack finds the scale at which it fits the space it is given, and
  it fills that space, its circle in the middle. A `pack` nested inside it
  draws its children on the same scale, so the sizes compare across groups.
  `spacing` stays in pixels at any scale.
- A pack of sizes from data throws an error inside a chart that places things
  by data positions or lengths, such as `scatter(...)` or a bar chart, because
  the two may be in different units (#1433). It also throws an error when a
  child is a `ref` (#1429).
