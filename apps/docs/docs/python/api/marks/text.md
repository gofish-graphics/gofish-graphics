---
order: 80
---

# text

Draws a text label for each data item. Used for value labels on bars, point
annotations, node names in diagrams, and axis titles.

```python
from gofish import chart, text

chart([{"label": "GoFish"}]).mark(
    text(text="label", font={"size": 28}, fill="steelblue")
).render()
```

## Signature

```python
text(*, text=None, fill=None, stroke=None, stroke_width=None, effect=None,
     font=None,
     debug_bounding_box=None, rotate=None, text_anchor=None, wrap=None,
     x=None, cx=None, x2=None, w=None, em_x=None,
     y=None, cy=None, y2=None, h=None, em_y=None,
     dims=None, key=None) -> Mark
```

Keyword-only (matches every existing call site, which already passes
`text=...` by keyword).

## Parameters

::: gofish-ref text
:::

Returns a `Mark` for use in [`.mark()`](/python/api/core/mark).

## Placement

A text is a box, and it is placed exactly as a rect of the same size would be.
`y` is the box's start edge: its top where y reads top-down (a free diagram, an
ordinal spread) and its bottom where y grows upward (a chart with a value axis).
`cy` is the box's center. Spreads, stacks, layers and `align`/`distribute`
constraints place it by its box, as they place a rect. In x, `x` is the
`text_anchor` point: the left edge for the default `"start"` (as for a rect), the
center for `"middle"`, the right edge for `"end"`. `cx` is the box's center, whatever
the anchor.

`rotate` turns the glyphs about the point on their baseline at `text_anchor`; the
box is then the rotated glyphs' footprint.

## Wrapping

`wrap=True` breaks the text between words where that is best, by the
[`minimize`](/python/api/cost) around it, within its `w` or the room around it.
`wrap={"w": ...}` is the most pixels a row may take, and `wrap={"cols": ...}` puts
that many words in each row. A text with a `w` that wraps is a box that wide, and
its rows line up on the side of it that `text_anchor` names, or in its middle.
A font of `size` `fr(1)` is the largest type that fits the text's `w` and `h`.

```python
text(
    text="Fish caught in six lakes",
    w=330,
    h=110,
    font={"size": fr(1)},
    wrap=True,
).render(w=330, h=110)
```

## Encoding

The `text` option takes a **constant**, a **field name** (a string column in
your data), or a **callable** `(row) -> str` evaluated per row:

```python
text(text="Hello")               # constant string
text(text="name")                # content from a field
text(text=lambda row: f"{row['amount']}%")  # computed per row
```

## Font

`font` takes one of three things. A literal font, `{"size": ..., "family": ..., "weight": ..., "style": ...}`,
states its own fields; the fields it leaves out come from the `body` text style.
A text style, `TextStyle("title")`, is read through the `font` range of the
nearest `scales` that states one, up to the [theme](/python/api/core/theme). A
field name or accessor is read through the `font` range its field states: a
[`Font.modular`](/python/api/font) for a depth or a rank, or a
[`Font.styles`](/python/api/font) table for a field of named levels. In the
default theme a text with no `font` is 12 pixels, `system-ui`.

## Examples

```python
# Static label
chart([{"label": "GoFish"}]).mark(text(text="label", font={"size": 24}, fill="steelblue"))

# Value labels: layer text totals on top of bars
layer([
    chart(seafood)
        .flow(spread(by="lake", dir="x"))
        .mark(rect(h="count").name("bars")),
    chart(select_all("bars"))
        .flow(group(by="lake"))
        .mark(lambda d: spread(
            [d[0], text(text=str(sum(r["count"] for r in d[0].datum)))],
            dir="y", alignment="middle", spacing=10,
        )),
])

# Computed per-row label
chart(bottles).mark(text(text=lambda d: f"{d['amount']}%", font={"size": 35}, fill="#666"))

# Italic label
text(text="note", font={"style": "italic"})

# Light-weight label
text(text="caption", font={"weight": 300})
```
