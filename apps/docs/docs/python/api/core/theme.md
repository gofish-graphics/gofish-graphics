# Tone, TextStyle and Theme

`Tone` and `TextStyle` are built-in units whose values name a job, not a
look: `Tone("muted")`, `TextStyle("title")`. A `Theme` is a plain `scales`
dict that states the colors of the roles and the palette of categories. A chart spreads it into its
[`scales`](/python/api/core/chart): `chart(data, scales={**Theme.dark})`.

```python
from gofish import chart, spread, rect, Color, Theme, Tone

chart(
    totals,
    scales={
        **Theme.dark,
        "top": {"color": Color.palette({"yes": Tone("accent"), "no": Tone("muted")})},
    },
).flow(spread(by="lake", dir="x")).mark(rect(h="count", fill="top"))
```

## Signature

```python
Tone("ink")         # "ink" | "muted" | "accent" | "background"
TextStyle("title")  # "caption" | "label" | "dataLabel" | "fieldTitle" | "body" | "legendTitle" | "subtitle" | "title"
Theme.light
Theme.dark
chart(data, scales={**Theme.dark})
chart(data, background=Tone("background"), scales={**Theme.dark})
chart(data, scales={"tone": {"color": Color.palette({"accent": "#0a0"})}})
```

## Values

| Unit        | Values                                                                                              | Key of `scales` |
| ----------- | --------------------------------------------------------------------------------------------------- | --------------- |
| `Tone`      | `ink`, `muted`, `accent`, `background`                                                              | `tone`          |
| `TextStyle` | `caption`, `label`, `dataLabel`, `fieldTitle`, `body`, `legendTitle`, `subtitle`, `title` (ordered) | `textStyle`     |

| Theme         | `ink`     | `muted`   | `accent`  | `background` |
| ------------- | --------- | --------- | --------- | ------------ |
| `Theme.light` | `black`   | `gray`    | `#4190c5` | `white`      |
| `Theme.dark`  | `#c9c9d3` | `#8a8a99` | `#ffac8a` | `#16161d`    |

Both themes state the same categorical palette as `"discrete"`, the color range of
every field that is not numbers and states no color of its own:
`#4190c5`, `#f2cf57`, `#a181c8`, `#ff9666`, `#43b780`, `#d45e83`, cycled.

Each theme states a gradient as `"continuous"`, the color range of every
field of numbers that states no color of its own. Both use the stops of the
`blues` scheme, run so that a high value stands out from the page:

| Theme         | `"continuous"`                                                                           |
| ------------- | ---------------------------------------------------------------------------------------- |
| `Theme.light` | `Color.gradient("blues")`: `#f7fbff` to `#08306b`, light to dark                         |
| `Theme.dark`  | `Color.gradient(["#08306b", "#3182bd", "#9ecae1", "#deebf7", "#f7fbff"])`: dark to light |

The themes state the same text styles, in `em` of one base size:

| `TextStyle`   | Font                                              | Drawn by                      |
| ------------- | ------------------------------------------------- | ----------------------------- |
| `base`        | 12 px, `system-ui, sans-serif`                    | (the size `em` is of)         |
| `caption`     | `em(10/12)`: 10 px                                | tick labels, legend labels    |
| `label`       | `em(11/12)`: 11 px                                | axis titles                   |
| `dataLabel`   | `em(11/12)`: 11 px, `source-sans-pro, sans-serif` | `.label()`                    |
| `fieldTitle`  | `em(11/12)`: 11 px, weight 600                    | the title of a field's legend |
| `body`        | `em(1)`: 12 px                                    | a `text` with no `font`       |
| `legendTitle` | `em(14/12)`: 14 px, weight 600                    | the title of a legend block   |
| `subtitle`    | `em(14/12)`: 14 px                                |                               |
| `title`       | `em(1.5)`: 18 px, weight 600                      |                               |

## Behavior

- `Tone` and `TextStyle` are units declared with
  [`Unit`](/python/api/core/typed), and a value of one is the unit called
  with a value. It takes a color from the `tone` scale of its scope, as a
  field's value takes one from its field's scale. It never draws a legend.
- The default options of marks and guides are roles. A `rect`, `circle`,
  `ellipse`, band or region with no `fill` draws `Tone("accent")`. A `text`,
  `polygon` or `petal` with no `fill` draws `Tone("ink")`. Axis lines, ticks
  and text, axis titles and legend labels draw `Tone("muted")`, and the titles
  of legends `Tone("ink")`.
- A render draws as if `Theme.light` were stated around it, so a chart with
  no `scales` draws as before.
- A field of categories with no color of its own takes the theme's
  `discrete` palette. A palette stated after the theme replaces it. A field
  of numbers with no color of its own takes the theme's `continuous`
  gradient, over the field's one domain: a bar filled by its own height
  starts the gradient at 0.
- A theme states only the parts it names. A `"tone"` entry that names only
  `accent` takes the other tones from the scopes around it.
- A palette entry may be a role: `Color.palette({"yes": Tone("accent")})`
  draws the accent of the scope the mark is in.
- A theme spread into a nested chart restyles that chart, its axes and its
  legends, and nothing around it.
- A label's `color` takes a role: `.label("count", color=Tone("ink"))`.
- A theme draws no page. A chart's or layer's
  [`background`](/python/api/core/chart#background) draws one:
  `background=Tone("background")` paints the background tone of the chart's own scales, so
  `chart(data, background=Tone("background"), scales={**Theme.dark})` draws the
  dark page under the chart, its axes and legend included.
  `background={"fill": Tone("background"), "padding": 12}` gives the page a
  margin of 12 pixels past the chart on each side.
- A `TextStyle` value takes a font from the `textStyle` font range of its
  scope, a [`Font.styles`](/python/api/font) table. A `text`'s `font` and a label's
  `font` take one: `font: TextStyle("title")`. Tick labels and legend labels
  draw `caption`, axis titles `label`, mark labels `dataLabel`, the
  title of a field's legend `fieldTitle`, the title of a legend block `legendTitle`,
  and a `text` with no `font` draws `body`.
- A `Font.styles` that states only a `base` rescales every style, the axes'
  included, since the themes state the styles in `em`. A `base` family
  restyles every style that states no family of its own, which is every one
  but `dataLabel`.
