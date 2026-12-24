# Legends and guides: prior work

This survey looks at how other systems model legends and guides. It is input for the GoFish legends and guides proposal. For each system it gives the model (what the user writes and what the system decides), the API names with a default and a highly customized snippet, the extension point for custom legend content, and what the system does well and where it hits a wall.

How sources were checked. Items marked "(fetched)" were checked against an official page or a paper record during this survey (December 2026). Items marked "(from memory)" were not checked against a page and may have small errors in names or arguments. Where a section mixes both, the mark is on the line or snippet it applies to.

Sources fetched: ggplot2 `guide_custom` reference and the ggplot2 3.5.0 legends blog post; the legendry reference index; the Vega legends docs; the Observable Plot legends doc (GitHub source); the matplotlib legend guide; the Makie Legend docs; the Datawrapper blog post on color keys; search results for Swift Charts `chartLegend`, Highcharts `bubbleLegend`, QGIS `QgsDataDefinedSizeLegend`, ArcGIS JS Legend, tmap v4 legends, Charticulator legends, and paper records for Dykes et al., Riche et al., Kim et al. (DDG), Poco and Heer, Wang et al., Stoiber et al., and AutoLegend.

---

## Part 1. Visualization grammars and libraries

### 1.1 ggplot2 (R)

**Model.** Every non-position aesthetic mapping (`colour`, `fill`, `size`, `shape`, `linetype`, `alpha`, ...) produces a scale, and every scale gets a guide. The user may pick the guide per aesthetic with `guides(colour = guide_xxx())` or with `scale_colour_xxx(guide = ...)`. The system decides the default guide from the scale type: a discrete scale gets `guide_legend()`, a continuous colour or fill scale gets `guide_colourbar()`, a binned scale gets `guide_coloursteps()` (colour) or `guide_bins()` (other aesthetics). Position scales get `guide_axis()`. So in ggplot2, axes and legends are the same kind of thing: guides of scales.

The legend key is drawn by the geom, not by the guide. Each geom has a `draw_key` function (`draw_key_point`, `draw_key_rect`, `draw_key_path`, `draw_key_polygon`, `draw_key_boxplot`, `draw_key_timeseries`, ...) and the user can swap it per layer with `key_glyph = "timeseries"` or `key_glyph = draw_key_rect` (from memory). A legend entry is the stack of the keys of every layer that uses the aesthetic, so a point layer plus a line layer gives a key with a point over a line.

Merging: when two aesthetics map to the same variable and produce guides with the same title and the same labels (and same guide type), ggplot2 merges them into one legend whose keys show both channels (for example, colour and shape on `species` give one legend with coloured shapes). If the titles differ, you get two legends (from memory; the 3.5.0 code merges by a hash of title, key labels, direction and name).

**API names.** `guides()`, `guide_legend()`, `guide_colourbar()` / `guide_colorbar()`, `guide_coloursteps()`, `guide_bins()`, `guide_axis()`, `guide_axis_theta()`, `guide_axis_logticks()`, `guide_none()`, `guide_custom()` (new in 3.5.0, fetched). Theme elements: `legend.position` (`"right"`, `"bottom"`, `"inside"`, `"none"`), `legend.position.inside`, `legend.justification`, `legend.direction`, `legend.key`, `legend.key.size`, `legend.key.spacing.x/y`, `legend.title`, `legend.text`, `legend.frame` (colourbar frame), `legend.location = "plot"` (fetched, 3.5.0). Layer arguments: `show.legend`, `key_glyph`. Guide argument: `override.aes` (from memory).

Default (from memory):

```r
ggplot(mpg, aes(displ, hwy, colour = class)) + geom_point()
```

Most customized built-in legend (3.5.0 style, from memory except `position`/`theme`, which the blog confirms):

```r
ggplot(mpg, aes(displ, hwy, colour = class, size = cyl)) +
  geom_point() +
  geom_smooth(aes(group = class), se = FALSE, key_glyph = "timeseries") +
  guides(
    colour = guide_legend(
      title = "Vehicle class", nrow = 2, position = "bottom",
      override.aes = list(size = 4),
      theme = theme(legend.key.spacing.x = unit(6, "pt"))
    ),
    size = guide_bins(position = "inside")
  ) +
  theme(legend.position.inside = c(0.9, 0.8))
```

`guide_custom()` (fetched): any grid grob placed like a legend, with a title and margins:

```r
p + guides(custom = guide_custom(grid::circleGrob(), title = "My circle",
                                 width = unit(2, "cm"), height = unit(2, "cm")))
```

The blog states that `guide_custom()` "can't read plot properties": it is a static grob, not a function of the scale.

**Extension point.** In 3.5.0 guides were rewritten as `ggproto` classes (`Guide`, `GuideLegend`, `GuideColourbar`, `GuideColoursteps`, `GuideBins`, `GuideAxis`, `GuideCustom`, `GuideNone`), so a package can subclass one and override steps of the build pipeline: `extract_key`, `extract_decor`, `extract_params`, `transform`, `merge`, `build_title`, `build_labels`, `build_decor`, `build_ticks`, `measure_grobs`, `arrange_layout`, `assemble_drawing`, with a constructor via `new_guide(..., super = GuideMy)` (from memory; the blog post does not list these). The second extension point is the key glyph: a new geom or a layer can supply its own `draw_key_*(data, params, size)` function returning a grob. That is "the mark draws its own legend sample", the closest prior art to a legend sample drawn by the chart's own mark.

**Does well.** Axes and legends are one concept (guides of scales). Default guide picked by scale type. The key is drawn by the geom, so new geoms get correct keys for free. Merging by title and labels gives one combined legend for colour plus shape without any user code. 3.5.0 gave per guide position and per guide theme.

**Walls.** A guide is a function of one scale (or a merged set of scales with the same breaks). There is no built-in legend for two scales crossed (bivariate colour), so people draw that as a separate plot (see biscale). `draw_key` gets one row of aesthetics and a box, so the key cannot show a mark in context (for example a whole small glyph with several data-driven parts). `guide_custom` is a static grob. Legends inside the panel are placed in normalized panel coordinates, not data coordinates.

### 1.2 legendry (teunbrand) and ggh4x

**Model.** legendry (by Teun van den Brand, the author of the 3.5.0 guide rewrite) builds guides from parts. It separates four things (fetched, reference index):

- **Keys** say which values the guide shows: `key_auto()`, `key_manual()`, `key_map()`, `key_minor()`, `key_log()`, `key_none()`, range keys (`key_range_auto()`, `key_range_manual()`, `key_range_map()`, `key_range_rle()`), segment keys (`key_segment_manual()`, `key_segment_map()`, `key_dendro()`), group keys (`key_group_split()`, `key_group_lut()`), and special keys (`key_sequence()`, `key_bins()`, `key_upset()`, `key_symbols()`).
- **Primitives** are incomplete guides that draw one kind of part: `primitive_line()`, `primitive_ticks()`, `primitive_labels()`, `primitive_title()`, `primitive_bracket()`, `primitive_box()`, `primitive_fence()`, `primitive_segments()`, `primitive_spacer()`.
- **Gizmos** are special displays for one aesthetic: `gizmo_barcap()`, `gizmo_stepcap()`, `gizmo_density()`, `gizmo_histogram()`, `gizmo_grob()`.
- **Compositions** combine guides, primitives and gizmos: `new_compose()`, `compose_stack()`, `compose_ontop()`, `compose_sandwich()`, `compose_crux()`.

Complete guides built on these: `guide_axis_base()`, `guide_axis_nested()`, `guide_axis_dendro()`, `guide_axis_annotation()`, `guide_axis_plot()`, `guide_axis_symbols()`, `guide_axis_upset()`, `guide_legend_base()`, `guide_legend_cross()` (a cross table for two crossed variables), `guide_legend_group()`, `guide_legend_manual()`, `guide_colbar()`, `guide_colsteps()`, `guide_colring()` (colour ring or arc, for cyclic data), `guide_circles()` (nested size circles).

Customized example (from memory, names fetched):

```r
p + guides(
  colour = compose_sandwich(
    middle = gizmo_density(),           # colour bar drawn as a density of the data
    text = "axis_base"                  # ticks and labels on one side
  ),
  x = guide_axis_nested(key = key_range_auto(sep = "\\."))
)
```

**ggh4x** (also by van den Brand) earlier offered `guide_axis_nested()`, `guide_axis_minor()`, `guide_axis_truncated()`, `guide_dendro()`, `guide_stringlegend()` (labels coloured as the key, no key glyph) (from memory). Its guides are being retired in favour of legendry (from memory).

**Extension point.** The decomposition itself: a guide is (key: which values) x (primitives: parts drawn along a line) x (composition: how parts stack). Gizmos make a legend show data (density, histogram) instead of only the scale.

**Does well.** This is the most compositional legend system surveyed among plotting libraries. It shows that axes, colour bars and size legends share primitives (line, ticks, labels, title, bracket). It has type-specific guides for cyclic colour (`guide_colring`), size (`guide_circles`), crossed discrete (`guide_legend_cross`), and nested categories (`guide_axis_nested`).

**Walls.** It is still bound to ggplot2's guide pipeline: a guide is laid out along one direction from one scale's key. A legend that is a small chart of several scales together, or an exemplar glyph with callouts, is outside it (`gizmo_grob` is a static grob again).

### 1.3 biscale, cowplot and patchwork: the legend as another plot

**Model.** When the guide system cannot draw what is needed, R users build the legend as a separate ggplot and place it next to or inside the main plot.

- **biscale** (Prener, Grossenbacher, Zehr; from memory): `bi_class(df, x, y, style = "quantile", dim = 3)` makes a class column, `bi_scale_fill(pal = "GrPink", dim = 3)` maps it, and `bi_legend(pal = "GrPink", dim = 3, xlab = "Higher % White ", ylab = "Higher Income ", size = 8)` returns a small ggplot (a 3x3 tile grid with axis titles). The user combines them with cowplot:

```r
legend <- bi_legend(pal = "GrPink", dim = 3,
                    xlab = "Higher % White ", ylab = "Higher Income ", size = 8)
ggdraw() + draw_plot(map, 0, 0, 1, 1) + draw_plot(legend, 0.2, 0.65, 0.2, 0.2)
```

- **cowplot** (Wilke): `get_legend(p)` (renamed `get_plot_component(p, "guide-box-right")` in later versions, from memory) pulls the legend grob out of one plot so it can be placed by `plot_grid()`.
- **patchwork** (Pedersen): `p1 + p2 + plot_layout(guides = "collect")` collects identical guides from several plots into one, `guide_area()` reserves a cell for them, and `inset_element(p_legend, left, bottom, right, top)` places any plot as an inset (from memory).

**Does well.** A legend that is a real chart of the scale's domain (a grid of the two classed variables) is exactly what bivariate maps need, and it reuses the full plotting system.

**Walls.** The legend plot is not linked to the main plot. The palette, class breaks and dimension must be passed twice, and nothing checks that they agree. This is a workaround for a closed guide system.

### 1.4 Vega and Vega-Lite (and Altair)

**Model (Vega).** A legend is a guide object in `"legends": [...]` that names one or more scales by channel: `fill`, `stroke`, `shape`, `size`, `opacity`, `strokeDash`, `strokeWidth` (fetched). If several scales share a domain (for example `fill` and `shape` on the same field), one legend shows them together. The legend `type` is `"symbol"`, `"gradient"`, or `"discrete"` (a discrete gradient), and Vega picks it from the scale type when unset (fetched). Many properties tune it: `direction`, `orient` (including `"top-left"` etc. for inside placement, and `"none"` with `legendX`/`legendY`), `title`, `format`, `values`, `tickCount`, `symbolType`, `symbolSize`, `gradientLength`, `gradientThickness`, `labelLimit`, `columns`, `labelExpr` (fetched list, partly).

**Extension point: encode blocks on fixed parts.** `encode` takes blocks named `legend`, `title`, `entries`, `labels`, `symbols`, `gradient` (fetched). Each block is a normal Vega mark encoding (`enter`/`update`/`hover`) that can use the datum of the entry, so a user can restyle any part, change symbol shape per entry, or attach interaction. A user cannot add new parts.

Default:

```json
"legends": [{"fill": "color"}]
```

Customized (fetched pattern, extended from memory):

```json
"legends": [{
  "fill": "color", "shape": "shape", "orient": "top-left", "title": "Species",
  "encode": {
    "symbols": {"update": {"strokeWidth": {"value": 2}, "stroke": {"value": "black"}}},
    "labels": {"interactive": true, "update": {"fontSize": {"value": 12}},
               "hover": {"fill": {"value": "firebrick"}}},
    "legend": {"update": {"stroke": {"value": "#ccc"}, "padding": {"value": 6}}}
  }
}]
```

**Model (Vega-Lite and Altair).** Legends are produced automatically for every non-position channel (`color`, `fill`, `stroke`, `shape`, `size`, `opacity`, `strokeDash`, ...) and set with the `legend` property of the encoding channel, or turned off with `"legend": null` (Altair: `legend=None`). Channels on the same field merge into one legend. `resolve: {"legend": {"color": "independent"}}` controls whether layered or concatenated views share a legend (Altair: `.resolve_legend(color="independent")`). The same `legend.encode` blocks pass through to Vega. `config.legend` sets defaults (from memory).

Interactive legend (from memory):

```json
"params": [{"name": "pick", "select": {"type": "point", "fields": ["series"]}, "bind": "legend"}],
"encoding": {
  "color": {"field": "series", "type": "nominal"},
  "opacity": {"condition": {"param": "pick", "value": 1}, "value": 0.2}
}
```

Altair (from memory):

```python
sel = alt.selection_point(fields=["series"], bind="legend")
alt.Chart(df).mark_area().encode(
    color=alt.Color("series:N", legend=alt.Legend(orient="bottom", columns=4, symbolType="square")),
    opacity=alt.condition(sel, alt.value(1), alt.value(0.2)),
).add_params(sel)
```

**Does well.** The legend is a function of scales, typed by scale type, and merges channels on the same field. Named parts with full mark encodings give deep restyling. Legend selection binding (Vega-Lite `bind: "legend"`) makes the legend a filter with one line.

**Walls.** The parts are fixed (title, entries, symbols, labels, gradient). There is no size legend with nested circles, no bivariate grid, no legend that shows a full glyph. The common workaround is to build the legend as a second concatenated chart (for example a small heatmap of the two binned variables next to a bivariate map), which again duplicates the scale definitions (shared scales by name in Vega mitigate this).

### 1.5 Observable Plot

**Model (fetched).** Plot generates legends for the `color`, `opacity` and `symbol` scales. A scale option `legend: true` adds one to the figure, or the top-level `legend` option sets it for all. Color legends are `"swatches"` (ordinal and categorical) or `"ramp"` (continuous, a gradient strip); symbol legends are swatches only. A quantitative (often threshold) color scale can be shown as swatches. `Plot.legend(options)` renders a stand-alone legend for a scale described by options, and a rendered plot exposes `plot.legend("color")` to get a legend for its own scale (from memory; the fetched doc does not cover it).

Options (fetched): swatches take `tickFormat`, `swatchSize`, `swatchWidth`, `swatchHeight`, `columns`, `marginLeft`, `className`, `opacity`, `width`, and symbol legends also take `fill`, `fillOpacity`, `stroke`, `strokeOpacity`, `strokeWidth`, `r`. Ramps take `label`, `ticks`, `tickFormat`, `tickSize`, `round`, `width`, `height`, margins.

```js
Plot.plot({
  color: { legend: true },
  marks: [
    Plot.dot(penguins, {
      x: "culmen_length_mm",
      y: "body_mass_g",
      fill: "species",
    }),
  ],
});
Plot.legend({
  color: {
    type: "linear",
    domain: [0, 100],
    scheme: "viridis",
    label: "Temperature (°F)",
    width: 320,
  },
});
```

**Wall (fetched, stated in the docs).** "Plot does not yet generate legends for the r (radius) scale or the length scale." The docs suggest building one with marks, as in the spike map example. There is no extension point beyond `className` and `style`; any custom legend is built by hand from marks.

### 1.6 D3 ecosystem

**Model.** D3 has no legend. Two widely used add-ons:

**d3-svg-legend** (Susie Lu, from memory). Three generators: `d3.legendColor()`, `d3.legendSize()`, `d3.legendSymbol()`. Each takes a D3 scale and draws cells (shape plus label), called on a selection:

```js
const legend = d3
  .legendColor()
  .scale(ordinal)
  .shapeWidth(30)
  .orient("horizontal")
  .title("Type");
svg.append("g").attr("class", "legend").call(legend);

d3.legendSize()
  .scale(linearSize)
  .shape("circle")
  .shapePadding(15)
  .labelOffset(20)
  .orient("horizontal");
d3.legendColor()
  .shape("path", d3.symbol().type(d3.symbolTriangle).size(150)())
  .cells([0, 10, 50, 100])
  .labels(({ i, genLength, generatedLabels }) => generatedLabels[i])
  .on("cellclick", (d) => toggle(d));
```

Extension: `.shape(type, path)` sets a custom SVG path for every cell, `.labels(fn)` rewrites labels, `.cells()` picks values, and events (`cellover`, `cellclick`) make it interactive. It dispatches on the generator the user picks, not on the scale type.

**Bostock's color legend notebook** (`@d3/color-legend`, from memory). `Legend(scale, {title, tickSize, width, ticks, tickFormat, ...})` dispatches on the scale kind: an interpolator (sequential, diverging) gives a continuous ramp, a quantize/quantile/threshold scale gives a stepped bar with ticks at the thresholds, and an ordinal scale gives rects. `Swatches(scale, {columns, format, swatchSize})` gives an HTML swatch list. This is a small, clear example of "legend kind chosen by scale type". Plot's legend code descends from it.

**d3-annotation** (Susie Lu, from memory). Not a legend, but the vocabulary of an annotation is relevant to "how to read" legends: an annotation has a **subject** (what it points at, for example a circle or a threshold), a **connector** (line or elbow, optionally with an arrow), and a **note** (title and label). Types: `d3.annotationLabel`, `d3.annotationCallout`, `d3.annotationCalloutElbow`, `d3.annotationCalloutCircle`, `d3.annotationCalloutRect`, `d3.annotationXYThreshold`, `d3.annotationBadge`.

**Does well.** Lu's legends are scale-driven and reusable; Bostock's notebook shows clean type dispatch. **Wall.** They are separate drawings linked to the chart only by sharing a scale object; nothing ties a legend to the marks.

### 1.7 matplotlib and seaborn

**Model (fetched).** A legend is a list of (handle, label) pairs. `ax.legend()` with no arguments collects them from artists that have a label not starting with `_`, as in `handles, labels = ax.get_legend_handles_labels(); ax.legend(handles, labels)`. A **handle** is an artist (a `Line2D`, a `PathCollection`, a `Patch`, ...), and a **legend handler** turns it into the drawn **key**. The docs call one key plus one label an **entry**.

**Handler map: dispatch by artist type (fetched).** A handler is a `HandlerBase` subclass. The `handler_map` keyword updates `Legend.get_legend_handler_map()`, and the lookup tries: the handle itself, then its type, then every type in its MRO. A custom handler implements:

```python
def legend_artist(self, legend, orig_handle, fontsize, handlebox):
```

and adds artists to `handlebox`. `Legend.update_default_handler_map({MyType: MyHandler()})` registers it for every legend. Built-in handlers include `HandlerLine2D`, `HandlerPatch`, `HandlerPathCollection`, `HandlerTuple`, `HandlerErrorbar`, `HandlerStem`, `HandlerPolyCollection` (from memory, except `HandlerLine2D`, `HandlerPatch`, `HandlerTuple`, fetched). A tuple of handles is drawn on top of each other by `HandlerTuple` (or side by side with `ndivide=None`):

```python
ax.legend([(p1, p2)], ["Two keys"], numpoints=1, handler_map={tuple: HandlerTuple(ndivide=None)})
```

**Proxy artists (fetched).** A handle need not be on the axes: `mpatches.Patch(color="red", label="The red data")` is a common way to build a custom legend.

**Colorbar and legend_elements (from memory).** Continuous colour goes through a separate object, `fig.colorbar(mappable, ax=ax, label=..., extend="both")`, which is an axes, not a legend. For scatter plots, `PathCollection.legend_elements(prop="colors"|"sizes", num=4, fmt=..., func=...)` returns (handles, labels) sampled from the scatter's colour or size mapping, so a size legend is possible:

```python
sc = ax.scatter(x, y, c=c, s=s)
h, l = sc.legend_elements(prop="sizes", num=4, func=lambda s: s / 10, alpha=0.6)
ax.add_artist(ax.legend(*sc.legend_elements(), title="Class", loc="upper left"))
ax.legend(h, l, title="Population", loc="lower right")
```

**seaborn (from memory).** Axes-level and figure-level functions take `legend="auto" | "brief" | "full" | False`. `"brief"` shows a sample of evenly spaced values for numeric hue and size, `"full"` shows every level. `sns.move_legend(obj, "upper left", bbox_to_anchor=(1, 1))` relocates one, since matplotlib legends cannot be moved after creation. In `seaborn.objects`, `so.Plot(df, x=..., y=..., color="species").add(so.Dot())` adds a legend automatically for each mapped property, with semantic merging like ggplot2, and has few legend options (some control through `.theme()` and `.layout()`).

**Does well.** The handler map is a clean, open dispatch: any new artist type gets a legend key by registering one handler, and a tuple composes keys. Proxy artists make any legend possible.

**Walls.** The legend is not tied to scales at all. It is tied to artists, so matplotlib does not know that a colour belongs to a data value, and there is no automatic legend for a mapping except `legend_elements`. Continuous colour is a separate colorbar axes. Each key is drawn in a fixed small `handlebox`; a large annotated exemplar has to be drawn as a separate inset axes.

### 1.8 Makie (Julia)

**Model (fetched).** `Legend(fig[1, 2], ax)` or `axislegend(ax; position = :rt)` collects every plot with a `label` attribute. An entry is a list of **legend elements** layered in one **patch**: `LineElement`, `MarkerElement`, `PolyElement`. The positions of elements inside the patch are set by `linepoints`, `markerpoints`, `polypoints` in a 1 by 1 box. Standard plot types convert to elements automatically. `merge = true` layers all plots with the same label into one entry; `unique = true` reduces repeats of same type and label. `label = "cos" => (; markersize = 15)` overrides attributes for the entry. `Colorbar(fig[1, 2], hm; label = "...")` is separate.

Customized (fetched):

```julia
elem_1 = [LineElement(color = :red, linestyle = nothing),
          MarkerElement(color = :blue, marker = 'x', markersize = 15, strokecolor = :black)]
elem_2 = [PolyElement(color = :red, strokecolor = :blue, strokewidth = 1),
          LineElement(color = :black, linestyle = :dash)]
Legend(f[1, 2], [elem_1, elem_2], ["Line & Marker", "Poly & Line"], patchsize = (35, 35), rowgap = 10)
```

**Extension point: dispatch on plot type.** A recipe defines `Makie.legendelements(plot::MyRecipe, legend)` returning a vector of `LegendElement`s (from memory; the fetched docs do not document it, and Julia Discourse threads say the source is the reference). This is the Julia version of matplotlib's handler map, using multiple dispatch.

**Does well.** Composing several elements per entry is first class. Type dispatch for recipes. Legends are layout blocks in the figure grid, so they are positioned like any other block.

**Walls.** Only three element kinds; the patch is a unit box. The dispatch hook is undocumented. No scale-driven legend for size or crossed variables.

### 1.9 Plotly (from memory)

**Model.** A legend lists traces (or, for pie charts, slices). Each trace has `showlegend`, `name`, `legendgroup`, `legendgrouptitle_text`, `legendrank`. Plotly Express sets these from `color=`, `symbol=`, `line_dash=`. Continuous colour uses a `coloraxis` with a `colorbar`. Since about 5.15, several legends are allowed (`legend`, `legend2`, ... with `trace.legend = "legend2"`).

```python
fig = px.scatter(df, x="gdp", y="life", color="continent", size="pop")
fig.update_layout(legend=dict(orientation="h", y=-0.2, itemsizing="constant",
                              groupclick="toggleitem", title_text="Continent"))
```

Clicking toggles a trace, double-clicking isolates one (`itemclick`, `itemdoubleclick`). **No size legend** for `size=`; the common workaround is to add dummy traces with fixed marker sizes. **Wall:** legend = list of traces; no custom content except dummy traces and annotations.

### 1.10 ECharts (from memory)

**Model.** Two components. `legend` lists series or data names (`data`, `icon`, `formatter`, `selectedMode`, `orient`, `itemWidth`, `itemHeight`); clicking toggles series. `visualMap` is both the scale and its legend: it maps a data dimension to visual channels and draws a control for it.

```js
visualMap: {type: "continuous", min: 0, max: 100, calculable: true, dimension: 2,
            inRange: {color: ["#313695", "#ffffbf", "#a50026"], symbolSize: [4, 30]},
            outOfRange: {color: "#ccc"}}
visualMap: {type: "piecewise", pieces: [{gt: 0, lte: 50, label: "low"}, {gt: 50, color: "red"}]}
```

With `calculable: true` the continuous `visualMap` has handles that filter the data range interactively; the piecewise one toggles pieces. **Does well:** the legend is the place where the mapping is defined and also the filter (Riche et al.'s interactive legend in production form). It maps several channels at once (`color`, `symbolSize`, `opacity`, `colorLightness`). **Wall:** fixed widget with options; `formatter` for text is the main hook.

### 1.11 Highcharts (fetched in part)

Standard legend: `legend: {layout, align, verticalAlign, symbolWidth, symbolHeight, labelFormatter, useHTML, itemStyle}` (from memory). `labelFormatter` returns HTML when `useHTML: true`, which is the only content hook. Bubble legend (fetched): `legend.bubbleLegend.enabled = true` (needs `highcharts-more.js`) draws nested bubbles with connector lines and labels; with no `ranges` it builds three bubbles from the series data, and with custom `ranges: [{value: 14}, {value: 89}]` it uses `minSize`/`maxSize` and `sizeBy` like the bubble series. `connectorDistance`, `connectorColor`, `labels.formatter` tune it. This is one of the few chart libraries with a built-in nested size legend.

### 1.12 Swift Charts (fetched in part)

**Model.** Marks request a legend through style-by modifiers: `.foregroundStyle(by: .value("Region", r))`, `.symbol(by:)`, `.lineStyle(by:)`. The chart builds a legend from these. Scales: `.chartForegroundStyleScale(["Cats": .orange, "Dogs": .blue])` (or `domain:range:`), `.chartSymbolScale(...)`, `.chartLineStyleScale(...)` (from memory). Legend modifiers: `.chartLegend(.hidden)` / `.chartLegend(_ visibility:)` (fetched name), `.chartLegend(position:alignment:spacing:)`, and `.chartLegend(position:alignment:spacing:content:)` where `content` is a `@ViewBuilder` closure that **replaces the whole legend with any SwiftUI view** (fetched). Default position is automatic, alignment and spacing default to nil.

```swift
Chart(data) { BarMark(x: .value("Month", $0.month), y: .value("Sales", $0.sales))
                .foregroundStyle(by: .value("Region", $0.region)) }
.chartForegroundStyleScale(["North": .blue, "South": .orange])
.chartLegend(position: .bottom, alignment: .leading, spacing: 12) {
    HStack { ForEach(regions, id: \.self) { r in
        HStack(spacing: 4) { Circle().fill(color(r)).frame(width: 8); Text(r).font(.caption) } } }
}
```

**Does well.** A full slot: any view. **Wall:** the slot gets no data. The closure takes no argument, so the user must rebuild the colours and the domain by hand (no render prop). Forum threads show users replacing the legend just to fix text colour or wrapping, which says the default is not styleable enough. Only one legend slot per chart.

### 1.13 Bokeh (from memory)

Glyph methods take `legend_label=`, `legend_field=` (client side grouping) or `legend_group=` (Python side). A `Legend` holds `LegendItem(label=..., renderers=[r1, r2])`; several renderers in one item are drawn on top of each other. `p.add_layout(Legend(items=[...]), "right")`, `p.legend.click_policy = "hide" | "mute"`. Continuous colour: `ColorBar(color_mapper=mapper)`. In BokehJS each glyph view implements `draw_legend_for_index(ctx, bbox, index)`, so, as in ggplot2, **the glyph draws its own legend sample**. No user hook for custom content short of a custom extension model.

### 1.14 Tableau, Flourish, Datawrapper (brief)

- **Tableau (from memory).** Dropping a field on Color, Size or Shape creates a legend card (color legend, size legend, shape legend). Users edit colours, sort, and click items to highlight. A legend on a dashboard is a floating or tiled object. For custom legends (bivariate, annotated), the standard workaround is a separate worksheet built to look like a legend and placed on the dashboard, sometimes used as a filter action. So "legend = another chart" again.
- **Flourish (from memory).** Each template has a legend section (categorical swatches, continuous ramp, size key in some templates) with show, position and filter-on-click options. No custom content.
- **Datawrapper (fetched blog; product options from memory).** Datawrapper's own writing calls these **color keys**. They list: standard legends for categorical and quantitative scales; direct labels instead of a key; **colored words in the title or description** (the "highlight in the headline" style); keys that show the data distribution (histogram or strip plot under the ramp); keys with extra information (units, totals); unusual forms (gauges, cyclic keys). Their advice: prefer direct labels, order keys like the chart, label only distinguishable classes, mirror the chart's design (for example outlines) in the key, show uneven class widths. Symbol maps have a size legend (from memory: options for showing it and choosing values).

### 1.15 Glyph-authoring systems: Charticulator, Data Illustrator, Lyra, Atlas, Mascot.js

- **Charticulator** (Ren, Lee, Brehmer, InfoVis 2018). Every data binding creates a scale, and legends are added per scale. The docs say it uses a predefined legend for each scale type: a color legend for categorical data, a color legend for numerical data, and a **range legend** for numerical data, which is drawn along an axis and shows the size (height or width) of a glyph part rather than a position (fetched, from a mirrored doc). Users report there is no legend for a shape binding (fetched forum thread).
- **Data Illustrator** (Liu et al., CHI 2018, from memory). Bindings of glyph properties to data produce axes and legends tied to the binding; like Charticulator, one per encoding.
- **Lyra** (Satyanarayan and Heer, EuroVis 2014) and **Lyra 2** (Zong et al., VIS 2020) (from memory). Lyra compiles to Vega, so its legends are Vega legends, added per scale, with Vega's fixed parts.
- **Atlas** (Liu et al., VIS 2021) and **Mascot.js** (Liu et al., "Manipulable Semantic Components in Data Visualization Scenegraph", TVCG 2024) (from memory). Mascot has scene-level `axis(...)` and `legend(channel, field, ...)` calls that read encodings recorded on the scene graph.

**Finding.** Every glyph-authoring tool surveyed generates **one legend per encoding (channel x field)**. None generates a legend for the glyph as a whole, that is, one exemplar glyph with each encoded part annotated. That "how to read" key is always drawn by hand (see Lupi, Accurat, Part 4).

---

## Part 2. Maps and cartography

### 2.1 QGIS

**Model.** The legend is derived from the layer **renderer** (single symbol, categorized, graduated, rule-based, heatmap, point cluster, ...). The layer tree in the Layers panel shows one legend node per category or class; the print layout **Legend item** is a view of the same tree that the user can edit (rename, reorder, hide, group, split into columns) (from memory, consistent with fetched manual search results).

**Customization.** Per legend node, the user can set a **custom patch shape** (a `QgsLegendPatchShape` defined by geometry, saved in the style manager; since about 3.14, from memory) and a **custom symbol** that overrides the layer symbol while still respecting the patch settings, plus minimum and maximum symbol size (fetched). Labels can use expressions.

**Data-defined size legend (fetched API, from memory UI).** When a point symbol's size is data-defined, Layer Properties offers a data-defined size legend (`QgsDataDefinedSizeLegend`) in two styles: **separated legend items** (one node per size class, each a symbol of that size) and **collapsed legend** (all sizes nested in one node, concentric circles aligned at the bottom with leader lines to labels). Font, colour and alignment options apply only to the collapsed form (fetched). Bug reports show the separated form drawing raw instead of scaled sizes, which shows how easy it is for a legend to drift from the map's size scale when it recomputes the mapping instead of reading it.

**Does well.** Legend derived from renderer; nested size legend built in; legend patches let a key look like the feature (a river squiggle, a building footprint). **Walls.** Fixed node kinds; no bivariate legend (users build one by hand as an image or with plugins).

### 2.2 ArcGIS Pro and ArcGIS Maps SDK for JavaScript

**Model.** The legend is derived from the layer's renderer and its visual variables (from memory): `SimpleRenderer`, `UniqueValueRenderer` (one swatch per value), `ClassBreaksRenderer` (one swatch per class), visual variables `color` (ramp), `size` (proportional symbols, shown as graduated symbols), `opacity`, `rotation`, `DotDensityRenderer` (legend states "1 dot = N units"), `HeatmapRenderer` (ramp), and the **relationship renderer** (a bivariate `UniqueValueRenderer` made by the smart mapping module) whose legend is a 2x2, 3x3 or 4x4 grid, often rotated 45 degrees into a diamond with "High"/"Low" axis labels. Predominance renderers get a ranked list. `legendOptions` on renderers and visual variables set titles and hide or show parts.

JS widget (fetched): `new Legend({view, layerInfos: [{layer, title}], style: {type: "card", layout: "auto" | "side-by-side" | "stack"}})`; default style `"classic"`. The widget is deprecated in 4.34 for the `<arcgis-legend>` component (`legendStyle`, `cardStyleLayout`). ArcGIS Pro layouts add a legend element with per-item patch shapes, feature counts, and arrangement options (from memory).

**Does well.** The richest set of renderer-typed legends in mapping, including bivariate grids and dot density. **Wall:** closed widget; custom legends are drawn as graphics or HTML.

### 2.3 Web map libraries: Mapbox GL JS, MapLibre, Leaflet, deck.gl, kepler.gl, Felt, CARTO

- **Mapbox GL JS and MapLibre (from memory).** No legend at all. Styling is data-driven expressions (`["interpolate", ["linear"], ["get", "pop"], 0, "#fff", 1e6, "#f00"]`), and examples build legends by hand in HTML, often by reading the stops back out of the expression. Nothing links them.
- **Leaflet (from memory).** `L.control({position: "bottomright"})` with an `onAdd(map)` that returns any DOM node; the official choropleth tutorial builds the legend from the same `getColor(d)` function as the map. A pure slot.
- **deck.gl (from memory).** No legend; users write React.
- **kepler.gl (from memory).** Auto map legend panel per layer, showing colour and radius scales as defined in the layer config.
- **Felt (from memory).** Auto legend from layer style, user-editable labels.
- **CARTO (from memory).** Builder generates legends per style type (color bins, color category, proportional size); in code, `@carto/react` widgets or hand-built legends.
- **geoplot (Python, from memory).** `legend=True, legend_var="hue" | "scale"`, delegating to matplotlib. **Kartograph** has no legend.

### 2.4 tmap (R)

**Model (fetched in part).** tmap 4 pairs every visual variable with a scale and a legend: `tm_polygons(fill = "HPI", fill.scale = tm_scale_intervals(n = 6, values = "brewer.yl_gn"), fill.legend = tm_legend(title = "Happy Planet Index", orientation = "landscape"))`. Scale functions include `tm_scale_categorical()`, `tm_scale_ordinal()`, `tm_scale_intervals()`, `tm_scale_continuous()`, `tm_scale_discrete()`, `tm_scale_bivariate()`; legend functions include `tm_legend()`, `tm_legend_hide()`, `tm_legend_combine("fill")` (merge this legend with another visual variable's legend), and `tm_legend_bivariate(xlab, ylab)` (fetched names). `tm_scale_bivariate()` takes two scale objects and accepts every scale kind except continuous (fetched). `tm_add_legend(type = ..., labels = ..., fill = ...)` adds a manual legend (from memory).

**Does well.** The scale and legend are both explicit per visual variable, with a bivariate legend built in. Legend combination is explicit rather than inferred. **Wall:** fixed legend types.

### 2.5 Bivariate choropleth legend in D3 (from memory)

Bostock's "Bivariate choropleth" notebook draws the legend as a small chart: a 3x3 grid of rects rotated 45 degrees, with two arrow axes labeled with the two variables. Built by hand from the same `x` and `y` quantile scales as the map. It is the canonical web example of "legend = a chart of the scale's domain".

### 2.6 Cartographic theory

- **Dykes, Wood and Slingsby, "Rethinking Map Legends with Visualization", IEEE TVCG 16(6):890-899, 2010 (InfoVis 2010)** (fetched record). A design paper that gives guidelines for legends in dynamic, interactive maps, expressed through three themes: **the Ground Truth Legend** (a legend that shows what the symbols correspond to in the world, for example photos linked to map symbols), **the Legend as Statistical Graphic** (the legend shows the distribution of the data over the symbol classes, for example a histogram of how much area each class covers in the current view), and **the Map is the Legend** (the map itself is made interactive so that querying it explains the symbols). Relevance: the clearest argument that a legend should be a chart of the data in the scale's domain, responsive to the current view, rather than a fixed list. It also prefigures Datawrapper's "histogram keys" and legendry's `gizmo_histogram`.
- **Textbooks (from memory).** Dent, Torguson and Hodler (_Cartography: Thematic Map Design_), Slocum, McMaster, Kessler and Howard (_Thematic Cartography and Geovisualization_), and Brewer (_Designing Better Maps_) all treat the legend as a component of the map layout with a standard taxonomy by symbolization: categorical (qualitative) legends, classed (graduated colour) legends with ranges or class boundaries, unclassed (continuous ramp) legends, proportional symbol legends in **nested** (overlapping, aligned at the bottom) or **linear** (side by side) arrangement, with guidance to pick round values spanning the data range, and dot density legends ("1 dot = 1,000 people"). Common rules: do not title the legend "Legend"; order classes to match the map; include only symbols that need explanation; and match the legend's symbols exactly to the map's (size, outline, background). A distinction appears between legends that show symbols in isolation and legends that show them in context (a "miniature map" or a sample of the map as the key); I could not confirm the specific terms "natural legend" and "abstract legend" as a standard pair in these texts.
- **Bertin, _Semiology of Graphics_ (1967; English 1983) (from memory).** Bertin describes reading a graphic in stages: **external identification** (which components of the data are represented, and by which visual variables, which the reader gets from the title and the legend), then internal identification and perception of correspondences. The legend is the means of external identification; Bertin's ideal is a graphic whose legend can be learned once and then dropped from attention.

---

## Part 3. UI and document frameworks: patterns for "nice default plus replaceable parts"

### 3.1 SwiftUI `Label`, `LabeledContent`, `LabelStyle` (from memory)

`Label("Rain", systemImage: "cloud.rain")` is a pair of an **icon** and a **title**, exactly the shape of a legend entry. Its look is chosen by a style that is read from the environment: `.labelStyle(.iconOnly | .titleOnly | .titleAndIcon)`, or a custom style:

```swift
struct KeyStyle: LabelStyle {
  func makeBody(configuration: Configuration) -> some View {
    HStack(spacing: 4) { configuration.icon.frame(width: 12); configuration.title.font(.caption) }
  }
}
VStack { Label("North", systemImage: "circle.fill"); Label("South", systemImage: "square.fill") }
  .labelStyle(KeyStyle())        // applies to every Label below this view
```

The style receives the parts as already built views (`configuration.icon`, `configuration.title`) and arranges them. `LabeledContent("Speed") { Text("5 km/h") }` is the same for a label and a value. Pattern: **parts are fixed and typed; a style object, set once on an ancestor and inherited, decides how parts are arranged**.

### 3.2 HTML and CSS (from memory)

- `<fieldset><legend>Shipping</legend>...</fieldset>`: the word "legend" in HTML is the caption of a group of controls.
- `<figure>...<figcaption>...</figcaption></figure>`: caption attached to a figure.
- `<dl><dt>term</dt><dd>description</dd></dl>`: a description list, the semantic shape of a key (sample, meaning).
- `::marker`, `list-style-type`, `@counter-style`: the marker of a list item is generated by the item, can be restyled, and can be replaced by `content:` on `::marker`. This is the CSS form of "the item draws its own sample, the author may override it".

### 3.3 Typst `figure`, `caption`, show rules (from memory)

`#figure(image("x.png"), caption: [Growth by region])` builds an element with fields (`body`, `caption`, `kind`, `supplement`, `numbering`, `counter`). Two rule kinds customize it document-wide:

```typst
#set figure.caption(position: top)                       // set rule: change a parameter default
#show figure.caption: it => [
  *#it.supplement #context it.counter.display(it.numbering)*: #it.body
]                                                         // show rule: replace the default rendering
#show figure.where(kind: table): set figure.caption(position: top)   // selector by field
#outline(target: figure.where(kind: image))               // a list of all figures, built from the same elements
```

Pattern: **an element is data with a default rendering; a show rule is a function from the element to content, chosen by a selector (`where(kind: ...)`), that replaces the default anywhere in scope.** The `outline` shows the same elements reused in a second view. This is the closest document-system analog to "legend = default rendering of a scale, replaceable by a function of that scale, selected by its type".

### 3.4 React patterns (from memory)

- **Recharts.** `<Legend layout="horizontal" align="center" verticalAlign="bottom" iconType="circle" formatter={(value, entry) => ...} />`. The `content` prop replaces the whole legend with a component or function that receives the computed `payload` (one entry per series with `value`, `color`, `type`):

  ```jsx
  <Legend
    content={({ payload }) => (
      <ul>
        {payload.map((e) => (
          <li key={e.value} style={{ color: e.color }}>
            {e.value}
          </li>
        ))}
      </ul>
    )}
  />
  ```

  This is a **render prop**: unlike Swift Charts' slot, the replacement gets the data.

- **visx** (`@visx/legend`). `LegendOrdinal`, `LegendLinear`, `LegendQuantile`, `LegendThreshold`, `LegendSize` take a d3 scale and compute labels. With a function child, the user renders each item from parts `LegendItem`, `LegendLabel`, and a shape (`shape="circle"` or a component):

  ```jsx
  <LegendOrdinal scale={color} labelFormat={(l) => l.toUpperCase()}>
    {(labels) =>
      labels.map((label, i) => (
        <LegendItem key={i} margin="0 5px">
          <svg width={12} height={12}>
            <circle r={6} cx={6} cy={6} fill={label.value} />
          </svg>
          <LegendLabel align="left">{label.text}</LegendLabel>
        </LegendItem>
      ))
    }
  </LegendOrdinal>
  ```

  Note the choice of component by scale type (`LegendOrdinal`, `LegendThreshold`, `LegendSize`), done by the user.

- **Nivo.** A `legends` array of option objects: `{anchor: "bottom-right", direction: "column", itemWidth: 80, itemHeight: 20, symbolSize: 12, symbolShape: "circle", effects: [{on: "hover", style: {itemOpacity: 1}}]}`. `symbolShape` may be a component. Style object with one shape slot.
- **Headless components (Radix, React Aria).** The library supplies state, behaviour and accessibility; the user supplies all markup. Radix uses compound parts (`<Select.Root><Select.Trigger/><Select.Content><Select.Item/>`) and `asChild` to swap the element of a part; React Aria supplies hooks (`useListBox`, `useOption`) or unstyled components with render props for state (`className={({isSelected}) => ...}`).

### 3.5 Jetpack Compose slots (from memory)

Material components take composable lambdas for named slots: `ListItem(headlineContent = { Text("North") }, leadingContent = { Box(Modifier.size(12.dp).background(Blue)) }, trailingContent = { Text("42%") })`, `TopAppBar(title = { ... }, navigationIcon = { ... })`, `Scaffold(topBar = ..., bottomBar = ...)`. The component owns layout and spacing; each slot is any content. `leadingContent` is a legend key slot by another name.

### 3.6 The general patterns

| Pattern                      | Example                                             | What the user replaces                       | Gets data?                  |
| ---------------------------- | --------------------------------------------------- | -------------------------------------------- | --------------------------- |
| Options on a fixed widget    | Plot, Plotly, ECharts, Highcharts                   | nothing; tunes numbers and strings           | no                          |
| Encode blocks on fixed parts | Vega `encode.symbols/labels/...`                    | style of each named part                     | yes, per entry datum        |
| Style object, inherited      | SwiftUI `LabelStyle`, ggplot2 `theme()`             | arrangement of fixed parts                   | parts as built views        |
| Slot                         | Swift Charts `content:`, Compose, Leaflet `onAdd`   | a named region, any content                  | no                          |
| Render prop                  | Recharts `content`, visx children                   | whole legend or each item                    | yes (payload, labels)       |
| Show rule                    | Typst `show figure.caption: it => ...`              | default rendering of an element, by selector | yes (the element)           |
| Handler map by type          | matplotlib `handler_map`, Makie `legendelements`    | the key for one artist type                  | yes (the handle)            |
| Key drawn by the mark        | ggplot2 `draw_key_*`, Bokeh `draw_legend_for_index` | the sample glyph per layer                   | yes (one row of aesthetics) |
| Composable parts             | legendry keys x primitives x compositions           | any part, and how parts combine              | yes (the key)               |

---

## Part 4. Research literature

**Riche, Lee, Plaisant. "Understanding Interactive Legends: a Comparative Evaluation with Standard Widgets." Computer Graphics Forum 29(3):1193-1202, 2010 (EuroVis 2010). DOI 10.1111/j.1467-8659.2009.01678.x** (fetched record). Defines interactive legends as controls that combine the look of a static legend with widget interaction (filtering and highlighting by clicking or brushing legend items), gives a taxonomy of interactive legend designs by data type, and compares them to standard widgets. Results: interactive legends speed up perceiving the mapping from data to visual encoding; interaction time depends on data type; ordinal controls beat numerical ones. Relevance: supports making the legend a selection source (Vega-Lite `bind: "legend"`, ECharts `visualMap`), and supports type-driven legend design.

**Willett, Heer, Agrawala. "Scented Widgets: Improving Navigation Cues with Embedded Visualizations." IEEE TVCG 13(6), 2007 (InfoVis 2007)** (from memory). Adds small embedded charts (histograms, bars) to UI controls to show how data is distributed over the control's values. Relevance: a "scented legend" is a legend whose entries or ramp show data counts, the same idea as Dykes et al.'s "legend as statistical graphic", Datawrapper's histogram keys and legendry's `gizmo_histogram`.

**Legends as filters.** Beyond Riche et al., the pattern is standard in products (Tableau highlight legends, Spotfire, Plotly click to toggle, ECharts `visualMap`). I did not find a separate canonical paper titled "legends as filters"; the idea is covered by Riche et al. and by dynamic query work (Ahlberg and Shneiderman, 1994, from memory).

**Dykes, Wood, Slingsby 2010** (see 2.6). The main paper that rethinks the legend itself.

**Borgo, Kehrer, Chung, Maguire, Laramee, Hauser, Ward, Chen. "Glyph-based Visualization: Foundations, Design Guidelines, Techniques and Applications." Eurographics 2013 State of the Art Report** (from memory). Surveys glyph design. Among its guidelines: glyphs must be learnable, and a glyph design needs an explanation of its mapping (a key) because a glyph packs many variables. It does not give a method for producing that key. Relevance: confirms the need for a whole-glyph legend and that the field treats it as hand-made.

**Ying et al. "MetaGlyph: Automatic Generation of Metaphoric Glyph-based Visualization." IEEE TVCG 29(1), 2023 (VIS 2022); arXiv 2209.05739** (fetched record; authors from memory: Lu Ying, Xinhuan Shu, Dazhen Deng, Yuchen Yang, Tan Tang, Lingyun Yu, Yingcai Wu). Generates metaphoric glyphs from a spreadsheet. The retrieved text does not address legends. **Ying et al. "GlyphCreator: Towards Example-based Automatic Generation of Circular Glyphs." IEEE TVCG 28(1), 2022 (VIS 2021)** (from memory). Generates circular glyphs from examples; I found no legend generation in it. Relevance: automatic glyph generators do not yet generate the glyph's key.

**Zhang, Sultanum, Bezerianos, Chevalier. "DataQuilt: Extracting Visual Elements from Images to Craft Pictorial Visualizations." CHI 2020** (from memory). Users take visual elements from images and bind them to data to make pictorial charts. Legends are part of the authored output rather than generated. Relevance: pictorial and glyph authoring tools leave the "how to read" key to the user.

**Lupi and Posavec, _Dear Data_ (2016); Lupi, "Data Humanism" (2017)** (from memory). Every Dear Data postcard has, on its back, a hand-drawn legend that explains each part of the glyph ("each line is a time I said thank you; colour = who; a dot means it was to a stranger"). Accurat's published graphics often include a "how to read" key: one exemplar glyph drawn large with callouts naming each encoded part. Relevance: this is the target design, a legend that is one exemplar of the chart's own glyph plus annotations. It is common in data journalism and design, and no plotting library surveyed generates it.

**Wilkinson, _The Grammar of Graphics_ (2nd ed., 2005), chapter on guides** (from memory). Guides are the components that help a reader map from graphic back to data. Wilkinson separates **scale guides** (axes and legends, which are functions of a scale and are generated from it) from **annotation guides** (titles, footnotes, text and form guides such as reference lines placed by the author). In GoG an axis and a legend are the same kind of thing, a guide for one dimension of the aesthetic space; ggplot2 inherits this. Relevance: gives the vocabulary "guide" and the split between scale-driven and author-placed guides. A "how to read" exemplar glyph sits between the two: it is generated from scales but placed and annotated like an annotation guide.

**Bertin (1967)** (see 2.6). Legend as the means of external identification.

**Mackinlay. "Automating the Design of Graphical Presentations of Relational Information." ACM TOG 5(2), 1986 (APT)** (from memory). Automatic choice of encodings by data type (nominal, ordinal, quantitative) and expressiveness and effectiveness criteria. Legends are not the focus. Relevance: the type-driven choice of encoding by data type is the same rule a type-driven legend uses (the legend kind should follow from data type x channel).

**Kindlmann and Scheidegger. "An Algebraic Process for Visualization Design." IEEE TVCG 20(12), 2014** (from memory). Argues that important changes in the data should be visible and visual changes should mean data changes (the mapping should be invertible where it matters). Relevance: a legend is the reader's inverse of the mapping, so a legend that does not match the actual scale (the QGIS separated-size bug, the biscale double specification) breaks this directly.

**Kim, Schweickart, Liu, Dontcheva, Li, Popović, Pfister. "Data-Driven Guides: Supporting Expressive Design for Information Graphics." IEEE TVCG 23(1), 2017 (InfoVis 2016)** (fetched record). Designers generate guides from data (encoding length, area, and position) and use them to draw, place and measure custom shapes; when data changes, the shapes deform with the guides. Relevance: despite the name, "guides" here are construction guides for drawing custom marks, not legends. It is related only in that it treats custom pictorial shapes as data driven. Worth citing to avoid a name clash: in GoFish "guide" should mean the reader-facing scale guide.

**Poco and Heer. "Reverse-Engineering Visualizations: Recovering Visual Encodings from Chart Images." Computer Graphics Forum 36(3):353-363, 2017 (EuroVis 2017). DOI 10.1111/cgf.13193** (fetched record). Classifies text in chart images by role (including legend title and legend label) and mark types with a CNN, and infers a Vega-Lite-like encoding specification. Relevance: shows that the legend is the part of a chart that carries the encoding, and that reading it is how a machine (or person) recovers the spec. A follow-up by Poco, Mayhua and Heer (TVCG 2018, "Extracting and Retargeting Color Mappings from Bitmap Images of Visualizations", from memory) recovers colour scales from legends.

**Liu, Mei, Jiang, Tan, Yuan. "AutoLegend: A User Feedback-Driven Adaptive Legend Generator for Visualizations." arXiv 2407.16331, 2024** (fetched). Extracts symbols and encoding channels from charts and searches a legend design space (derived from 20 years of IEEE VIS paper legends) with a learned scoring model that updates from user edits; generates interactive legends with highlighting, filtering and lookup. Metrics include avoiding overlap with the chart, ink balance, space use, organization, text readability, and correspondence. Relevance: the only paper found that generates legends automatically from a specification and treats legend design as a search problem. It still produces per channel legends, not whole-glyph keys.

**Stoiber, Grassinger, Pohl, Stitz, Streit, Aigner. "Visualization Onboarding: Learning How to Read and Use Visualizations." VisComm Workshop, IEEE VIS 2019** (fetched record), and **Stoiber et al. "Comparative Evaluations of Visualization Onboarding Methods" (Visual Informatics, 2022)** (fetched record). Onboarding is any support that teaches a reader to read an unfamiliar visualization type: step-by-step guides, scrollytelling, video, in-place annotated explanations. They found that familiar types need no onboarding. Relevance: a "how to read" legend is the static, in-place form of onboarding; the need scales with how unfamiliar the encoding is (custom glyphs need it, bar charts do not).

**Wang, Sundin, Murray-Rust, Bach. "Cheat Sheets for Data Visualization Techniques." CHI 2020. DOI 10.1145/3313831.3376271** (fetched record). Proposes cheat sheets for a visualization technique with six parts: anatomy, construction, visual patterns, pitfalls, false friends, well-known relatives. Relevance: the "anatomy" part is a labeled exemplar of the chart with callouts naming each encoded part, which is the same form as an exemplar-glyph legend. It is a strong precedent for the design and for its parts (exemplar, callout, label).

**Kwon and Lee. "A Comparative Evaluation on Online Learning Approaches using Parallel Coordinate Visualization." CHI 2016** (from memory). Compares tutorial styles (static, video, interactive) for learning to read parallel coordinates; interactive tutorials helped most. Relevance: background for onboarding; less direct.

**Automatic legend generation for custom or nested glyphs.** I searched for a paper that generates a whole-glyph "how to read" legend from a specification and found none. The closest are AutoLegend (per-channel legends from a chart), the 2007 "Surface Glyphs for Visualizing Multimodal Volume Data" paper from Ulm, which mentions that a visual legend is generated automatically from the chosen glyph setup (fetched search snippet, secondary to the paper), and the glyph-authoring tools above, which generate per-encoding legends. This looks like an open gap that GoFish could fill.

---

## Part 5. Synthesis

### 5.1 Architectural models

1. **Legend = fixed widget configured by options.** Observable Plot, Plotly, ECharts `legend`, Highcharts, Nivo, Flourish, ArcGIS JS widget. The system decides everything from the scale; the user tunes numbers, strings, and positions. Simple, good defaults, no composition. Missing legend kinds (Plot's size legend, Plotly's size legend) cannot be added.
2. **Encode blocks on fixed parts.** Vega and Vega-Lite (and Altair). The parts (title, entries, symbols, labels, gradient) are fixed, but each is a full mark encoding with access to the entry's datum. Deep restyling, interaction, still no new parts.
3. **Legend = scale guide, key drawn by the mark.** ggplot2 (`draw_key_*`, `key_glyph`), Bokeh (`draw_legend_for_index`), Swift Charts (style-by modifiers). Each scale gets a guide picked by scale type; each layer draws its own sample in the key box; guides with equal title and labels merge. This gets the right sample for new marks for free and gives one concept for axes and legends. It stops at one row of aesthetics in a small box.
4. **Handler map by artist type.** matplotlib `handler_map` (dispatch on type and MRO), Makie `legendelements` (multiple dispatch), and composition by tuple or element list. Open and composable at the key level, but keyed to artists, not to scales, so the system does not know what the colours mean.
5. **Legend = another chart of the scale's domain.** biscale `bi_legend`, Bostock's bivariate legend, Tableau legend sheets, Vega-Lite concat legends, Dykes et al. "legend as statistical graphic", ArcGIS relationship grid, tmap `tm_legend_bivariate`. The right idea for bivariate, distributional and size legends. In every library except tmap and ArcGIS it is a workaround: the scale is specified twice and nothing keeps the two in step.
6. **Slot or render prop replacement.** Swift Charts `content:` (slot, no data), Leaflet `onAdd` (slot), Recharts `content` and visx children (render prop with computed entries), Compose `leadingContent`. Complete freedom at the cost of rebuilding everything, including the default you only wanted to tweak.
7. **Composable guide parts.** legendry: key (which values) x primitives (line, ticks, labels, title, bracket, box) x gizmos (bar, histogram, density) x compositions (stack, on top, sandwich, cross). The only plotting system where new legend kinds are built from parts of old ones, and where axes and legends share parts.
8. **Show rule by selector.** Typst `show figure.where(kind: ...): it => ...`, with SwiftUI's inherited `LabelStyle` as a weaker form. The default rendering is a function of the element, replaceable in a scope by a function of the same element, chosen by type.

Real compositional extension: models 3 (the mark draws its key), 4 (dispatch by type and composition of keys), 7 (composable parts), and 8 (show rule over typed elements), plus 5 when the legend chart reads the same scale object instead of a copy (tmap, ArcGIS). Workarounds for a closed system: dummy traces (Plotly), proxy artists for whole legends (matplotlib), `guide_custom` static grobs, legend plots glued in with cowplot or patchwork, Tableau legend sheets, hand-built HTML legends for Mapbox, and Swift Charts' data-less slot.

Two gaps appear in every system. First, no system generates a legend for a glyph as a whole (one exemplar glyph with each encoded part called out), although that is the standard "how to read" form in design practice (Lupi, Accurat, Wang et al.'s "anatomy" cheat sheets) and glyph research says it is needed (Borgo et al.). Second, legend kind is picked from the scale type alone in most systems; data type x channel (cyclic colour gets a ring, size gets nested circles, two crossed scales get a grid) is only covered piecemeal (legendry, ArcGIS, Highcharts, QGIS, tmap).

### 5.2 Vocabulary for the parts of a legend

The table lists the word each system uses for each part. "Sample" means the small drawn graphic for one value.

| System                    | Whole             | One value (row)     | Sample                 | Text                    | Continuous strip       | Other                          |
| ------------------------- | ----------------- | ------------------- | ---------------------- | ----------------------- | ---------------------- | ------------------------------ |
| ggplot2                   | guide, legend     | key (+ label)       | key, key glyph         | label, title            | colourbar, coloursteps | decor, guide box               |
| legendry                  | guide             | key                 | key, gizmo             | primitive labels, title | colbar, colring        | primitive, composition         |
| Vega / Vega-Lite / Altair | legend            | entry               | symbol                 | label, title            | gradient               |                                |
| Observable Plot           | legend            | swatch              | swatch                 | label                   | ramp                   |                                |
| d3-svg-legend             | legend            | cell                | shape (class "swatch") | label, title            | (cells)                |                                |
| Bostock notebook          | legend            | swatch              | swatch                 | title, ticks            | ramp                   |                                |
| matplotlib                | legend            | entry               | key (from a handle)    | label, title            | colorbar               | handle, handler, handlebox     |
| seaborn                   | legend            | entry               | (matplotlib key)       | label                   | (colorbar)             |                                |
| Makie                     | legend            | entry               | element, patch         | label, title            | colorbar               | group                          |
| Plotly                    | legend            | item                | symbol                 | name, title             | colorbar               | legendgroup                    |
| ECharts                   | legend, visualMap | item, piece         | icon                   | formatter text          | (continuous visualMap) | handle                         |
| Highcharts                | legend            | item                | symbol                 | label                   | color axis             | bubble legend range, connector |
| Swift Charts              | legend            | (entry)             | symbol                 | (label)                 |                        | content                        |
| Bokeh                     | legend            | item (LegendItem)   | glyph                  | label, title            | color bar              | renderer                       |
| Recharts                  | legend            | entry, payload item | icon                   | value                   |                        | content                        |
| visx                      | legend            | item (LegendItem)   | shape                  | label (LegendLabel)     | (LegendLinear)         |                                |
| Nivo                      | legend            | item                | symbol                 | label                   |                        |                                |
| QGIS                      | legend            | item, node          | symbol, patch          | label, title            | color ramp             |                                |
| ArcGIS                    | legend            | element             | symbol, swatch         | label, title            | color ramp             | card                           |
| tmap                      | legend            | item                | symbol                 | label, title            | (continuous legend)    |                                |
| Datawrapper               | key, color key    | (class)             | (swatch)               | label                   | (gradient)             |                                |
| Cartography texts         | legend, key       | class, category     | symbol                 | label, title            | (ramp)                 |                                |
| Wilkinson GoG             | guide, legend     |                     |                        | label                   |                        | scale guide, annotation guide  |
| d3-annotation             | (annotation)      |                     | subject                | note                    |                        | connector                      |

Counts over the 24 rows (approximate; parenthesized cells counted, a row may count twice):

- **Whole:** legend 23, guide 3, key 2. "Legend" is near universal; "guide" is the GoG and ggplot2 umbrella word for axes plus legends.
- **One value (row):** item 9 (Plotly, ECharts, Highcharts, Bokeh, visx, Nivo, QGIS, tmap, Recharts), entry 6 (Vega, matplotlib, seaborn, Makie, Swift Charts, Recharts), key 2 (ggplot2, legendry), swatch 2, class 2, cell 1, element 1, piece 1, node 1.
- **Sample:** symbol 9 (Vega, Plotly, Highcharts, Swift Charts, Nivo, QGIS, ArcGIS, tmap, cartography), swatch 4 (Plot, Bostock, ArcGIS, Datawrapper), key 3 (ggplot2, legendry, matplotlib), shape 2 (d3-svg-legend, visx), glyph 2 (ggplot2 `key_glyph`, Bokeh), icon 2 (ECharts, Recharts), patch 2 (Makie, QGIS), element 1, subject 1.
- **Text:** label in nearly every row (about 20), title about 12.
- **Continuous strip:** colorbar or colourbar 6 (ggplot2, matplotlib, seaborn, Makie, Plotly, Bokeh), ramp 4 (Plot, Bostock, QGIS, ArcGIS), gradient 2 (Vega, Datawrapper).
- **Source object behind a sample:** handle (matplotlib), renderer (Bokeh), trace (Plotly), layer (ggplot2); used only where the legend is keyed to artists rather than scales.

So the most common words are **legend** (whole), **item** then **entry** (row), **symbol** then **swatch** (sample), **label** and **title** (text), **colorbar** then **ramp** (continuous). "Key" is the cartographic and ggplot2 word, and also the everyday British word for the whole legend; "guide" is the grammar of graphics umbrella for axes plus legends.
