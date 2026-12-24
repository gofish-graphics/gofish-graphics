# Color.gradient

```ts
Color.gradient(stops);
```

Creates a continuous color scale. Pass it as the `color` of an entry in a
chart's [`scales`](/js/api/core/chart#scales): one column's
(`{ rain: { color } }`), or every numeric column's
(`{ continuous: { color } }`). Colors are interpolated across the domain of
the field's unit (see [Scales](/js/api/core/chart#scales)). The legend for a gradient renders as a **continuous
colorbar** (a gradient bar with tick labels), not per-value swatches — so a
heatmap with many distinct values still gets one compact legend.

| `stops` type | Behavior                                       |
| ------------ | ---------------------------------------------- |
| `string`     | Named scheme: `"viridis"`, `"blues"`, `"reds"` |
| `string[]`   | Custom color stops interpolated in LAB space   |

```ts
// Named scheme
chart(data, { scales: { continuous: { color: Color.gradient("viridis") } } })
  .flow(spread({ by: "category", dir: "x" }))
  .mark(rect({ h: "value", fill: "temperature" }))
  .render(container, { w: 500, h: 300 });

// Custom stops
chart(data, {
  scales: { continuous: { color: Color.gradient(["#f7fbff", "#08306b"]) } },
});
```

**Built-in schemes:** `"viridis"`, `"blues"`, `"reds"`

A gradient takes no other options. Over a field whose unit diverges from a
value (`Trait.diverging(midpoint)` in its
[`typed`](/js/api/core/typed) entry), the middle stop sits at the midpoint. Both
sides change color at one rate per unit of data, so the side farther from the
midpoint reaches its end stop and the other stops short. Over any other field,
the stops are spread evenly over the domain. A second argument is an error
that shows the type spelling.

```ts
// Anomalies from -1.2 to 0.5: white at 0, the blue end at -1.2
chart(
  typed(anomalies, {
    values: { anomaly: Unit({ traits: [Trait.diverging(0)] }) },
  }),
  {
    scales: {
      anomaly: { color: Color.gradient(["#2166ac", "#ffffff", "#b2182b"]) },
    },
  }
);
```

The colorbar shows the domain only, here -1.2 to 0.5.

See also [`palette`](/js/api/color/palette) for categorical data, and
[`assignGradientColor`](/js/api/color/assign-gradient-color) to precompute a
color from a gradient outside of a chart's `fill` channel.
