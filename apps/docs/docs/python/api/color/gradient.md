# Color.gradient

```python
Color.gradient(stops)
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

A gradient takes no other options. Over a field whose unit diverges from a
value (`Trait.diverging(midpoint)` in its
[`typed`](/python/api/core/typed) entry), the middle stop sits at the midpoint.
Both sides change color at one rate per unit of data, so the side farther from
the midpoint reaches its end stop and the other stops short. Over any other
field, the stops are spread evenly over the domain. Any other argument is an
error that shows the type spelling.

```python
from gofish import Unit, Trait, typed

# Anomalies from -1.2 to 0.5: white at 0, the blue end at -1.2
chart(
    typed(anomalies, values={"anomaly": Unit(traits=[Trait.diverging(0)])}),
    scales={"anomaly": {"color": Color.gradient(["#2166ac", "#ffffff", "#b2182b"])}},
)
```

The colorbar shows the domain only, here -1.2 to 0.5.

See also [`palette`](/python/api/color/palette) for categorical data, and
[`assign_gradient_color`](/python/api/color/assign-gradient-color) to
precompute a color from a gradient outside of a chart's `fill` channel.
