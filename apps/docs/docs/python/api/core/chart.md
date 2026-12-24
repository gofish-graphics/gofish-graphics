# chart

Creates a `ChartBuilder`. This is the entry point for every GoFish chart.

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
chart(data, **options) -> ChartBuilder
chart(data, first_fit([dict(**options), ...])) -> ChartBuilder  # a choice among options
chart(**options) -> ChartBuilder  # empty scope — data inherited from context
```

Calling `chart()` (or `chart(**options)`) with **no data** creates an _empty
scope_ that inherits its data from the enclosing context: the incoming partition
when used directly as a [`.mark(...)`](/python/api/core/mark), or the previous
tier's marks inside [`.layer(...)`](/python/api/core/layer).

## Parameters

`data` (`list[dict]` or a dataframe) is the dataset to visualize: a list of
dict rows, or any dataframe [narwhals](https://narwhals-dev.github.io/narwhals/)
supports (pandas, polars, pyarrow, a DuckDB relation, ...), or
[`select_all()` / `ref()`](#cross-chart-references) for a layer reference.
To give its columns types, pass [`typed`](/python/api/core/typed) rows:
`chart(typed(rows, values={...}))`.

The chart-level options are keyword arguments. Any other keyword raises a
`TypeError`. See [Axes](#axes) for the full `axes` shape, and
[Scales](#scales) for `scales`.

::: gofish-ref ChartOptions
:::

Chart-level options are passed as keyword arguments:

```python
chart(data, scales={"discrete": {"color": Color.palette("tableau10")}})
chart(data, scales={"continuous": {"color": Color.gradient("blues")}}, coord=Coord.clock())
```

Returns a `ChartBuilder` with [`.flow()`](/python/api/core/flow),
[`.mark()`](/python/api/core/mark), and [`.render()`](/python/api/core/render).

::: tip
Chart **size** is set on [`.render()`](/python/api/core/render), not `chart()` —
`render(w=500, h=300)`. `coord` and `scales` are `chart()` options; `axes` can be
set on either, as in JS. `padding` is a `chart()` option only: a margin
between a coordinate space's drawing and the edge of its box, 0 by default.
:::

## Axes

`axes` is a `chart()` option (mirroring the JS `chart(data, { axes: true })`),
and also a [`render`](/python/api/core/render) option.
It accepts a bool, a per-dimension dict, or per-dimension title control:

An axis is drawn only for a dimension whose scale has positions. A dimension
with no origin, such as a streamgraph's y, is a length scale: it draws no
axis, and its scale gets an entry in the [legend](#legend) instead.

Each chart's `axes` applies at that chart. A chart nested in another reads its
own `axes` and draws only the axes of the domains it owns, so a shared axis is
drawn once. An axis a chart turns off is hidden: no chart inside it draws that
axis instead.

```python
chart(data, axes=True)                       # both axes, titles inferred (the default)
chart(data, axes=False)                       # no axes
chart(data, axes={"x": True, "y": False})     # x only
chart(data, axes={"x": {"title": "Year"}, "y": True})   # custom x title
chart(data, axes={"x": {"title": False}, "y": True})    # suppress inferred x title
chart(data, axes={"x": {"side": "end"}})                # x-axis on the far edge
chart(data, axes={"x": {"label": {"angle": 45}}})         # x labels rotated 45 degrees
chart(data, axes={"x": {"label": {"align": [True, "center"]}}})  # center the second level
chart(data, axes={"x": {"levels": [Calendar.week, Calendar.month]}})  # the rows of a time axis
chart(data, axes={"x": {"levels": [False, True]}})       # hide the innermost level
chart(data, axes={"x": {"divider": [False, True]}})      # dividers at the second level's boundaries
```

Keys inside the per-axis dict are snake_case, like every keyword argument:
`"title"`, `"side"`, `"label"`, `"levels"`, and `"divider"`, and inside `"label"`, `"angle"`,
`"hidden"`, `"align"`, `"wrap"` and `"spacing"`. Any other key raises a `TypeError` that lists
the keys the dict takes.

`"label"` sets how the axis's labels are drawn. Its `"angle"` rotates the tick
and category labels clockwise by that many
degrees. A list rotates each level of the axis separately, by the same
depths as `"levels"`, nearest the plot first (`[45]` rotates only the
innermost level), and `"auto"` makes the category level nearest the plot a choice among 0,
-45 and -90 degrees and hidden, in that order, so a turned level reads up
and ends at its tick; the levels outside it are upright. A label at a negative angle ends at its tick, and one
at a positive angle starts there. A number axis never turns its
labels: `"auto"` there is upright. Instead, a number axis draws the densest 1-2-5 step of
ticks whose labels do not overlap. `"hidden": True` hides every level's
labels. `"label"`, and `"angle"`, may be a
[`first_fit`](/python/api/operators/first-fit) or a
[`best_fit`](/python/api/operators/best-fit) choice. `"wrap"` (`True`,
`{"w": ...}` or `{"cols": ...}`) breaks the category labels nearest the plot onto
more rows, between words, where that is best by the [`minimize`](/python/api/cost) of
the chart around them: a label on x stays clear of its neighbors, with half of
the distance to each one or, for a long word, more where the neighbor needs less.
One on y takes no more rows than its band holds. `"spacing"` is the least distance between two
labels, by default three quarters of the type size for labels that wrap.

`"levels"` sets the axis's levels, its bands of labels, by depth, nearest
the plot first. Every axis on the dimension has levels, counted from the
inside out:

| Axis    | Inferred levels                                                                                                                                     |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| numeric | one: its ticks                                                                                                                                      |
| time    | two rows: the level and step its domain picks for about 10 ticks, then that level's parent (see [`Calendar`](/python/api/core/calendar))            |
| ordinal | one per split; a key binned by a chain, `field("date").bin(Calendar.year).bin(Calendar.month)`, has one per bin, nearest first (months, then years) |

Each entry sets the level at its depth:

- `True` keeps the level as inferred.
- `False` hides it: its labels (and a time row's ticks) are not drawn and
  take no space.
- A Calendar value names its cells. On a time axis it is a row's partition.
  On an ordinal axis over cells of time, it groups the slots by its cells:
  `Calendar.year` over month slots labels each run of months in one year.

Depths the list does not reach stay as inferred, so `[False]` hides only the
innermost level. On the outermost axis of the dimension, a Calendar value
past the inferred levels adds a level: `"levels": [True, Calendar.year]` over
the slots of `field("date").bin([Calendar.year, Calendar.month])` adds a year
level. An entry that cannot apply is an error that lists the dimension's
levels: a Calendar value over slots that are not times, or finer than the
slots (`Calendar.week` over months), `False` on a numeric axis, and an entry
past the last level. A Calendar value coarser than slots that do not nest in
it groups each slot by the cell that holds the slot's start: over week
slots, `Calendar.month` puts each week in the month it starts in.
`"angle"` and `"align"` lists of the label, and `"divider"` lists, use the
same depths, and an entry of one that cannot apply at its depth, or one past
the last level, is the same error.

On an ordinal axis, the label rows of the dimension stack from the plot
edge, whichever split draws them, so nested splits and one chained key look
the same. A row sits 2 pixels past a row it divides (by default, a row it
partitions) and 8 pixels past any other row. A divider is a line centered in the gap between two
neighboring slots. It runs through the row of every level that has a
boundary in that gap, starting at the plot edge. A level whose group
continues across the gap stops the divider.

`"divider"` sets which levels draw dividers at their boundaries. By default a
level draws them when it partitions the value of the level inside it, that
is, both bin the same column:

| Levels                                                                                                         | Dividers               |
| -------------------------------------------------------------------------------------------------------------- | ---------------------- |
| a chained key, `field("date").bin(Calendar.year).bin(Calendar.month)`                                          | between the years      |
| nested splits that bin one column, `field("date").bin(Calendar.year)` then `field("date").bin(Calendar.month)` | between the years      |
| a coarser Calendar entry of `"levels"`, `[True, Calendar.month]` over week slots                               | between the months     |
| numeric bins inside bins of one column, `Binning.step(10)` then `Binning.step(2)`                              | between the outer bins |
| categories inside categories (a lake over its species), or months over weather categories                      | none                   |
| the innermost level of the dimension                                                                           | none                   |

So in a chart of months over weather categories, with a chained year above
the months, the one divider is between the years, and it runs from the plot
edge through the weather, month and year rows. `True` turns a level's
dividers on and `False` turns them off. A single value applies to every
ordinal level and skips a continuous axis's level, whose ticks name points,
with no regions between them. A list is per level, by the same depths as
`"levels"`, and a depth past its end stays as inferred:
`"divider": [False, True]` divides only at the second level's boundaries. In
a list, `True` at a continuous level's depth is an error.

The label's `"align"` sets where each level's labels sit along the axis: `"center"` centers
a label under what it names, and `"start"` puts it at the start of its run,
3 pixels past the divider before it (the first run starts at the axis
start). By default:

| Level                                                                                         | Labels                   |
| --------------------------------------------------------------------------------------------- | ------------------------ |
| the innermost level of the dimension (one label per slot)                                     | centered                 |
| an outer level over unordered categories                                                      | centered                 |
| an outer level over ordered groups: cells of time, numeric bins, or a column typed as ordered | at the start of each run |
| a continuous axis's ticks                                                                     | centered on the tick     |

A single value applies to every level where it can: a single `"start"`
skips a continuous axis's levels, since their labels name points. A list is
per level, by the same depths as `"levels"`, and `True` keeps a level's
inferred alignment: `"label": {"align": [True, "center"]}` centers the second
level. In a list, `"start"` at a continuous level's depth is an error.

Each per-axis dict also accepts `"side": "start" | "end"`. By default a
**continuous/quantitative x-axis renders at the visual bottom** (and a continuous
y-axis at the left) once the frame's y-orientation is resolved — so a scatter, a
horizontal bar, and a faceted small-multiple all place their value axis at the
bottom with no option. An explicit `"side"` overrides that with the literal
**frame-relative** seating: `"start"` is the start of the axis order (the top of
a y that reads top-down, the bottom of a continuous y, which grows upward), `"end"`
the far edge — e.g. `{"x": {"side": "end"}}`
forces the x-axis onto the opposite edge from the default.

For polar charts, combine with `coord`:

```python
chart(seafood, coord=Coord.clock(), axes=True)
```

Under a `coord`, `axes` is keyed by the space's names for its coordinates
(`"theta"` and `"r"` under `Coord.polar()` and `Coord.clock()`, `"lon"` and
`"lat"` under `Coord.geo()`) or by `"x"` and `"y"`. A dict turns on each axis
it leaves out. A coord draws its axes only when `axes` is given (#1110). An
axis takes `"title"` and `"at"`. `"at"` is where it sits along the other
coordinate: `"start"` or `"end"` for an edge of the space, or a value of the
other coordinate. Left out, an axis sits at the start edge, or at the end edge
when the other coordinate grows out of a fixed zero, so a polar angle axis is
the outer ring and the radius axis is the spoke at angle 0. An axis's title sits at the middle of the axis,
past its tick labels, turned to run along the axis and never upside down.

`grid` draws grid lines, the lines of constant coordinate at each continuous
axis's ticks, through the coord: `True` for both coordinates, or a dict keyed
by coordinate name. A chart that is not inside a coord takes neither `grid`
nor `"at"`.

A chart nested inside a coord takes the same `axes` and `grid`, keyed by the
nearest enclosing coord's names or by `"x"` and `"y"`. A key that is not one
of them is an error. The coord draws them along the nested chart's own box:
each axis covers the part of its coordinate that the box covers, and it is
ticked by the scale the chart places its content with, so it starts at the
chart's data 0. The tick labels of all the axes in one coord are laid out
together, and a label that would overlap one already placed is dropped.

```python
chart(data, coord=Coord.clock(), axes=True, grid=True)
chart(data, coord=Coord.clock(), axes={"theta": False})  # the radius axis only
chart(data, coord=Coord.clock(), axes={"theta": {"at": 50}, "r": {"at": 6}})
chart(world, coord=Coord.geo("equalEarth"), grid=True)
```

Per-operator overrides use the same shape on
[`spread`](/python/api/operators/spread) / [`scatter`](/python/api/operators/scatter):

```python
chart(data, axes=True).flow(spread(by="species", dir="x", axes={"x": True, "y": False}))
```

## Legend

Axes are for scales that have positions. Legends are for scales that do not.
The legend sits beside the plot and holds one entry for each such scale:

- **Color.** When the marks color by a field, the entry is a swatch column for
  a categorical scale (`Legend.swatches()`), or a ramp for a gradient
  (`Legend.ramp()`: a strip of the gradient from one end of the domain to the
  other, beside the scale's round ticks). Each unit the marks color by has
  its own entry: the unit the column's type declares, else the column.
- **Length.** A space with no origin is a length scale. Its data has lengths
  but no places, as in a streamgraph or a stack centered with
  `Baseline.middle()`. That dimension gets no axis. Its entry is a bracket of
  a round amount near a quarter of the data's widest extent, drawn at the
  plot's scale and labeled once with the amount and the measure's name, for
  example "2000 count". It sits at the top of the legend, above the swatches.

A length entry stands in for the axis the dimension would have if its space
had an origin, so by default it is drawn where that axis would be: along a
dimension whose axes the chart draws. A chart draws its axes unless `axes`
turns them off, so with `axes={"y": False}` the length entry along y is not
drawn either. A figure rendered without `chart()` draws no axes by default,
and no length entries. The color entry is drawn either way.

Each field's legend is set in its `scales` entry, as `"legend"`: `False`
for none, or a member of the [`Legend`](/python/api/legend) family
(`Legend.swatches()`, `Legend.ramp()`, `Legend.bracket()`), each of which
takes a `title`. A length scale is keyed as its unit is in any `scales` entry: by the name
of its declared unit (`kg`), else by its column (`count`). A color scale is
keyed by its field (`species`). A field states one legend: when it drives both
a color and a length, the member stated is the only one drawn, for the scale of
its kind, and a node is drawn once. A member with no scale of its kind to draw
is an error. A stated member is drawn even where the
default would not be. The chart's own `legend` places the block that holds
them, or turns it off. The marks keep their colors and sizes; only the
legend goes away.

| Value                        | Draws                                                           |
| ---------------------------- | --------------------------------------------------------------- |
| omitted (default)            | every legend, right of the plot, top-aligned                    |
| `True`                       | the same                                                        |
| `False`                      | no legends                                                      |
| `{"side", "align", "title"}` | the block on `side`, aligned along it by `align`, with a title  |
| `{"example": ...}`           | the legends hung on one example of the chart's mark (see below) |

```python
chart(data, legend=False)
chart(data, scales={"species": {"legend": False}})
chart(rows, scales={"count": {"legend": Legend.bracket(title="unemployed (thousands)")}})
chart(data, legend={"side": "top"})
```

The length entry's title is set on its `legend`, not on `axes`: a dimension
with no origin draws no axis, so `axes={"y": ...}` does not apply there.

With `"example"`, the block draws one of the chart's marks again, at the
plot's scales, and seats each field's legend on the part of
the mark the field drives: a length gets a bracket along its part, and a
color
is read in its swatches or ramp. Beside the plot, the block is a column: its `"title"`,
its lists, then the example. Above or below the plot, the lists and the example
are a row.
The block is placed by `"side"` and `"align"` as one without an example is.
`"example": True` takes the chart's first mark; `{"where": ...}` takes the first mark whose rows all hold the values of `"where"`.

```python
chart(
    gapminder_countries,
    scales={
        "Population": {"legend": Legend.bracket(title="area = population")},
        "Region": {"legend": Legend.swatches(title="color = region")},
    },
    legend={"example": {"where": {"Country": "China"}}},
)
```

A legend can also be placed by hand:
[`legend(field)`](/python/api/legends/legend) is the node a field's legend is,
and a chart of [`domain(field)`](/python/api/legends/domain) is a legend
written from the scale's values.

## Scales

Every chart shares its scales with the chart around it, and the render root
owns them all: one domain per unit for position, size and color. `scales`
gives a chart a scale of its own for some units.

| Value                                 | The chart owns                      |
| ------------------------------------- | ----------------------------------- |
| omitted, `"shared"` (default)         | no scale                            |
| `"independent"`                       | the scale of every unit it uses     |
| `{"rain": {"domain": "independent"}}` | the scale of `rain`; the rest share |
| `{"pct": {"domain": [0, 100]}}`       | the scale of `pct`, over 0 to 100   |

A dict has one entry per unit, and each entry is a dict of the parts of the
unit's scale the chart states: `"domain"`, `"color"`, `"font"`, `"size"` and
`"legend"` (the unit's [legend](#legend)). A part an entry
leaves out is the one around it, so an entry that states only a `"color"`
owns no scale. An entry holds both parts at once:

```python
chart(rain, scales={"rain": {"domain": "independent", "color": Color.gradient("blues")}})
```

`"font"` is the unit's font range, a value of the [`Font`](/python/api/font)
family. A `text` or a label whose `font` reads the unit is drawn through it,
and `"textStyle"` restyles every text that names a
[`TextStyle`](/python/api/core/theme):

```python
chart(seafood, scales={"textStyle": {"font": Font.styles({"base": {"size": 15}})}})
chart(tree, scales={"depth": {"font": Font.modular(size=20, ratio=0.8)}})
```

An entry's `"domain"` is one of these, and any of them owns the unit's scale:

| `"domain"`               | The domain                                            |
| ------------------------ | ----------------------------------------------------- |
| `"independent"`          | the unit's values under the chart, rounded on an axis |
| `[low, high]`            | exactly `low` to `high`, not rounded                  |
| `Domain.extent()`        | the unit's values under the chart, not rounded        |
| `Domain.extent().nice()` | the unit's values under the chart, rounded outward    |

A stated pair is the domain of every channel the unit is on: an axis runs
over exactly it, and a gradient spans it. A value past it is not an error. A
bar longer than the domain is drawn past the axis end, and a color past an
end of a gradient takes that end's color.

```python
(
    chart(scores, scales={"pct": {"domain": [0, 100]}})
    .flow(spread(by="student", dir="x"))
    .mark(rect(h="pct", fill="pct"))
)
```

An entry's `"size"` is how many pixels long the top of the unit's domain is
drawn. It fixes the unit's pixels per unit of data in the chart that owns the
domain, so every mark of the unit there is drawn at that scale. A bubble whose
area is the top value is `"size"` wide, and every other bubble keeps its area
in proportion to its value. A bar of the top value is `"size"` tall, whatever
the chart's height, and a chart too small for it is drawn past its edge, with
a layout warning. Without `"size"`, the glyphs at points are fit so the
largest is 30 pixels wide, and lengths in the plot fill the room the chart is
given.
On an axis that is not in pixels, such as the angle of
[`polar`](/python/api/coords/polar#units), a mark whose unit states a `"size"`
is sized in pixels, so it is drawn round and does not bend.

```python
(
    chart(gapminder, scales={"Population": {"size": 60}})
    .flow(scatter(by="Country", x="FertilityRate", y="LifeExpectancy"))
    .mark(circle(area="Population", fill="Region"))
)
```

With a stated domain, the stated top is what is drawn `"size"` long, so
`{"Population": {"domain": [0, 1e9], "size": 60}}` draws one billion people
60 pixels wide whatever data is shown. Only the chart that owns the domain
states a `"size"`: an entry with a `"size"` and no `"domain"` on a nested
chart is an error, and so is a `"size"` under `"discrete"` or `"continuous"`.

The two keys `"discrete"` and `"continuous"` name a kind of values, not a
unit. Their `"color"` is the color range of every unit that states none of
its own: `"discrete"` takes a palette and colors every unit whose values are
not numbers, and `"continuous"` takes a gradient and colors every unit of
numbers. `"discrete"` never colors numbers: a unit of numbers with no color of
its own takes the nearest `"continuous"` color, which the theme states. A column
of numbers that wants a palette names itself, as `cyl` does below.

```python
chart(seafood, scales={"discrete": {"color": Color.palette("tableau10")}})
chart(scores, scales={"continuous": {"color": Color.gradient("blues")}})
chart(seafood, scales={"species": {"color": Color.palette("tableau10")}})
chart(cars, scales={"cyl": {"color": Color.palette("tableau10")}})
```

A column or unit named `discrete` or `continuous` cannot be a key: naming one
is an error.

A value that is a CSS color (`"#e15759"`, `"rgb(...)"`, `"hsl(...)"`) is drawn
as itself under any range. It must parse as one, so `"#1"` is a category, and
a named color such as `"red"` is a category too. It takes no slot of a palette and no legend entry,
so a column of team colors keeps them under a `"discrete"` palette, and the
other values of a mixed column take the palette's slots in order. A column
whose values are all colors states no color of its own:
`{"hex": {"color": ...}}` is an error.

A key is always a unit's name. A column in a unit its
[`typed`](/python/api/core/typed) entry declares is keyed by the unit's name,
which covers every column in it: with
`typed(rows, values={"price": "usd", "cost": "usd"})`,
`scales={"usd": {"domain": [0, 200]}}` states the domain of both. A column
in no declared unit is its own unit, keyed by its name, as `rain` and
`species` are above. This holds for every part of an entry, and for a
position, a size, a color and a font alike. A column the marks are only
split by, such as a `spread`'s `by`, has no scale to own. A time column is in
the unit `Unit.time()` declares, so it is keyed by that unit's name,
`instant`, not by its column name. These are errors, each with the fix in its
message:

- A key that names no scale under the chart.
- A key that names a column in a declared unit: `scales={"price": ...}`
  above. Key the unit.
- A key stated around a mark, by a chart or by the theme, that is the name
  of both a declared unit and a column in no declared unit that the mark
  draws through a part the entry states. The theme states the color of
  [`tone`](/python/api/core/theme), so a column named `tone` used as a fill
  is an error. Give the column a unit of its own:
  `typed(rows, values={"tone": Unit("mood")})`. With no such key there is nothing to
  confuse: a column named `count` beside `field("w").count()` is fine until
  a chart states `scales={"count": ...}`.

A chart that owns a unit's scale is that scale's scope:

- **Domain.** The domain is every value of the unit under the chart, and
  only those, unless the entry states a pair. The chart around it does not
  see them.
- **Range.** The chart maps that domain onto its plot box: its size, where
  it has one. With no size of its own, on an axis that runs across siblings
  that share the unit (beside them in a `spread`, over them in a `layer`), its
  plot box is theirs; anywhere else (its share along a `spread` or `stack`,
  the room among charts that all own the unit) it fills the room its parent
  gives it. Its axes and labels sit outside the plot box. Given no room, it
  maps the domain onto the default canvas, as the render does with no size.
- **Guides.** The chart draws its own axis for the unit, even under a chart
  that draws one for the same unit. A color the chart owns maps the chart's
  own extent, and the chart draws its own legend for it, unless the unit's
  `"legend"` is `False`, or the chart's or the render's `legend` is `False`.

Only the render root and a chart with `scales` own a scale. Any other part,
such as a glyph placed at a datum, a column of a mosaic, or a chart with a
`coord`, gives its content an origin and a range, and shares the domain of
the scope around it. So the glyphs of a scatter draw their values to one
domain, and pies of raw counts are parts of one turn.

Within a scope, each unit a color reads has a scale of its own: the unit
the column's type declares, else the column. So a domain never mixes
units. Every color read from data takes a scale, a fill's and a stroke's
alike: `stroke=lambda d: "black" if d["rain"] > 50 else "white"` draws in palette colors and has legend entries. A literal color is
given as a constant. A function reads no column, so its values have a scale
of their own.

A color statement (an entry's `"color"`, or a kind key's) gives the range of
the values under the chart that states it, and nothing else. A mark takes
the nearest statement around it that names its unit, else the nearest kind
key for its values, else the default. The domain stays the one around it:
two charts that state one gradient on one column share one extent, and two
charts that state different ranges draw one domain two ways. A palette gives
a value the same slot in every range of its domain, so a nested chart that
states another palette for `species` draws each species in the slot it has
everywhere else, whatever order its marks come in.

```python
grays = Color.palette(["#4d4d4d", "#7a7a7a", "#a6a6a6", "#d0d0d0"])
colors = Color.palette(["#4e79a7", "#f28e2b", "#e15759", "#76b7b2"])


def panel(d):
    palette = colors if d[0]["lake"] == "Lake B" else grays
    return (
        chart(d, scales={"species": {"color": palette}})
        .flow(spread(by="species", dir="x", spacing=2))
        .mark(rect(h="count", fill="species"))
    )


chart(catches, w=640, h=160).flow(
    spread(by="lake", dir="x", spacing=30)
).mark(panel)
```

The chart that owns the domain draws its legend, with one entry for each
range its values are drawn in. Ranges equal by value are one range, so a
chart that restates the range around it adds no entry, and a range no mark
is drawn in has none.

A unit has one domain in a scope, for position, size and color alike. A
gradient spans every value of its unit in the scope, so a column that is
both a bar's height and its fill takes a gradient from 0, where the bars
start.

```python
(
    chart(rain, w=520, h=160)
    .flow(spread(by="station", dir="x", spacing=40))
    .mark(
        chart(scales={"rain": {"domain": "independent"}})
        .flow(spread(by="quarter", dir="x"))
        .mark(rect(h="rain"))
    )
    .render()
)
```

A [`layer`](/python/api/operators/layer) takes `scales` and `legend` too, with the same values.
[Where the statement goes](/internals/design/measure-keyed-domains#where-the-statement-goes)
explains why `scales` is on the chart and not on the operator that makes the
panels.

## Background

`background` draws a page under the chart's whole box: its plot, axes,
titles, legend and labels. It takes a color, a role or a pattern. A role is
read in the chart's own `scales`, so the dark theme's page is dark.

```python
(
    chart(totals, background=Tone("background"), scales={**Theme.dark})
    .flow(spread(by="lake", dir="x"))
    .mark(rect(h="count"))
)
```

It is the same as a `rect` nested around the chart and drawn below it, with
`Constraint.nest(x=0, y=0)` and `Constraint.z_below`.

`background` also takes a dict `{"fill": ..., "padding": ...}`. `fill` takes
what the short form takes. `padding` is a number of pixels, default 0, that
the page reaches past the chart on each side, as with
`Constraint.nest(x=12, y=12)`. The padding is part of the chart's box, so a
padded chart takes more room beside other charts, and the chart inside draws
as it does without padding.

```python
(
    chart(
        totals,
        background={"fill": Tone("background"), "padding": 12},
        scales={**Theme.dark},
    )
    .flow(spread(by="lake", dir="x"))
    .mark(rect(h="count"))
)
```

A chart with no
`background` has no page. A nested chart's `background` draws under that
chart alone, and a [`layer`](/python/api/operators/layer) takes
`background` too.

## Equal scale from a shared unit

By default each axis resolves its data→pixel scale independently, so a circle in
data space becomes an ellipse. But when **x and y are in the same unit**,
their scales must be equal — a circle stays circular. GoFish does this from the
**unit**, not a knob: declare both columns in the same unit with
[`Unit`](/python/api/core/typed) or a unit's name and the shared scale follows.

```python
(
    chart(typed(data, values={"x": "plane", "y": "plane"}))
    .flow(scatter(x="x", y="y"))
    .mark(circle(r=4))
    .render(w=640, h=380)  # a true circle, not an ellipse
)
```

This is the same rule the `circle` mark obeys one level down: `circle(r=...)`
lowers to a `w` and `h` that share a unit, so it can never distort. The
binding axis fills its dimension; on the other, the chart is its content's
size at that scale, so `w` or `h` there is a size the content fits inside.
A size given only at `.render(...)`, as here, stays the picture's size, and
the content sits at its top.
Two columns with no declared unit (e.g. `bill_length` vs `bill_depth`) stay
independent.

## The builder

Every builder method returns a **new** `ChartBuilder`, so chains are immutable
and safe to reuse:

```python
base = chart(seafood).flow(spread(by="lake", dir="x"))
bars = base.mark(rect(h="count"))
dots = base.mark(circle(r="count"))
```

## Hiding a chart: `.hidden()`

`.hidden(value=True)` lays the chart out and draws none of it, as a mark's
[`.hidden()`](/python/api/core/mark#hidden) does. A hidden chart still feeds
scales, axes and legends, and its marks can be read by `ref` / `select_all`.
A hidden chart hides every mark in it, whatever the marks' own
`.hidden(False)`.

```python
chart(seafood).flow(spread(by="lake", dir="x")).mark(rect(h="count")).hidden()
```

## Convenience methods

`.facet()` and `.stack()` are shortcuts for common single-operator flows:

```python
chart(seafood).facet(by="lake", dir="x").mark(rect(h="count"))
# equivalent to
chart(seafood).flow(spread(by="lake", dir="x")).mark(rect(h="count"))
```

## Cross-chart references

Pass `select_all("layerName")` as the data argument to reference a named mark from
another chart — it resolves to an **array of refs**, one per named node, which
connectors like [`line`](/python/api/marks/line) and [`ribbon`](/python/api/marks/ribbon)
consume directly. Use `ref("layerName")` as data for the singular case: it returns a
**single ref** and raises if the layer matched zero or more than one node.

After a selection the stream is refs, but `by` reads a ref through its rows, so
the bare field name still works — `group(by="species")`; see
[`spread` → path-aware `by`](/python/api/operators/spread#path-aware-by). See
[`mark`](/python/api/core/mark) for `.name()` on a mark.

For the full reference — singular-as-data rules, node-unit selection, hygienic
scoping, and connector use — see [`ref` / `select_all`](/python/api/selection/ref).

## Naming a chart: `.name()`

A **chart-level** `.name()` — distinct from naming a mark — tags the whole
chart so a sibling `layer([...]).relate(...)` callback can reference it by
that name (mirrors JS `chart.resolve().name(...)`). The relate lambda's
parameter names match the charts' `.name()` strings:

```python
sc = chart(data).flow(scatter(x="x", y="y")).mark(circle(r=3)).name("scatter")
top = chart(data, h=80).flow(...).mark(rect(h="count")).name("topHist")

layer([sc, top]).relate(lambda scatter, topHist: [
    Constraint.align([scatter], x="baseline", y="baseline"),
    Constraint.position([topHist], y=410, anchor="start"),
])
```
