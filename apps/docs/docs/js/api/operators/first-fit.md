---
order: 85
---

# firstFit

Draws the first of its children, in order, that fits the room it is given.
Each child is one alternative. When none fits, it draws the one that
overflows least, and the layout warns that it overflows.

::: gofish

```js
const visits = Array.from({ length: 28 }, (_, day) => ({
  day,
  visitors: Math.round(120 + 40 * Math.sin(day / 3)),
}));

gf.firstFit([
  gf
    .chart(visits, { w: 360, h: 180, axes: true })
    .mark(gf.line({ x: "day", y: "visitors" })),
  gf.chart(visits, { axes: false }).mark(gf.line({ x: "day", y: "visitors" })),
]).render(root, { w: 200, h: 60 });
```

:::

At 200 by 60 pixels the full chart does not fit, so the sparkline is drawn.

## Signature

```ts
firstFit([alternative, ...]);
```

Each alternative is a mark, a chart, or a node, as a child of
[`layer`](/js/api/operators/layer) is. A `firstFit` can be a mark of its own,
so a mark function can return one for each item of a `.flow(...)`:

```ts
chart(totals)
  .flow(spread({ by: "lake", dir: "x" }))
  .mark((d) =>
    firstFit([
      rect({ w: 40, h: value(d[0].count) }),
      rect({ w: 10, h: value(d[0].count) }),
    ])
  );
```

## Parameters

::: gofish-ref firstFit
:::

## Notes

- **What fits.** An alternative fits when the sizes in it given in pixels
  (literal sizes, text, axes and other chrome) fit the room. The parts that
  scale with the data are not tested: they take whatever room is left.
- **The room.** The room is the render size, or the size in pixels of the
  nearest node above the `firstFit` that has one. Where the room is only
  known at layout (an alternative with `scales: "independent"` and no size of
  its own), it is an error.
- **The same data.** Every alternative maps the same data on each axis, so
  the scales the `firstFit` shares with its parent are the same whichever is
  drawn. Alternatives that map different data are an error.
- **Order.** Several `firstFit`s are picked one at a time, in tree order. Each
  is picked with the ones after it still holding their first alternative.
  A `firstFit` inside an alternative is picked only in the alternative that
  is drawn.
