---
order: 80
---

# text

Draws a text label for each data item. Used for value labels on bars, point
annotations, node names in diagrams, and axis titles.

::: gofish

```js
gf.chart([{ label: "GoFish" }])
  .mark(gf.text({ text: "label", font: { size: 28 }, fill: "steelblue" }))
  .render(root);
```

:::

## Signature

```ts
text({ text, fill = "black", stroke?, strokeWidth = 0, font = TextStyle("body"),
       rotate = 0, textAnchor = "start", wrap?, debugBoundingBox = false, x?, y?, w?, h? })
```

## Parameters

::: gofish-ref text
:::

## Placement

A text is a box, and it is placed exactly as a rect of the same size would be.
`y` is the box's start edge: its top where y reads top-down (a free diagram, an
ordinal spread) and its bottom where y grows upward (a chart with a value axis).
`cy` is the box's center. Spreads, stacks, layers and `align`/`distribute`
constraints place it by its box, as they place a rect. In x, `x` is the
`textAnchor` point: the left edge for the default `"start"` (as for a rect), the
center for `"middle"`, the right edge for `"end"`. `cx` is the box's center, whatever
the anchor.

`rotate` turns the glyphs about the point on their baseline at `textAnchor`; the
box is then the rotated glyphs' footprint.

## Font

`font` takes one of three things. A literal font, `{ size, family, weight, style }`,
states its own fields; the fields it leaves out come from the `body` text style.
A text style, `TextStyle("title")`, is read through the `font` range of the
nearest [`scales`](/js/api/core/chart#scales) that states one, up to the
[theme](/js/api/core/theme). A field name or accessor is read through the
`font` range its field states: a [`Font.modular`](/js/api/font) for a depth or
a rank, or a [`Font.styles`](/js/api/font) table for a field of named levels.
In the default theme a text with no `font` is 12 pixels, `system-ui`.

`size: fr(1)` is the largest type that fits the text's `w` and `h`, and
`size: fr(0.5)` half of that.

## Wrapping

`wrap: true` breaks the text between words where that is best, by the
[`minimize`](/js/api/cost) around it, within its `w` or the room around it.
`wrap: { w }` is the most pixels a row may take, and `wrap: { cols }` puts that
many words in each row. A text with a `w` that wraps is a box that wide, and its
rows line up on the side of it that `textAnchor` names, or in its middle.

::: gofish

```js
gf.text({
  text: "Fish caught in six lakes",
  w: 330,
  h: 110,
  font: { size: gf.fr(1) },
  wrap: true,
}).render(root, { w: 330, h: 110 });
```

:::

## Examples

```ts
// Static label
.mark(text({ text: "Hello", font: { size: 24 }, fill: "steelblue" }))

// Text content read from a data field
.mark(text({ text: "name" }))

// Value labels: layer text totals on top of bars
layer([
  chart(seafood)
    .flow(spread({ by: "lake", dir: "x" }))
    .mark(rect({ h: "count" }).name("bars")),
  chart(selectAll("bars"))
    .flow(group({ by: "lake" }))
    .mark((d) =>
      // A spread on y reads top-down: the total above its bar.
      spread({ dir: "y", alignment: "middle", spacing: 10 }, [
        text({ text: String(sumBy(d[0].datum, "count")) }),
        d[0],
      ])
    ),
]);

// Rotated y-axis title (reads bottom-to-top): rotate is clockwise on screen
.mark(text({ text: "count", rotate: -90, font: { size: 13 } }))

// Italic label
.mark(text({ text: "note", font: { style: "italic" } }))

// Light-weight label
.mark(text({ text: "caption", font: { weight: 300 } }))

// A text style, sized by the theme
.mark(text({ text: "name", font: TextStyle("title") }))

// Size by a depth field
chart(tree, {
  scales: { depth: { font: Font.modular({ size: 20, ratio: 0.8, min: 10 }) } },
}).mark(text({ text: "name", font: "depth" }))
```
