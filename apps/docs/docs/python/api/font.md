---
title: Font
---

# Font

The `Font` family holds the fonts a unit's values are drawn in. A font range
is the `"font"` of a [`scales`](/python/api/core/chart) entry, beside its
`"domain"` and `"color"`. `Font.styles(table)` names a font for each value of
a unit of levels, such as [`TextStyle`](/python/api/core/theme).
`Font.modular(size=..., ratio=...)` sizes a field of numbers or ordered
levels, such as a depth in a tree. A [`text`](/python/api/marks/text) or a
`.label()` reads it through its `font`.

```python
from gofish import chart, spread, text, Font

chart(
    tree,
    scales={"depth": {"font": Font.modular(size=20, ratio=0.8, min=10)}},
).flow(spread(by="name", dir="y")).mark(text(text="name", font="depth"))
```

## Signature

```python
Font.styles({"base": {...}, value: {...}})
Font.modular(size=..., ratio=..., min=None)

chart(data, scales={"textStyle": {"font": Font.styles({"base": {"size": 15}})}})
chart(data, scales={"depth": {"font": Font.modular(size=20, ratio=0.8)}})
```

A font is a dict with the keys `"size"`, `"family"`, `"weight"` and
`"style"`, each optional. A `"size"` is a number of pixels or
[`em(k)`](/python/api/core/lengths#em), k times the size of `"base"`.

Each member returns a plain dict, `{"kind": ..., **params}`, which is its
wire form. The family is also a module of its own:

```python
from gofish import Font
from gofish.font import modular  # the same function as Font.modular
```

## Members

| Member           | Maps                                    | States                         |
| ---------------- | --------------------------------------- | ------------------------------ |
| `Font.styles()`  | each value to the font named for it     | size, family, weight and style |
| `Font.modular()` | a number, or a level's index, to a size | size only                      |

## `Font.styles()`

::: gofish-ref Font.styles
:::

## `Font.modular()`

::: gofish-ref Font.modular
:::

## Behavior

- A value missing from a `Font.styles` table is drawn in `"base"`.
- A `Font.styles` table states only the fonts and keys it names. The rest
  come from the `Font.styles` around it, up to the
  [theme](/python/api/core/theme). An `em` size is measured from the nearest
  `"base"` size, so `Font.styles({"base": {"size": 15}})` rescales every
  style the theme states in `em`.
- `Font.modular` draws the number 0, or a unit's first level, at `size`, and
  each step after it at `ratio` times the step before, never below `min`. A
  value that is neither a number nor a level is an error.
- A `Font.modular` states only a size. The family, weight and style come from
  the `Font.styles` around it.
- A field drawn with no font range of its own is an error.
- The built-in themes state `"textStyle": {"font": Font.styles(...)}`; see
  [Tone, TextStyle and Theme](/python/api/core/theme).

## Example

```python
# Every text style, the axes' included, drawn from a base of 15 px in Georgia.
chart(
    seafood,
    scales={
        "textStyle": {
            "font": Font.styles({"base": {"size": 15, "family": "Georgia, serif"}})
        }
    },
).flow(spread(by="lake", dir="x")).mark(rect(h="count").label("count"))
```
