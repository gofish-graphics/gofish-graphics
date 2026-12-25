---
title: percent / fr / em / atLeast
---

# percent / fr / em / atLeast

A length is a size or a gap. It is a number of pixels, a `percent(n)` of the
room it is laid out in, or an `fr(k)` weight that takes k shares of the room
its nearest scope divides.

::: gofish

```js
gf.chart(seafood, { w: 560, h: 240 })
  .flow(
    gf.spread({ by: "lake", dir: "x", spacing: gf.fr(1) }),
    gf.stack({ by: gf.field("species").sort("count"), dir: "y" })
  )
  .mark(gf.rect({ w: 24, h: "count", fill: "species" }))
  .layer(gf.ribbon({ opacity: 0.8 }))
  .render(root);
```

:::

## Signature

```ts
percent(n: number): LengthValue;
fr(k: number): LengthValue;
em(k: number): LengthValue;
atLeast(n: number): LengthValue;

percent(n).offset(px: number): LengthValue;
```

`n` is any finite number. `k` is a finite number, 0 or more. `.offset(px)`
adds pixels to a percent, like CSS `calc(30% + 10px)`. An `fr` takes no
offset.

```ts
import { percent, fr, em, atLeast } from "gofish-graphics";
```

## Where a length goes

| Option                                                   | Pixels | `percent(n)` of                  | `fr(k)` |
| -------------------------------------------------------- | ------ | -------------------------------- | ------- |
| `w`, `h` of `chart`, `layer`, `rect`, `ellipse`, `image` | yes    | the parent's room                | yes     |
| `w`, `h` of `spread`, `stack`, `tile`, `blank`           | yes    | the parent's room                | yes     |
| `spacing` of `spread` and `table`                        | yes    | the operator's room              | yes     |
| `inset` of `rect`                                        | yes    | the rect's own box, on each side | no      |

Any other option throws on a length. So does `render`'s `w` and `h`, which
must be pixels.

## Rooms

A room is the length a node is given on an axis from outside its content.
There are three kinds:

- the canvas, which is the `render` size, or 400 px on an axis the render
  does not size;
- a node's own size, when it is pixels or a percent;
- a band, which is the share a part gets in its scope. A percent of a band
  is a share of the band.

A node with no size of its own hugs its content, so it has no room. A percent
inside it is of the nearest room above it. For a part of a `spread`, that is
the spread's room, not the part's band. Use `inset` or `fr` spacing to size a
part against its band.

## fr

`fr(k)` claims k shares of its nearest scope, the way a category band claims
one share. The parts and gaps of a scope divide the room left after its
fixed parts, in proportion to their weights. A node sized with `fr` is a
scope for its own content.

With an `aspectRatio`, an `fr` on one axis gives the other axis its size too, and
is one length on both. It is then as large as fits on both axes, as a data size
is, and does not stretch to fill its row.

A length has no content minimum. When fixed parts and gaps are larger than
their room, the layout warns that they overflow. No room is left for `fr` gaps
between parts in pixels, so they are 0.

The layout also warns when:

- an `fr` gap has no room, as in a chart with no `w`. The gap is 0.
- an `fr` is in a scope whose sizes are data, such as `rect({ w: "sales" })`.
  There a share is a data unit, not a part of the room.

## Examples

Bars at 80% of their band, as paint:

::: gofish

```js
const north = [
  { quarter: "Q1", sales: 32 },
  { quarter: "Q2", sales: 41 },
  { quarter: "Q3", sales: 38 },
  { quarter: "Q4", sales: 52 },
];

gf.chart(north, { w: 400, h: 200 })
  .flow(gf.spread({ by: "quarter", dir: "x", spacing: 0 }))
  .mark(gf.rect({ h: "sales", fill: "#08519c", inset: gf.percent(10) }))
  .render(root);
```

:::

The same bars as layout. Each bar is one share, and each gap is a quarter
share:

::: gofish

```js
const north = [
  { quarter: "Q1", sales: 32 },
  { quarter: "Q2", sales: 41 },
  { quarter: "Q3", sales: 38 },
  { quarter: "Q4", sales: 52 },
];

gf.chart(north, { w: 400, h: 200 })
  .flow(gf.spread({ by: "quarter", dir: "x", spacing: gf.fr(0.25) }))
  .mark(gf.rect({ h: "sales", fill: "#08519c" }))
  .render(root);
```

:::

A fixed sidebar and two panels that divide the rest 2 to 1:

```js
const panel = (dims, fill, label) =>
  layer(dims, [rect({ fill }), text({ text: label })]);

layer({ w: 720, h: 260 }, [
  spread({ dir: "x", spacing: 12, alignment: "start" }, [
    panel({ w: 140, h: 260 }, "#eee", "sidebar"),
    panel({ w: fr(2), h: 260 }, "#dbe9f6", "main"),
    panel({ w: fr(1), h: 260 }, "#fde7d4", "inspector"),
  ]),
]).render(container, {});
```

## em

`em(k)` is a font size: k times the `base` size of the
[`Font.styles`](/js/api/font) table it is stated in. It is a length only
in a font scale. An `em` anywhere else, such as a gap, a mark's size or the
size of a `text`'s own literal font, is an error that says where an `em`
goes. An `em` takes no offset.

```ts
Font.styles({ base: { size: 12 }, title: { size: em(1.5), weight: 600 } });
```

## atLeast {#at-least}

`atLeast(n)` is a loose gap: `n` pixels, or more where the spread has room to
share out. It is the amount in any [`spacing`](/js/api/spacing), and
`spacing: atLeast(6)` is `Spacing.box(atLeast(6))`. The room goes to the loose
gaps with [`slack: Slack.even()`](/js/api/slack), and the gaps are at their least
otherwise. The `spacing` of an axis's `label` takes one too. A loose gap is not a
size, so `w: atLeast(6)` is an error, and it takes no offset.

```ts
spread(
  { dir: "x", spacing: atLeast(3.3), slack: Slack.even(), wrap: true },
  words
);
spread({ dir: "x", spacing: Spacing.pitch(atLeast(40)) }, nodes);
```

## Limits

- A percent `w` or `h` inside a facet panel, a table cell, a `tile` cell or
  a coordinate transform throws, except on the angle of a polar space, where
  it is a share of the sweep.
- A percent `padding` on `chart` or a coordinate transform throws
  ([#852](https://github.com/gofish-graphics/gofish-graphics/issues/852),
  [#1238](https://github.com/gofish-graphics/gofish-graphics/issues/1238)).
- `tile`'s `spacing` and `padding`, and `stack`'s `spacing`, take pixels
  only.
- A percent `inset` and its offset are each 0 or more.
