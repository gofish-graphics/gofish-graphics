---
order: 90
---

# image

Draws a raster or SVG image for each data item. Use it for logos, icons, photo
glyphs, or any artwork you want to place and size like a native mark.

::: gofish

```js
gf.chart([{ label: "badge" }])
  .mark(
    gf.image({
      href: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='96' height='64'%3E%3Crect width='96' height='64' rx='8' fill='%234e79a7'/%3E%3Ccircle cx='48' cy='32' r='18' fill='white'/%3E%3C/svg%3E",
      w: 96,
      h: 64,
    })
  )
  .render(root);
```

:::

## Signature

```ts
image({ href, w?, h?, x?, y?, opacity?, effect?, preserveAspectRatio?, aspectRatio? })
```

## Parameters

::: gofish-ref image
:::

## Sizing

`href` is required. Width and height are resolved from the image's intrinsic
dimensions when not given:

- **`w` and `h`** — the image is drawn at exactly that size.
- **`w` only** (or **`h` only**) — the missing dimension is derived from the
  image's intrinsic aspect ratio, so the image scales proportionally.
- **`aspectRatio`** — takes the place of the intrinsic aspect ratio. Where
  one size is in `fr` or from data, a
  [row that wraps](/js/api/operators/spread#wrap) reads this ratio, and not the
  intrinsic one.
- **neither** — the image renders at its intrinsic pixel dimensions. GoFish
  reads these by probing the loaded image (or parsing an SVG `data:` URI), so the
  mark waits for the source to load before it produces a node.

## Outline

An image's outline is the edge of the opaque part of its picture: the pixels
whose alpha is at least one half, traced and placed where the image is drawn.
Anything that reads a shape's outline, such as
[`Coord.envelope`](/js/api/coords/envelope) given a `ref` to the image, reads
this one. Holes in the opaque part are not kept. A picture with no transparent
pixel has the rectangle it is drawn in as its outline. GoFish reads the pixels
only when something reads the outline. Reading them needs a browser and a
picture from the page's own origin or a `data:` URL. When they cannot be read,
the outline is the image's box, and `Coord.envelope` throws an error that names
the image and the reason.

## Examples

```ts
// Fixed size
.mark(image({ href: bottlePng, w: 193, h: 600 }))

// Scale to a width, keep the aspect ratio
.mark(image({ href: bottleJpg, w: 90 }))

// Intrinsic size from a data URI
.mark(image({ href: inlineBadgeSvg }))

// Named for use with selectAll()
.mark(image({ href: logoPng, w: 48 }).name("logos"))
```
