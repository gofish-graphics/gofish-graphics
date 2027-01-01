---
order: 30
---

# ellipse

Draws an ellipse for each data item. Like [`circle`](/python/api/marks/circle),
but with independent width and height.

::: gofish example:balloon-chart hidden
:::

```python
from gofish import ellipse

ellipse(w=24, h=30, fill="#e15759")
```

## Signature

```python
ellipse(w=None, h=None, fill=None, stroke=None, stroke_width=None,
        stroke_align=None, opacity=None, fill_opacity=None, debug=None) -> Mark
```

## Parameters

::: gofish-ref ellipse
:::

Returns a `Mark` for use in [`.mark()`](/python/api/core/mark).

## Examples

```python
# Data-driven size
chart(data).flow(scatter(x="x", y="y")).mark(ellipse(w="width", h="height"))

# A circle is an ellipse with equal axes
ellipse(w=20, h=20, fill="#4e79a7")

# Translucent ellipse
ellipse(w=80, h=40, fill="coral", opacity=0.5)
```

## Notes

- Use [`circle`](/python/api/marks/circle) when width and height are always
  equal — its single `r` option is simpler.
