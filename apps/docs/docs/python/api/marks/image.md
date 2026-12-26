---
order: 90
---

# image

Draws a raster or SVG image for each data item. Use it for logos, icons, photo
glyphs, or any artwork you want to place and size like a native mark.

```python
from gofish import chart, image

chart([{"label": "badge"}]).mark(
    image(href="https://example.com/badge.svg", w=96, h=64)
).render()
```

## Signature

```python
image(href=None, w=None, h=None, x=None, y=None, debug=None) -> Mark
```

## Parameters

::: gofish-ref image
:::

Returns a `Mark` for use in [`.mark()`](/python/api/core/mark).

## Sizing

`href` is required. Width and height are resolved from the image's intrinsic
dimensions when not given:

- **`w` and `h`** — the image is drawn at exactly that size.
- **`w` only** (or **`h` only**) — the missing dimension is derived from the
  image's intrinsic aspect ratio, so the image scales proportionally.
- **`aspect_ratio`** — takes the place of the intrinsic aspect ratio. Where
  one size is in `fr` or from data, a
  [row that wraps](/python/api/operators/spread#wrap) reads this ratio, and not the
  intrinsic one.
- **neither** — the image renders at its intrinsic pixel dimensions. GoFish
  reads these by probing the loaded image (or parsing an SVG `data:` URI).

## Outline

An image's outline is the edge of the opaque part of its picture: the pixels
whose alpha is at least one half, traced and placed where the image is drawn.
Anything that reads a shape's outline, such as
[`Coord.envelope`](/python/api/coords/envelope) given a `ref` to the image,
reads this one. Holes in the opaque part are not kept. A picture with no
transparent pixel has the rectangle it is drawn in as its outline. GoFish
reads the pixels only when something reads the outline. Reading them needs a
browser and a picture from the page's own origin or a `data:` URL. When they
cannot be read, the outline is the image's box, and `Coord.envelope` throws an
error that names the image and the reason.

## Examples

```python
# Fixed size
chart(data).mark(image(href=bottle_png, w=193, h=600))

# Scale to a width, keep the aspect ratio
chart(data).mark(image(href=bottle_jpg, w=90))

# Intrinsic size from a data URI
chart(data).mark(image(href=inline_badge_svg))
```
