# chart

Creates a `ChartBuilder`. This is the entry point for every GoFish chart.

::: gofish

```js
gf.chart(seafood, { axes: true })
  .flow(gf.spread({ by: "lake", dir: "x" }))
  .mark(gf.rect({ h: "count" }))
  .render(root, { w: 400, h: 250 });
```

:::

## Signature

```ts
chart(data, options?)
chart(table, options?) // an Apache Arrow table
chart(data, firstFit([options, ...])) // a choice among options
chart(options?) // empty scope — data inherited from context
```

Calling `chart()` (or `chart(options)`) with **no data** creates an _empty
scope_ that inherits its data from the enclosing context: the incoming partition
when used directly as a [`.mark(...)`](/js/api/core/mark), or the previous tier's
marks inside [`.layer(...)`](/js/api/core/layer). Chart data is always an array,
an Arrow table or a [`selectAll`](/js/api/selection/ref) reference, so a lone
options object is never mistaken for data.

## Parameters

`data` (`T`) is the dataset to visualize: an array of rows, or an
[Arrow table](#arrow-tables). To give its columns types, pass
[`typed`](/js/api/core/typed) rows: `chart(typed(rows, { values }))`.

`options` holds the chart-level options, or is a
[`firstFit`](/js/api/operators/first-fit) choice among them. See [Axes](#axes) for the full `axes`
shape, [Legend](#legend) for `legend`, and [Scales](#scales) for `scales`
(with [`Color.palette()`](/js/api/color/palette) and
[`Color.gradient()`](/js/api/color/gradient) for the `color` of an entry).

::: gofish-ref ChartOptions
:::

Returns a `ChartBuilder<T>` with [`.flow()`](/js/api/core/flow), [`.mark()`](/js/api/core/mark), [`.render()`](/js/api/core/render), [`.zOrder()`](#zorder), and [`.name()`](#name) methods.

## When the data is read again

A chart on the page changes when a [signal](/js/reactivity) it reads changes: a
`signal()`, or an input such as `pointer()`, `slider()` or `timer()`, which is
read the same way. Changing `data` in place, as `data.push(row)` does, or
changing a plain variable does not change the chart.

When a signal changes, the functions of the chart that read it are called
again. A `derive`, a `filter` or a channel function that reads no signal is
called again only if the rows it is given are new.

```ts
const least = signal(20);

chart(seafood)
  .flow(
    filter((d) => d.count > least()), // reads the signal
    derive((rows) => rows.map((r) => ({ ...r, tons: r.count / 1000 }))), // is given new rows
    spread({ by: "lake", dir: "x" })
  )
  .mark(rect({ h: "tons" }))
  .render(container, { w: 400, h: 250 });

least.set(50); // the chart changes
seafood.push(row); // the chart does not change
```

Rows that change are held in a signal, and read inside a component function,
which is called again as a whole:

```ts
const rows = signal(seafood);

gofish(container, { w: 400, h: 250 }, () =>
  chart(rows())
    .flow(spread({ by: "lake", dir: "x" }))
    .mark(rect({ h: "count" }))
);

rows.set([...rows(), row]); // the chart changes
```

## Arrow tables

`data` may be an [Apache Arrow](https://arrow.apache.org/docs/js/) table, such
as one read from a file with `tableFromIPC`. It draws the same chart as an
array of its rows. Every operator and mark takes it as a list of rows, and a
function is handed plain row objects. They are read-only, as all rows a
function is handed are: to change one, copy it (`{ ...row }`).

```ts
import { tableFromIPC } from "apache-arrow";

const catches = await tableFromIPC(fetch("/catches.arrow"));

chart(catches)
  .flow(spread({ by: "lake", dir: "x" }))
  .mark(rect({ h: "count" }));
```

A row holds each Arrow value as follows. A null is `null`.

| Arrow type                        | In a row                                                                                       |
| --------------------------------- | ---------------------------------------------------------------------------------------------- |
| integer, float                    | a number, 64-bit integers included                                                             |
| decimal                           | a number                                                                                       |
| time of day, duration             | a number, in the column's own unit                                                             |
| string, boolean                   | the string or boolean                                                                          |
| dictionary                        | the value it stands for                                                                        |
| timestamp with a time zone        | epoch milliseconds; the column is a time in that zone                                          |
| timestamp with no time zone, date | epoch milliseconds, read in the zone the column is typed with, or in UTC; the column is a time |
| list                              | an array                                                                                       |
| struct                            | a plain object                                                                                 |

A time column has the type [`Unit.time()`](/js/api/core/typed) declares, with
no `typed` entry. `typed(table, { keys, values })` takes a table too, and a
type it gives a column replaces the one read from the table.

## Axes

An axis is drawn only for a dimension whose scale has positions. A dimension
with no origin, such as a streamgraph's y, is a length scale: it draws no
axis, and its scale gets an entry in the [legend](#legend) instead.

`axes` accepts a boolean, a per-dimension object, or per-dimension title control:

```ts
chart(data, { axes: true }); // both axes, titles inferred (the default)
chart(data, { axes: false }); // no axes
chart(data, { axes: { x: true, y: false } }); // x only
chart(data, { axes: { x: { title: "Year" }, y: true } }); // custom x title, inferred y title
chart(data, { axes: { x: { title: false }, y: true } }); // suppress the inferred x title
chart(data, { axes: { x: { levels: [Calendar.week, Calendar.month] } } }); // the rows of a time axis
chart(data, { axes: { x: { levels: [false, true] } } }); // hide the innermost level
chart(data, { axes: { x: { label: { angle: 45 } } } }); // x labels rotated 45 degrees
chart(data, { axes: { x: { label: { align: [true, "center"] } } } }); // center the second level
chart(data, { axes: { x: { divider: [false, true] } } }); // dividers at the second level's boundaries
```

The full type is:

```ts
type AxesOptions = boolean | { x?: AxisOptions; y?: AxisOptions };
type AxisOptions =
  | boolean
  | {
      title?: string | false;
      at?: "start" | "end" | number | string; // under a coord
      side?: "start" | "end";
      label?: AxisLabelOptions | FirstFit<AxisLabelOptions>;
      levels?: (boolean | CalendarPartition)[];
      divider?: boolean | boolean[];
    };
type AxisLabelOptions = {
  angle?: number | number[] | "auto" | FirstFit<number | number[]>;
  hidden?: boolean;
  align?: "start" | "center" | ("start" | "center" | true)[];
};
```

`label` sets how the axis's labels are drawn: `angle` rotates them,
`hidden: true` hides every level's labels, and `align` places them along the
axis. `angle: "auto"` makes the category level nearest the plot a choice among 0, -45 and -90
degrees and hidden, in that order, so a turned level reads up and ends at
its tick; the levels outside it are upright. A label at a negative angle ends at its tick, and one at a
positive angle starts there. A number axis never turns its labels:
`"auto"` there is upright. Instead, a number axis draws the densest 1-2-5 step of ticks whose labels
do not overlap. `label`, and `angle`, may be a
[`firstFit`](/js/api/operators/first-fit) choice. An axis object or a `label` object with any
other key is an error that lists the keys it takes.

`levels` sets the axis's levels, its bands of labels, by depth, nearest the
plot first. Every axis on the dimension has levels, counted from the inside
out:

| Axis    | Inferred levels                                                                                                                                     |
| ------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| numeric | one: its ticks                                                                                                                                      |
| time    | two rows: the level and step its domain picks for about 10 ticks, then that level's parent (see [`Calendar`](/js/api/core/calendar))                |
| ordinal | one per split; a key binned by a chain, `field("date").bin(Calendar.year).bin(Calendar.month)`, has one per bin, nearest first (months, then years) |

Each entry sets the level at its depth:

- `true` keeps the level as inferred.
- `false` hides it: its labels (and a time row's ticks) are not drawn and
  take no space.
- A Calendar value names its cells. On a time axis it is a row's partition.
  On an ordinal axis over cells of time, it groups the slots by its cells:
  `Calendar.year` over month slots labels each run of months in one year.
  `Calendar.month.format(fn)` relabels a level of months.

Depths the list does not reach stay as inferred, so `[false]` hides only the
innermost level. On the outermost axis of the dimension, a Calendar value
past the inferred levels adds a level: `levels: [true, Calendar.year]` over
the slots of `field("date").bin([Calendar.year, Calendar.month])` adds a year
level. An entry that cannot apply is an error that lists the dimension's
levels: a Calendar value over slots that are not times, or finer than the
slots (`Calendar.week` over months), `false` on a numeric axis, and an entry
past the last level. A Calendar value coarser than slots that do not nest in
it groups each slot by the cell that holds the slot's start: over week
slots, `Calendar.month` puts each week in the month it starts in.
`label.angle`, `label.align` and `divider` lists use the same depths, and
an entry of one that cannot apply at its depth, or one past the last level,
is the same error.

On an ordinal axis, the label rows of the dimension stack from the plot
edge, whichever split draws them, so nested splits and one chained key look
the same. A row sits 2 pixels past a row it divides (by default, a row it
partitions) and 8 pixels past any other row. A divider is a line centered in the gap between two
neighboring slots. It runs through the row of every level that has a
boundary in that gap, starting at the plot edge. A level whose group
continues across the gap stops the divider.

`divider` sets which levels draw dividers at their boundaries. By default a
level draws them when it partitions the value of the level inside it, that
is, both bin the same column:

| Levels                                                                                                         | Dividers               |
| -------------------------------------------------------------------------------------------------------------- | ---------------------- |
| a chained key, `field("date").bin(Calendar.year).bin(Calendar.month)`                                          | between the years      |
| nested splits that bin one column, `field("date").bin(Calendar.year)` then `field("date").bin(Calendar.month)` | between the years      |
| a coarser Calendar entry of `levels`, `levels: [true, Calendar.month]` over week slots                         | between the months     |
| numeric bins inside bins of one column, `Binning.step(10)` then `Binning.step(2)`                              | between the outer bins |
| categories inside categories (a lake over its species), or months over weather categories                      | none                   |
| the innermost level of the dimension                                                                           | none                   |

So in a chart of months over weather categories, with a chained year above
the months, the one divider is between the years, and it runs from the plot
edge through the weather, month and year rows. `true` turns a level's
dividers on and `false` turns them off. A single value applies to every
ordinal level and skips a continuous axis's level, whose ticks name points,
with no regions between them. A list is per level, by the same depths as
`levels`, and a depth past its end stays as inferred: `divider: [false, true]`
divides only at the second level's boundaries. In a list, `true` at a
continuous level's depth is an error.

`label.align` sets where each level's labels sit along the axis: `"center"` centers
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
per level, by the same depths as `levels`, and `true` keeps a level's
inferred alignment: `label: { align: [true, "center"] }` centers the second
level. In a list, `"start"` at a continuous level's depth is an error.

Each axis title defaults to the field that dimension encodes (e.g. `count` for
`rect({ h: "count" })`). Pass `{ title: "…" }` to override it, or `{ title: false }`
to show the axis with no title. Manual `axis: true/false` overrides on individual
operators within the chart are still respected when `axes: true`. See
[render › Axes](/js/api/core/render#axes) for live examples.

Each chart's `axes` applies at that chart. A chart nested in another reads its
own `axes` and draws only the axes of the domains it owns, so a shared axis is
drawn once. An axis a chart turns off is hidden: no chart inside it draws that
axis instead.

```ts
// The outer chart draws the lake axis. Each nested chart draws its own
// species axis, except where it says axes: false.
chart(seafood, { axes: true })
  .flow(spread({ by: "lake", dir: "x" }))
  .mark((d) =>
    chart(d, { axes: false })
      .flow(spread({ by: "species", dir: "y" }))
      .mark(rect({ w: 20, h: 8 }))
  );
```

### Axes under a coordinate transform

Under a `coord`, `axes` is keyed by the space's names for its coordinates
(`theta` and `r` under `Coord.polar()` and `Coord.clock()`, `lon` and `lat`
under `Coord.geo()`) or by `x` and `y`. An object turns on each axis it leaves
out. A coord draws its axes only when `axes` is given (#1110). An axis takes
`title` and `at`. `at` is where it sits along the other coordinate: `"start"`
or `"end"` for an edge of the space, or a value of the other coordinate. Left
out, an axis sits at the start edge, or at the end edge when the other
coordinate grows out of a fixed zero, so a polar angle axis is the outer ring
and the radius axis is the spoke at angle 0. An axis's title sits at the middle of the axis,
past its tick labels, turned to run along the axis and never upside down.

`grid` draws grid lines, the lines of constant coordinate at each continuous
axis's ticks, through the coord: `true` for both coordinates, or an object
keyed by coordinate name. A chart that is not inside a coord takes neither
`grid` nor `at`.

A chart nested inside a coord takes the same `axes` and `grid`, keyed by the
nearest enclosing coord's names or by `x` and `y`. A key that is not one of
them is an error. The coord draws them along the nested chart's own box: each
axis covers the part of its coordinate that the box covers, and it is ticked
by the scale the chart places its content with, so it starts at the chart's
data 0. The tick labels of all the axes in one coord are laid out together,
and a label that would overlap one already placed is dropped.

```ts
chart(data, { coord: Coord.clock(), axes: true, grid: true });
chart(data, { coord: Coord.clock(), axes: { theta: false } }); // the radius axis only
chart(data, {
  coord: Coord.clock(),
  axes: { theta: { at: 50 }, r: { at: 6 } },
});
chart(world, { coord: Coord.geo("equalEarth"), grid: true });

// One angle axis per sector, along the outside of each sector.
chart(chromosomes, { coord: Coord.clock(), axes: false })
  .flow(spread({ by: "chrom", dir: "theta" }))
  .mark((d) =>
    chart(
      bands.filter((b) => b.chrom === d[0].chrom),
      {
        axes: { theta: { at: "end" } },
      }
    )
      .flow(stack({ by: "start", dir: "theta" }))
      .mark(rect({ w: "size", h: 12 }))
  );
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
turns them off, so with `axes: { y: false }` the length entry along y is not
drawn either. A figure rendered without `chart()` draws no axes by default,
and no length entries. The color entry is drawn either way.

Each field's legend is set in its `scales` entry, as `legend`: `false` for
none, a member of the [`Legend`](/js/api/legend) family (`Legend.swatches()`,
`Legend.ramp()`, `Legend.bracket()`), each of which takes a `title`, or a
node to draw in its place. A length scale is keyed as its unit is in any `scales` entry: by the name
of its declared unit (`kg`), else by its column (`count`). A color scale is
keyed by its field (`species`). A field states one legend: when it drives both
a color and a length, the member stated is the only one drawn, for the scale of
its kind, and a node is drawn once. A member with no scale of its kind to draw
is an error. A stated member is drawn even where the default would not be.
The chart's own `legend` places the block that holds them, or turns it off.
The marks keep their colors and sizes; only the legend goes away.

| Value                    | Draws                                                           |
| ------------------------ | --------------------------------------------------------------- |
| omitted (default)        | every legend, right of the plot, top-aligned                    |
| `true`                   | the same                                                        |
| `false`                  | no legends                                                      |
| `{ side, align, title }` | the block on `side`, aligned along it by `align`, with a title  |
| `{ example }`            | the legends hung on one example of the chart's mark (see below) |

```ts
chart(data, { legend: false });
chart(data, { scales: { species: { legend: false } } });
chart(rows, {
  scales: {
    count: { legend: Legend.bracket({ title: "unemployed (thousands)" }) },
  },
});
chart(data, { legend: { side: "top" } });
```

The length entry's title is set on its `legend`, not on `axes`: a dimension
with no origin draws no axis, so `axes.y` does not apply there.

With `example`, the block draws one of the chart's marks again, at the plot's
scales, and seats each field's legend on the part of the
mark the field drives: a length gets a bracket along its part, and a color
is read in its swatches or ramp. Beside the plot, the block is a column: its `title`,
its lists, then the example. Above or below the plot, the lists and the example
are a row.
The block is placed by `side` and `align` as one without an example is.
`example: true` takes the chart's first mark; `{ where }` takes the
first mark whose rows all hold the values of `where`.

```ts
chart(gapminderCountries, {
  scales: {
    Population: { legend: Legend.bracket({ title: "area = population" }) },
    Region: { legend: Legend.swatches({ title: "color = region" }) },
  },
  legend: { example: { where: { Country: "China" } } },
});
```

A legend can also be placed by hand: [`legend(field)`](/js/api/legends/legend)
is the node a field's legend is, and a chart of
[`domain(field)`](/js/api/legends/domain) is a legend written from the
scale's values.

Turn the legend off when it would cost more than it explains: a map colored by
72 species, where the swatch column would take more room than the map itself,
or a chart whose colors are already labeled in place.

## Scales

Every chart shares its scales with the chart around it, and the render root
owns them all: one domain per unit for position, size and color. `scales`
gives a chart a scale of its own for some units.

| Value                                 | The chart owns                      |
| ------------------------------------- | ----------------------------------- |
| omitted, `"shared"` (default)         | no scale                            |
| `"independent"`                       | the scale of every unit it uses     |
| `{ rain: { domain: "independent" } }` | the scale of `rain`; the rest share |
| `{ pct: { domain: [0, 100] } }`       | the scale of `pct`, over 0 to 100   |

A record has one entry per unit, and each entry is a record of the parts of
the unit's scale the chart states: `domain`, `color`, `font`, `size` and
`legend` (the unit's [legend](#legend)). A part an entry
leaves out is the one around it, so an entry that states only a `color` owns
no scale. An entry holds both parts at once:

```ts
chart(rain, {
  scales: {
    rain: { domain: "independent", color: Color.gradient("blues") },
  },
});
```

An entry's `domain` is one of these, and any of them owns the unit's scale:

| `domain`                 | The domain                                            |
| ------------------------ | ----------------------------------------------------- |
| `"independent"`          | the unit's values under the chart, rounded on an axis |
| `[low, high]`            | exactly `low` to `high`, not rounded                  |
| `Domain.extent()`        | the unit's values under the chart, not rounded        |
| `Domain.extent().nice()` | the unit's values under the chart, rounded outward    |

A stated pair is the domain of every channel the unit is on: an axis runs
over exactly it, and a gradient spans it. A value past it is not an error. A
bar longer than the domain is drawn past the axis end, and a color past an
end of a gradient takes that end's color.

```ts
chart(scores, { scales: { pct: { domain: [0, 100] } } })
  .flow(spread({ by: "student", dir: "x" }))
  .mark(rect({ h: "pct", fill: "pct" }));
```

An entry's `size` is how many pixels long the top of the unit's domain is
drawn. It fixes the unit's pixels per unit of data in the chart that owns the
domain, so every mark of the unit there is drawn at that scale. A bubble whose
area is the top value is `size` wide, and every other bubble keeps its area in
proportion to its value. A bar of the top value is `size` tall, whatever the
chart's height, and a chart too small for it is drawn past its edge, with a
layout warning. Without `size`, the glyphs at points are fit so the largest is
30 pixels wide, and lengths in the plot fill the room the chart is given. On an
axis that is not in pixels, such as the angle of [`polar`](/js/api/coords/polar#units),
a mark whose unit states a `size` is sized in pixels, so it is drawn round and
does not bend.

```ts
chart(gapminder, { scales: { Population: { size: 60 } } })
  .flow(scatter({ by: "Country", x: "FertilityRate", y: "LifeExpectancy" }))
  .mark(circle({ area: "Population", fill: "Region" }));
```

With a stated domain, the stated top is what is drawn `size` long, so
`{ Population: { domain: [0, 1e9], size: 60 } }` draws one billion people 60
pixels wide whatever data is shown. Only the chart that owns the domain states
a `size`: an entry with a `size` and no `domain` on a nested chart is an error,
and so is a `size` under `discrete` or `continuous`.

`font` is the unit's font range, a value of the [`Font`](/js/api/font) family.
A `text` or a label whose `font` reads the unit is drawn through it, and
`textStyle` restyles every text that names a [`TextStyle`](/js/api/core/theme):

```ts
chart(seafood, {
  scales: { textStyle: { font: Font.styles({ base: { size: 15 } }) } },
});
chart(tree, {
  scales: { depth: { font: Font.modular({ size: 20, ratio: 0.8 }) } },
});
```

The two keys `discrete` and `continuous` name a kind of values, not a unit.
Their `color` is the color range of every unit that states none of its own:
`discrete` takes a palette and colors every unit whose values are not
numbers, and `continuous` takes a gradient and colors every unit of numbers.
`discrete` never colors numbers: a unit of numbers with no color of its own
takes the nearest `continuous` color, which the [theme](/js/api/core/theme)
states. A column of numbers
that wants a palette names itself, as `cyl` does below.

```ts
chart(seafood, { scales: { discrete: { color: Color.palette("tableau10") } } });
chart(scores, { scales: { continuous: { color: Color.gradient("blues") } } });
chart(seafood, { scales: { species: { color: Color.palette("tableau10") } } });
chart(cars, { scales: { cyl: { color: Color.palette("tableau10") } } });
```

A column or unit named `discrete` or `continuous` cannot be a key: naming one
is an error.

A value that is a CSS color (`"#e15759"`, `"rgb(...)"`, `"hsl(...)"`) is drawn
as itself under any range. It must parse as one, so `"#1"` is a category, and
a named color such as `"red"` is a category too. It takes no slot of a palette and no legend entry,
so a column of team colors keeps them under a `discrete` palette, and the
other values of a mixed column take the palette's slots in order. A column
whose values are all colors states no color of its own:
`{ hex: { color: ... } }` is an error.

A key is always a unit's name. A column in a unit its
[`typed`](/js/api/core/typed) entry declares is keyed by the unit's name,
which covers every column in it: with
`typed(rows, { values: { price: "usd", cost: "usd" } })`,
`scales: { usd: { domain: [0, 200] } }` states the domain of both. A column
in no declared unit is its own unit, keyed by its name, as `rain` and
`species` are above. This holds for every part of an entry, and for a
position, a size, a color and a font alike. A column the marks are only
split by, such as a `spread`'s `by`, has no scale to own. A time column is in
the unit `Unit.time()` declares, so it is keyed by that unit's name,
`instant`, not by its column name. These are errors, each with the fix in its
message:

- A key that names no scale under the chart.
- A key that names a column in a declared unit: `scales: { price: ... }`
  above. Key the unit.
- A key stated around a mark, by a chart or by the theme, that is the name
  of both a declared unit and a column in no declared unit that the mark
  draws through a part the entry states. The theme states the color of
  [`tone`](/js/api/core/theme), so a column named `tone` used as a fill is
  an error. Give the column a unit of its own:
  `typed(rows, { values: { tone: Unit("mood") } })`. With no such key there is nothing to
  confuse: a column named `count` beside `field("w").count()` is fine until
  a chart states `scales: { count: ... }`.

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
  `legend` is `false`, or the chart's or the render's `legend` is `false`.

Only the render root and a chart with `scales` own a scale. Any other part,
such as a glyph placed at a datum, a column of a mosaic, or a chart with a
`coord`, gives its content an origin and a range, and shares the domain of
the scope around it. So the glyphs of a scatter draw their values to one
domain, and pies of raw counts are parts of one turn.

Within a scope, each unit a color reads has a scale of its own: the unit
the column's type declares, else the column. So a domain never mixes
units. Every color read from data takes a scale, a fill's and a stroke's
alike: `stroke: d => d.rain > 50 ? "black" : "white"` draws in palette colors and has legend entries. A literal color is
given as a constant. A function reads no column, so its values have a scale
of their own.

A color statement (an entry's `color`, or a kind key's) gives the range of
the values under the chart that states it, and nothing else. A mark takes
the nearest statement around it that names its unit, else the nearest kind
key for its values, else the default. The domain stays the one around it:
two charts that state one gradient on one column share one extent, and two
charts that state different ranges draw one domain two ways. A palette gives
a value the same slot in every range of its domain, so a nested chart that
states another palette for `species` draws each species in the slot it has
everywhere else, whatever order its marks come in.

```ts
const grays = Color.palette(["#4d4d4d", "#7a7a7a", "#a6a6a6", "#d0d0d0"]);
const colors = Color.palette(["#4e79a7", "#f28e2b", "#e15759", "#76b7b2"]);

chart(catches, { w: 640, h: 160 })
  .flow(spread({ by: "lake", dir: "x", spacing: 30 }))
  .mark((d) =>
    chart(d, {
      scales: { species: { color: d[0].lake === "Lake B" ? colors : grays } },
    })
      .flow(spread({ by: "species", dir: "x", spacing: 2 }))
      .mark(rect({ h: "count", fill: "species" }))
  );
```

The chart that owns the domain draws its legend, with one entry for each
range its values are drawn in. Ranges equal by value are one range, so a
chart that restates the range around it adds no entry, and a range no mark
is drawn in has none.

A unit has one domain in a scope, for position, size and color alike. A
gradient spans every value of its unit in the scope, so a column that is
both a bar's height and its fill takes a gradient from 0, where the bars
start.

```ts
chart(rain, { w: 520, h: 160 })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(
    chart({ scales: { rain: { domain: "independent" } } })
      .flow(spread({ by: "quarter", dir: "x" }))
      .mark(rect({ h: "rain" }))
  )
  .render(container);
```

A [`layer`](/js/api/operators/layer) takes `scales` and `legend` too, with the same values.
[Where the statement goes](/internals/design/measure-keyed-domains#where-the-statement-goes)
explains why `scales` is on the chart and not on the operator that makes the
panels.

## Background

`background` draws a page under the chart's whole box: its plot, axes,
titles, legend and labels. It takes a color, a role or a pattern. A role is
read in the chart's own `scales`, so the dark theme's page is dark.

```ts
chart(totals, { background: Tone("background"), scales: { ...Theme.dark } })
  .flow(spread({ by: "lake", dir: "x" }))
  .mark(rect({ h: "count" }));
```

It is the same as a `rect` nested around the chart and drawn below it:

```ts
layer([rect({ fill: "#fe0" }).name("page"), bars.name("plot")]).relate(
  ({ page, plot }) => [
    Constraint.nest({ x: 0, y: 0 }, [page, plot]),
    Constraint.zBelow(page, plot),
  ]
);
```

`background` also takes a record `{ fill, padding }`. `fill` takes what the
short form takes. `padding` is a number of pixels, default 0, that the page
reaches past the chart on each side. The padding is part of the chart's box,
so a padded chart takes more room beside other charts, and the chart inside
draws as it does without padding.

```ts
chart(totals, {
  background: { fill: Tone("background"), padding: 12 },
  scales: { ...Theme.dark },
})
  .flow(spread({ by: "lake", dir: "x" }))
  .mark(rect({ h: "count" }));
```

The padded page is the same rect nested with `Constraint.nest({ x: 12, y: 12 })`.

A chart with no `background` has no page. A nested chart's `background`
draws under that chart alone, and a [`layer`](/js/api/operators/layer) takes
`background` too.

## Equal scale from a shared unit

By default each axis resolves its data→pixel scale independently — `x` against
the width, `y` against the height — so a circle in data space becomes an ellipse.
That is correct when the axes are different quantities. But when **x and y are
in the same unit**, "1 unit on x" and "1 unit on y" are the _same_
quantity, so their scales must be equal — a circle stays circular, a 45° line
looks 45°. The way maps, geometric data, and correlation plots need.

GoFish does this from the **unit**, not a knob: declare both columns in the
same unit with [`Unit`](/js/api/core/typed) or a unit's name and the shared scale
follows.

```ts
chart(typed(data, { values: { x: "plane", y: "plane" } }))
  .flow(scatter({ x: "x", y: "y" }))
  .mark(circle({ r: 4 }))
  .render(container, { w: 640, h: 380 }); // a true circle, not an ellipse
```

This is the same rule the `circle` mark already obeys one level down:
`circle({ r })` lowers to a `w` and `h` driven by one value, which share a
unit and therefore one scale factor — so a circle can never distort into an
ellipse. Equal scale at the chart level is exactly that, lifted to x and y.

The binding (more constrained) axis fills its dimension; on the other, the chart
is its content's size at that scale, so `w` or `h` there is a size the content
fits inside. A size given only at `.render(...)`, as here, stays the
picture's size, and the content sits at its top. It applies to axes that carry a data-driven scale (a position
scale over a data domain, or a data-driven size); an axis with nothing to scale
(a category axis) leaves it a no-op. Two columns with no declared unit stay
independent (`bill_length` and `bill_depth`), while `predicted` and `actual`,
both declared in the unit `"price"`, share a scale.

## Example

```ts
chart(data, { axes: true })
  .flow(spread({ by: "category", dir: "x" }))
  .mark(rect({ h: "value" }))
  .render(container, { w: 500, h: 300 });
```

## .zOrder()

Controls the rendering order of this chart when it is a child of a [`layer`](/js/api/operators/layer). Lower values are drawn first (underneath); higher values are drawn on top.

```ts
chartBuilder.zOrder(value: number): ChartBuilder
```

Children with the same z-order keep their original array order. The default z-order is `0`.

```ts
layer([
  chart(data)
    .flow(scatter({ by: "x", y: "y" }))
    .mark(line())
    .zOrder(0),
  chart(data)
    .flow(scatter({ by: "x", y: "y" }))
    .mark(circle({ r: 5 }))
    .zOrder(1),
]);
// circles are always drawn on top of the line, regardless of array position
```

## .hidden()

Lays the chart out and draws none of it, as a mark's
[`.hidden()`](/js/api/core/mark#hidden) does. A hidden chart still feeds
scales, axes and legends, and its marks can be read by `ref` / `selectAll`.

```ts
chartBuilder.hidden(value?: boolean): ChartBuilder
```

`value` defaults to `true`. A hidden chart hides every mark in it, whatever
the marks' own `.hidden(false)`.

## .name()

Names a whole chart's resolved node — the builder-level counterpart to a mark's
[`.name()`](/js/api/core/mark). A named nested chart can be a target of a
[`.relate()`](/js/api/constraints/relate) callback on its enclosing
[`layer`](/js/api/operators/layer), and is resolvable through
[`ref` / `selectAll`](/js/api/selection/ref).

```ts
chartBuilder.name(layerName: string): ChartBuilder
```

This is what lets you assemble a compound glyph from sub-charts and snap the
pieces together. For example, a flower built from a green stem and a polar petal
head, where the head is its own `chart(...)` named `"flower"` so the layer can
align its center onto the stem's top:

```ts
layer([
  rect({ w: 4, h: "total", fill: "green" }).name("stem"),
  chart(species, { coord: Coord.polar() })
    .flow(stack({ by: "species", dir: "x", size: field("count").normalize() }))
    .mark(petal({ fill: "species" }))
    .name("flower"),
]).relate(({ stem, flower }) => [
  Constraint.align({ x: "middle" }, [stem, flower]),
  Constraint.align({ y: ["end", "middle"] }, [stem, flower]),
]);
```
