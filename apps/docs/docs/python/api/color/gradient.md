# Color.gradient

```python
Color.gradient(stops)
Color.gradient(stops, midpoint=...)
```

Creates a continuous color scale. Pass it as the `"color"` of an entry in a
chart's [`scales`](/python/api/core/chart#scales): one column's
(`{"rain": {"color": ...}}`), or every numeric column's
(`{"continuous": {"color": ...}}`). Colors are interpolated across the domain
of the field's unit (see [Scales](/python/api/core/chart#scales)).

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

| Option     | Type    | Behavior                                                                                                                                                                       |
| ---------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `midpoint` | `float` | The value the middle stop sits at. Both sides change color at one rate per unit of data, so the side farther from the midpoint reaches its end stop and the other stops short. |

```python
# Anomalies from -1.2 to 0.5: white at 0, the blue end at -1.2
chart(
    anomalies,
    scales={"continuous": {"color": Color.gradient(["#2166ac", "#ffffff", "#b2182b"], midpoint=0)}},
)
```

The colorbar shows the domain only, here -1.2 to 0.5.

See also [`palette`](/python/api/color/palette) for categorical data, and
[`assign_gradient_color`](/python/api/color/assign-gradient-color) to
precompute a color from a gradient outside of a chart's `fill` channel.
