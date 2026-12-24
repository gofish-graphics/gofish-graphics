# render

Renders the chart as an [anywidget](https://anywidget.dev/) that displays in
Jupyter, JupyterLab, VS Code notebooks, and marimo.

::: gofish example:bar-chart hidden
:::

```python
from gofish import chart, spread, rect

chart(seafood, axes=True).flow(spread(by="lake", dir="x")).mark(
    rect(h="count")
).render(w=500, h=300)
```

## Signature

```python
ChartBuilder.render(w=800, h=600, axes=None, legend=None, debug=False, strict=False, renderer=None)
```

`layer([...])` (a mark), `.layer(...)` chains (`LayerBuilder`) and bare marks take the
same options. They are the JS `.render(container, options)` options, in snake
case.

## Parameters

| Parameter  | Type                        | Default | Description                                                                                                                                                                                                               |
| ---------- | --------------------------- | ------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `w`        | `int`                       | `800`   | Width of the whole graphic in pixels, axes, titles and legend included                                                                                                                                                    |
| `h`        | `int`                       | `600`   | Height of the whole graphic in pixels, axes, titles and legend included                                                                                                                                                   |
| `axes`     | `bool \| dict \| None`      | `None`  | Auto-generate axes, labels, and legends; same shape as `chart(axes=...)`. Overrides the outermost chart's `axes` only. Unset, the chart's own `axes` option decides.                                                      |
| `legend`   | `bool \| dict \| None`      | `None`  | The legend block: `True`, `False`, or a dict such as `{"side": "top"}`; see [chart › Legend](/python/api/core/chart#legend). Unset, the default (`True`) applies. A `chart()` option of the same name wins over this one. |
| `debug`    | `bool`                      | `False` | Whether to enable debug rendering                                                                                                                                                                                         |
| `strict`   | `bool`                      | `False` | Whether a note in `widget.diagnostics` is raised as an error instead. See [Diagnostics](#diagnostics) below.                                                                                                              |
| `renderer` | `"svg" \| "canvas" \| None` | `None`  | What draws the marks. Unset, GoFish chooses mark by mark. See [Renderer](#renderer) below.                                                                                                                                |

Returns a `GoFishChartWidget`.

::: tip Axes on the chart or on render
`axes` can be passed to [`chart`](/python/api/core/chart) or to
`render`, as in JS (`chart(data, { axes: true })` or
`.render(container, { axes: true })`). See [chart](/python/api/core/chart) for the full `axes` shape.
A combinator rendered with no `axes` draws no axes of its own, and each chart
inside it draws its own axes and titles, as it would rendered alone.
:::

## Automatic display

A `ChartBuilder` displays itself when it is the **last expression** in a
notebook cell — no `.render()` call is required:

```python
chart(seafood).flow(spread(by="lake", dir="x")).mark(rect(h="count"))
```

This is equivalent to calling `.render()` with its defaults. Call `.render()`
explicitly when you want to set the size or other render options:

```python
chart(seafood, axes=True).flow(spread(by="lake", dir="x")).mark(
    rect(h="count")
).render(w=500, h=300)
```

## Inspecting the IR

`.to_ir()` returns the chart's intermediate representation document (its
`root` and its `tables` as JSON rows) instead of rendering — useful for
debugging or testing:

```python
chart(seafood).flow(spread(by="lake", dir="x")).mark(rect(h="count")).to_ir()
```

## Renderer

By default, GoFish chooses mark by mark, as in JS (see
[render › Renderer](/js/api/core/render#renderer)): a mark that draws 5,000
rows or more, a line through 5,000 points or more, or a mark's labels when it
draws 5,000 or more, is drawn on a `<canvas>`, and everything else is SVG.
`renderer="svg"` draws the whole chart as SVG. `renderer="canvas"` puts every
mark that a canvas can draw on one, and its labels where a canvas can draw them.
A `text` mark that draws many rows, as in a `scatter`, goes on a canvas as labels do.
A text in a `spread` and a single text are SVG. Text on a canvas cannot be selected. Any other value raises an error. [`save` and `to_svg`](/python/api/core/export)
write the whole chart as SVG with any `renderer`.

```python
chart(rows).flow(scatter(x="x", y="y")).mark(circle(r=2)).render(
    w=600, h=400, renderer="svg"
)
```

## Layout warnings

When a chart cannot fit its canvas, the render keeps its size, draws the
chart anyway, and warns, as in JS (see
[render › Layout warnings](/js/api/core/render#layout-warnings)). Once the
widget has rendered, `widget.warnings` is a list with one dict per warning,
with the keys `kind`, `node`, `axis`, `needed`, `available`, `parts` and
`message`. The browser console also prints each one, prefixed
`[gofish:layout]`.

```python
w = chart(barley).flow(
    spread(by="site", dir="x", spacing=110),
    spread(by="year", dir="x", spacing=36),
    scatter(by="variety", y="yield"),
).mark(line(stroke="variety")).render(w=700, h=350)   # display this cell

# In a later cell, after it has rendered:
for warning in w.warnings:
    print(warning["message"])
```

## Diagnostics

The checks that read a table's merges (see [typed › What reads the
merges](/python/api/core/typed#what-reads-the-merges)) report what they find
as in JS (see [render › Diagnostics](/js/api/core/render#diagnostics)). An
error stops the render. A note, `assumed-sum`, says that a number whose merge
is not declared was summed. Once the widget has rendered,
`widget.diagnostics` is a list with one dict per note, with the keys `code`,
`severity`, `site` and `message`. Notes are not printed. With
`render(strict=True)`, a note is an error instead.

```python
w = chart(rows).flow(spread(by="k", dir="x")).mark(rect(h="v")).render()

# In a later cell, after it has rendered:
for d in w.diagnostics:
    print(d["message"])
```

## Notes

- Rendering requires a notebook kernel — `render()` produces a widget. To get
  an SVG file or string, use [`save` / `to_svg`](/python/api/core/export).
- A chart must have a [mark](/python/api/core/mark) before it can be rendered.
