# Coord.envelope

Fills a closed shape with a chart. Inside an `envelope` coordinate space,
each row of the shape is the whole of `x`, and `y` runs up the shape, by
height or by the share of the shape's area below it.

```ts
const glass = createName("glass");

layer([
  polygon({ points: bottle, fill: "white", stroke: "#4a3b3b" }).name(glass),
  chart(parts, { coord: Coord.envelope(ref(glass), { y: "area" }) })
    .flow(stack({ by: "part", dir: "y" }))
    .mark(rect({ h: "amount", fill: "part" })),
]);
```

## Signature

```ts
Coord.envelope(
  shape: Mark | GoFishRef,
  options?: {
    x?: "length" | "area"; // default "length"
    y?: "length" | "area"; // default "length"
  }
);
```

## Parameters

::: gofish-ref envelope
:::

## The shape is read, not drawn

`shape` is a mark the space reads to build its map. It is never drawn. To
show the shape, draw it beside the chart and pass a `ref` to it, as in the
example above. An inline mark is laid out in the chart's room, inside its
padding, where `y` runs up, so the points of an inline polygon are given
with `y` up.

## Length and area

With `y: "length"`, `y` is height: half of `y`'s range is half way up the
shape. With `y: "area"`, equal steps of `y` fill equal areas, as a liquid
fills a glass: a bar of 30 percent fills 30 percent of the bottle, however
narrow its base.

`x: "area"` cuts the shape into columns of equal area instead. `x` and `y`
cannot both be `"area"`.

## See also

- [`along`](./along) — a chart laid along a path read from a mark.
- [`ref`](../selection/ref) — how a coordinate space names a mark drawn
  elsewhere.
