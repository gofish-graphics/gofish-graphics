# Color.palette

```python
Color.palette(values)
```

Creates a categorical color scale. Pass it as the `"color"` of an entry in a
chart's [`scales`](/python/api/core/chart#scales): one column's
(`{"species": {"color": ...}}`), or every discrete column's
(`{"discrete": {"color": ...}}`). A palette holds paints: each is a color or a
[pattern](/python/api/pattern). A value that is itself a CSS color is drawn
as itself and takes no slot of the palette.

| `values` type            | Behavior                         |
| ------------------------ | -------------------------------- |
| `str`                    | Named scheme, e.g. `"tableau10"` |
| `list[str \| dict]`      | Paints cycled by index           |
| `dict[str, str \| dict]` | Explicit field value → paint map |

```python
from gofish import chart, circle, spread, rect, Color, Pattern

# Named scheme
chart(data, scales={"discrete": {"color": Color.palette("tableau10")}}).flow(
    spread(by="category", dir="x")
).mark(rect(h="value", fill="category"))

# Explicit list
chart(data, scales={"discrete": {"color": Color.palette(["#e15759", "#4e79a7", "#59a14f"])}})

# Value → color map
chart(data, scales={"discrete": {"color": Color.palette({"low": "#4e79a7", "high": "#e15759"})}})

# Patterns
chart(
    data,
    scales={"discrete": {"color": Color.palette(
        [
            Pattern.lines(gap=5),
            Pattern.dots,
            Pattern.repeat(circle(r=2, fill="black"), spacing=3),
        ]
    )}},
)
```

See also [`gradient`](/python/api/color/gradient) for continuous data.
