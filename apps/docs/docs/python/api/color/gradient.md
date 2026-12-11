# Color.gradient

```python
Color.gradient(stops)
```

Creates a continuous color scale. Pass it as the `"color"` of an entry in a
chart's [`scales`](/python/api/core/chart#scales): one column's
(`{"rain": {"color": ...}}`), or every numeric column's
(`{"continuous": {"color": ...}}`). Colors are interpolated across the numeric
range of the `fill` field.

| `stops` type | Behavior                                       |
| ------------ | ---------------------------------------------- |
| `str`        | Named scheme: `"viridis"`, `"blues"`, `"reds"` |
| `list[str]`  | Custom color stops interpolated in LAB space   |

```python
from gofish import chart, spread, rect, Color

# Named scheme
chart(data, scales={"continuous": {"color": Color.gradient("viridis")}}).flow(
    spread(by="category", dir="x")
).mark(rect(h="value", fill="temperature"))

# Custom stops
chart(data, scales={"continuous": {"color": Color.gradient(["#f7fbff", "#08306b"])}})
```

**Built-in schemes:** `"viridis"`, `"blues"`, `"reds"`

See also [`palette`](/python/api/color/palette) for categorical data, and
[`assign_gradient_color`](/python/api/color/assign-gradient-color) to
precompute a color from a gradient outside of a chart's `fill` channel.
