# Tone, TextStyle and Theme

`Tone` and `TextStyle` are built-in units whose values name a job, not a
look: `Tone("muted")`, `TextStyle("title")`. A `Theme` is a plain `scales`
dict that states the colors of the roles. A chart spreads it into its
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
Tone("ink")         # "ink" | "muted" | "accent" | "paper"
TextStyle("title")  # "caption" | "label" | "body" | "subtitle" | "title"
Theme.light
Theme.dark
chart(data, scales={**Theme.dark})
chart(data, scales={"tone": {"color": Color.palette({"accent": "#0a0"})}})
```

## Values

| Unit        | Values                                                    | Key of `scales` |
| ----------- | --------------------------------------------------------- | --------------- |
| `Tone`      | `ink`, `muted`, `accent`, `paper`                         | `tone`          |
| `TextStyle` | `caption`, `label`, `body`, `subtitle`, `title` (ordered) | `textStyle`     |

| Theme         | `ink`     | `muted`   | `accent`  | `paper`   |
| ------------- | --------- | --------- | --------- | --------- |
| `Theme.light` | `black`   | `gray`    | `#4190c5` | `white`   |
| `Theme.dark`  | `#c9c9d3` | `#8a8a99` | `#ffac8a` | `#16161d` |

## Behavior

- `Tone` and `TextStyle` are units declared with
  [`Unit`](/python/api/core/schema), and a value of one is the unit called
  with a value. It takes a color from the `tone` scale of its scope, as a
  field's value takes one from its field's scale. It never draws a legend.
- The default options of marks and guides are roles. A `rect`, `circle`,
  `ellipse`, band or region with no `fill` draws `Tone("accent")`. A `text`,
  `polygon` or `petal` with no `fill` draws `Tone("ink")`. Axis lines, ticks
  and text, axis titles and legend labels draw `Tone("muted")`.
- A render draws as if `Theme.light` were stated around it, so a chart with
  no `scales` draws as before.
- A theme states only the parts it names. A `"tone"` entry that names only
  `accent` takes the other tones from the scopes around it.
- A palette entry may be a role: `Color.palette({"yes": Tone("accent")})`
  draws the accent of the scope the mark is in.
- A theme spread into a nested chart restyles that chart, its axes and its
  legends, and nothing around it.
- A label's `color` takes a role: `.label("count", color=Tone("ink"))`.
- `Tone("paper")` paints nothing yet: a theme draws no page.
- `TextStyle` values are declared but no option reads them yet.
