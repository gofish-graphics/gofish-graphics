# Legends and guides

API proposal for [#1322](https://github.com/gofish-graphics/gofish-graphics/issues/1322) (good default legends, then extensible axes, legends and grid lines, then legends that annotate an example glyph). Nothing here is built. The pictures are real renders of prototype stories written in today's API.

<div class="summary" markdown="1">

**In three lines.** A legend is an ordinary small chart whose data is a scale's values: `chart(domain("species"))`. The defaults are named charts of that kind, picked from the field's type and the channels it drives, and each one can be written out by hand. A "how to read" legend is the same legends, hung on one enlarged example of the chart's own mark.

**Recommendation.** Approach C below. A new data source, `domain(field)`, reads a scale the way `selectAll` reads a layer. A `Legend` family holds the defaults (`Legend.swatches`, `Legend.ramp`, `Legend.nested`, `Legend.bracket`). A field's legend is stated in its `scales` record, beside its color and its domain. The chart says how its legends are arranged: listed beside the plot, or hung on an example with `legend: { example }`.

</div>

## Terms

- **Guide.** Anything drawn to tell a reader how to read the picture: an axis, a legend, grid lines. This is Wilkinson's word in _The Grammar of Graphics_, and ggplot2 uses it the same way.
- **Legend.** The guide for a scale that has no positions: a color, a pattern, a size, a length with no origin. A scale with positions gets an axis.
- **Item.** One value's row in a legend: a sample and its text. (GoFish's docs already use "entry" for one scale's whole part of the legend, so this page keeps "entry" for that.)
- **Sample.** The small mark drawn for one value. Other systems say swatch, symbol or key.
- **Example.** One of the chart's own marks, drawn again larger in the legend block so that the legends can point at its parts. Infographics title this "How to read". Cartographers call it a key, a word GoFish already uses for the keys of a split.
- **Legend block.** All of one chart's legends and keys, placed together beside it.

## What the best hand-made legends do

The survey covers 34 published pieces (13 checked against the image itself). Full notes, taxonomy and credits are in [`research/infographic-legends.md`](research/infographic-legends.md).

<div class="grid" markdown="1">

<figure markdown="1">
![The legend strip of Space Junk](img/ref-space-junk.jpg)
<figcaption>Federica Fragapane, "Space Junk", BBC Science Focus, 2019. Four cells: a small copy of the glyph with dashed brackets on its parts, color swatches, one reference circle, a ladder of line widths drawn in the mark's own shape.</figcaption>
</figure>

<figure markdown="1">
![The how to read strip of Satellites in Space](img/ref-space-wars.jpg)
<figcaption>Nadieh Bremer, "Satellites in Space", Scientific American, 2020. A sentence that says what one dot is, then one cell per channel, each headed by what the channel means.</figcaption>
</figure>

<figure markdown="1">
![The how to read block of Olympic Feathers](img/ref-olympic-feathers.jpg)
<figcaption>Nadieh Bremer, "Olympic Feathers", 2016. One slice taken out of the chart and drawn alone, with a dimension line from 1896 to 2016 along its own axis.</figcaption>
</figure>

<figure markdown="1">
![The how to read block of Nobels, no degrees](img/ref-nobels.jpg)
<figcaption>Giorgia Lupi and Accurat, "Nobels, no degrees", La Lettura, 2012. The legend is one more band of the chart, drawn in the chart's own rotated frame, with a "10 years" dimension marker.</figcaption>
</figure>

<figure markdown="1">
![The explanation glyph of Poppy Field](img/ref-poppy-field.png)
<figcaption>Valentina D'Efilippo and Nicolas Pigelet, "Poppy Field", 2014. A made-up glyph with dimension lines on its own geometry.</figcaption>
</figure>

<figure markdown="1">
![The weather station model key](img/ref-station-model.png)
<figcaption>US National Weather Service station model. One real exemplar, each part called out with its field and the value read.</figcaption>
</figure>

</div>

What the corpus says a legend API has to cover:

| Pattern                                                                                | How often (of 34) | What it needs from GoFish                                |
| -------------------------------------------------------------------------------------- | ----------------- | -------------------------------------------------------- |
| A sentence that says what one mark is ("each dot is one satellite")                    | 15+               | Text in the legend block                                 |
| One cell per channel, headed "color = type of object"                                  | 11                | One legend per field, titled from the field              |
| A list of samples in the mark's own shape (dots, line styles, symbols in the base dot) | 11                | The sample is the plot's mark                            |
| A made-up or extracted example glyph with its parts labeled                            | 11                | An example: the same mark, one row, legends on its parts |
| Labels on real items in the chart                                                      | 6                 | `.label()` on a selection (exists)                       |
| A ladder of sizes, or one reference circle                                             | 5                 | A size legend through the plot's own scale               |
| A small copy of the chart with arrows on its axes                                      | 4                 | A legend that is a chart with axes                       |
| Colored words in a sentence                                                            | 4                 | Text that reads a scale                                  |

The main finding: a "how to read" block is a composite. Space Junk, Satellites in Space, Nobels and Migration Waves each combine a sentence, an example glyph or small chart, a cell per channel, and labels on real items. A system with one fixed legend per scale covers only the cells. Fragapane on why this matters: "I also focus my efforts on the legend, keeping in mind that it's often one of the first elements the readers look for."

No system or paper in the survey generates the example-glyph kind from a spec. Charticulator, Data Illustrator, Lyra and Mascot.js all make one legend per channel. That gap matters more for GoFish than for a bar chart library, because GoFish's custom glyphs are the hard ones to read.

## Today

GoFish draws a swatch column for a categorical color, a colorbar for a continuous one, and a bracket for a length with no origin. All three are already built from ordinary `rect`, `text`, `spread` and `layer` nodes ([`legends.md`](../../apps/docs/docs/internals/frontend/legends.md)). What is missing:

- No size legend, no title, no way to move the legend. The only options are on and off: `legend: false`, `legend: { color: false }`, `legend: { y: { title } }`.
- The builders are internal. A user who wants circles for samples, or a row on top, turns the legend off and rebuilds it from a color map typed twice (`Forward Syntax/Lengths/LegendColumnPercent`).
- A chart's `legend` option is read only at the render root.
- There is no leader line and no bracket a user can write, so a how-to-read legend cannot be hand-made cleanly either.

## Four approaches

<div class="approach" markdown="1">

### A. Options on the built-in legend

The legend stays a fixed thing, and options adjust it. This is Observable Plot, Vega-Lite, Plotly and ECharts.

```js
chart(seafood, {
  legend: {
    color: { title: "Species", side: "top", dir: "x", symbol: "circle" },
  },
});
```

![Today's default legend](img/today-default.png)

- **Easy:** the common asks (title, side, direction).
- **Wall:** a legend kind the library did not ship cannot be added. Plot's docs say it still has no legend for radius or length. Vega's `encode` blocks restyle six fixed parts and cannot add a seventh.
- **For GoFish:** every new kind (nested circles, a ring for cyclic data, a grid for two fields) is library work, and an example with labeled parts is out of reach.

</div>

<div class="approach" markdown="1">

### B. The mark draws the sample

The legend's layout is fixed, but each mark kind says how to draw its own sample. This is ggplot2's `draw_key_*` and `key_glyph`, matplotlib's `handler_map` (looked up by the artist's type), and Makie's `legendelements` method per plot type.

```python
ax.legend(handler_map={tuple: HandlerTuple(ndivide=None)})
```

```r
geom_smooth(key_glyph = "timeseries")
```

![Samples in the plot's own mark](img/legend-line-keys.png)

- **Easy:** a new mark gets the right sample for free. Two channels on one field merge into one legend.
- **Wall:** the sample is one row of data in a small box. ggplot2's bivariate legends are drawn as a second plot (biscale), and its `guide_custom` is a static picture that "can't read plot properties".
- **For GoFish:** worth keeping as a rule inside C (the sample defaults to the plot's mark). Not enough alone.

</div>

<div class="approach" markdown="1">

### C. A legend is a chart of its scale (recommended)

The legend is an ordinary chart. Its data is the scale's values, and its marks read the same scale as the plot. Defaults are named charts of this kind.

```js
chart(domain("species"))
  .flow(spread({ by: "species", dir: "y", spacing: 8 }))
  .mark(
    rect({ w: 10, h: 10, fill: "species" }).label("species", {
      placement: "outset-right",
    })
  );
```

![The default legend rebuilt as an ordinary chart](img/legend-as-chart.png)

The picture is a prototype in today's API with the species list typed by hand. It matches the built-in legend above.

- **Easy:** every legend the library does not ship is a few lines of chart code. Bivariate grids, legends with a histogram, and bars as samples all appear below.
- **Precedent:** this is what biscale, Bostock's bivariate legend, Tableau's legend sheets and Dykes, Wood and Slingsby's "Rethinking Map Legends with Visualization" (2010) do. Everywhere else the scale is written twice and nothing keeps the copies in step. QGIS has open bugs where the size legend recomputes the mapping and draws wrong sizes. `domain()` removes the second copy.
- **Cost:** one new data source, and a rule that a guide reads a scale and never changes it (see [what the build must fix](#what-the-build-must-fix)).

</div>

<div class="approach" markdown="1">

### D. A slot that takes any node

The chart has a legend slot, and the user fills it with anything. This is Swift Charts' `chartLegend { ... }`, Recharts' `content`, and a Leaflet control.

```js
chart(penguins, { legend: bivariateGrid });
```

![A hand-built bivariate legend](img/bivariate-legend.png)

- **Easy:** total freedom.
- **Wall:** the slot gets no data. In Swift Charts the closure takes no argument, so people rebuild the colors and the list of values by hand, often only to fix a text color. The prototype above computes its tertiles and its nine colors in plain JavaScript beside the chart.
- **For GoFish:** C is D with the scale handed in. GoFish needs no special slot, since a chart is already a node that sits beside another node.

</div>

Typst's show rules and SwiftUI's `LabelStyle` are a fifth idea: a default rendering that a function replaces inside a scope. In GoFish that is where a statement in `scales` already lives, so it is folded into C as the place the legend is stated.

## The recommended design, by example

Each card shows the picture, what a user would write under the proposal, and what the prototype had to write today.

<div class="card" markdown="1">

### 1. The default, and what it stands for

![A stacked bar chart with its legend](img/today-default.png)

```js
chart(seafood)
  .flow(spread({ by: "lake", dir: "x" }), stack({ by: "species", dir: "y" }))
  .mark(rect({ h: "count", fill: "species" }))
  .render(container);
```

Nothing about the legend is written. The default stands for three layers of code a user could write. Each layer can be replaced without restating the others.

```js
// 1. The chart's legend block: every legend of the fields this chart owns, right of the plot.
chart(seafood, { legend: { side: "right", align: "start" } });

// 2. One field's legend, chosen from its type and its channels.
chart(seafood, { scales: { species: { legend: Legend.swatches() } } });

// 3. What Legend.swatches() draws for this field.
chart(domain("species"))
  .flow(spread({ by: "species", dir: "y", spacing: 8 }))
  .mark(
    rect({ w: 10, h: 10, fill: "species" }).label("species", {
      placement: "outset-right",
    })
  );
```

`domain("species")` gives one row per value of the field, `{ species: "Bass" }`, in the scale's order. It is found in the nearest chart or layer that owns the field's scale, the way `selectAll("bars")` finds a layer by name.

<details markdown="1">
<summary>Prototype in today's API</summary>

```js
const species = ["Salmon", "Perch", "Catfish", "Trout", "Bass"].map((s) => ({
  species: s,
}));
const speciesKey = chart(species, { axes: false })
  .flow(spread({ by: "species", dir: "y", spacing: 4 }))
  .mark(
    spread({ dir: "x", spacing: 6, alignment: "middle" }, [
      rect({ w: 10, h: 10, fill: "species" }),
      text({ text: "species", font: { size: 10 }, fill: "gray" }),
    ])
  );
spread({ dir: "x", spacing: 20, alignment: "start" }, [
  stackedBars(),
  speciesKey,
]).render(container, { legend: false });
```

The list of species and its order are typed by hand. The colors are not: the swatches read the plot's scale, and both follow a palette stated on the `layer` around them.

</details>

<div class="fork" markdown="1">

**Decided 2026-12-16: a custom legend is a chart of `domain(field)`.** The spelling stays open to revision. It makes the legend an ordinary chart that can sit anywhere in the scale's scope. The choice not taken is a function in the slot, `legend: (values) => node`, as a React render prop. The function form needs no lookup by name, but it can only be used in the slot, it does not cross to Python without a callback, and axes and grid lines could not share it.

</div>

</div>

<div class="card" markdown="1">

### 2. Moving it

![A legend in a row above the plot](img/legend-row-on-top.png)

```js
chart(seafood, { legend: { side: "top" } });
```

`side` is `"right"`, `"left"`, `"top"` or `"bottom"`, and `align` is `"start"`, `"center"` or `"end"`. A block on the top or bottom lays its legends and their items out along x. The block is chrome, so it takes its room from the chart as the axes do.

To put a legend anywhere else, turn the block off and place `legend(field)` as a node. `legend("species")` is the legend that field would have had.

```js
layer([
  chart(seafood, { legend: false })
    .flow(spread({ by: "lake", dir: "x" }), stack({ by: "species", dir: "y" }))
    .mark(rect({ h: "count", fill: "species" }))
    .name("plot"),
  legend("species").name("key"),
]).relate(({ plot, key }) => [
  Constraint.align({ x: "end", y: "end" }, [plot, key]),
]);
```

<details markdown="1">
<summary>Prototype in today's API</summary>

```js
spread({ dir: "y", spacing: 12, alignment: "start" }, [
  chart([...species].reverse(), { axes: false })
    .flow(spread({ by: "species", dir: "x", spacing: 14 }))
    .mark(swatchAndName),
  stackedBars(),
]).render(container, { legend: false });
```

</details>

</div>

<div class="card" markdown="1">

### 3. The sample is the plot's mark

<div class="pair" markdown="1">

![Circle samples for a scatterplot](img/legend-circles.png)

![Line samples for a line chart](img/legend-line-keys.png)

</div>

```js
chart(penguins)
  .flow(scatter({ x: "Beak Length (mm)", y: "Beak Depth (mm)" }))
  .mark(circle({ r: 3.5, fill: "Species" }));
```

Nothing is written. `Legend.swatches()` draws each item with the mark that reads the field: circles for a scatterplot, short strokes for lines, a filled tile for a pattern. This is approach B kept as a default. To choose the sample, pass a mark.

```js
chart(penguins, {
  scales: {
    Species: { legend: Legend.swatches({ mark: rect({ w: 10, h: 10 }) }) },
  },
});
```

A field that drives two channels (fill and size, say) gets one legend whose samples show both, because the legend belongs to the field and not to a channel. ggplot2 reaches the same picture by merging two legends that happen to share a title and labels.

<details markdown="1">
<summary>Prototype in today's API (line samples)</summary>

```js
const seriesKeyRows = industries.flatMap((series) => [
  { series, t: 0, v: 0 },
  { series, t: 1, v: 0 },
]);
chart(seriesKeyRows, { axes: false })
  .flow(spread({ by: "series", dir: "y", spacing: 8 }))
  .mark(
    spread({ dir: "x", spacing: 6, alignment: "middle" }, [
      chart({ w: 18, h: 2, axes: false }).mark(
        line({ x: "t", y: "v", stroke: "series", strokeWidth: 2 })
      ),
      text({ text: "series", font: { size: 10 }, fill: "gray" }),
    ])
  );
```

Two made-up rows per series, so that a line has two ends to join.

</details>

</div>

<div class="card" markdown="1">

### 4. A legend that shows data

![A legend whose samples are bars of each species' total](img/legend-as-bars.png)

```js
chart(seafood, {
  scales: {
    species: {
      legend: chart(seafood, {
        w: 120,
        scales: { count: { domain: "independent" } },
      })
        .flow(spread({ by: "species", dir: "y", spacing: 3 }))
        .mark(
          rect({ w: "count", h: 10, fill: "species" }).label("species", {
            placement: "outset-right",
          })
        ),
    },
  },
});
```

The `legend` slot takes a `Legend` member or any node. This one is a chart of the real data, not of the domain: one bar per species, as long as that species' total catch. It needs no `domain()` at all. It owns its own `count` scale so that its bars do not join the plot's y axis.

<details markdown="1">
<summary>Prototype in today's API</summary>

```js
chart(speciesTotals, { axes: false, w: 120 })
  .flow(spread({ by: "species", dir: "y", spacing: 3 }))
  .mark(
    spread({ dir: "x", spacing: 6, alignment: "middle" }, [
      rect({ w: "total", h: 10, fill: "species" }),
      text({ text: "species", font: { size: 10 }, fill: "gray" }),
    ])
  );
```

The totals and the sort are computed in JavaScript first.

</details>

</div>

<div class="card" markdown="1">

### 5. A continuous color

<div class="pair" markdown="1">

![The legend as a strip with an ordinary axis](img/gradient-as-chart.png)

![The same strip with a histogram of the data above it](img/gradient-with-histogram.png)

</div>

```js
chart(seafood, {
  scales: {
    count: {
      color: Color.gradient(["#deebf7", "#08306b"]),
      legend: Legend.ramp({ dir: "x" }),
    },
  },
});
```

`Legend.ramp()` is the default for a continuous color, so only the direction is stated here. It stands for a strip of samples with an ordinary axis of the field.

```js
chart(domain("count").sample(40), { w: 160, axes: { x: { title: "count" } } })
  .flow(scatter({ x: "count" }))
  .mark(rect({ w: 4, h: 12, fill: "count" }));
```

The numbers under the strip are an axis, not legend code. So a time field gets calendar ticks, a log scale gets log ticks, and every axis option works on a legend. `domain(field)` on a continuous field gives rows at the axis's ticks, `.ticks(n)` asks for about `n`, and `.sample(n)` gives `n` evenly spaced values.

The second picture adds a histogram over the same axis:

```js
legend: spread({ dir: "y", spacing: 2 }, [
  chart(seafood, { w: 160, h: 50, axes: false })
    .flow(partition({ by: field("count").bin(Binning.step(5)), dir: "x" }))
    .mark(rect({ h: field("count").count(), fill: "count" })),
  legend("count", Legend.ramp({ dir: "x" })),
]);
```

`legend(field, member)` is the node form of a `Legend` member, for use inside a larger legend.

<details markdown="1">
<summary>Prototype in today's API</summary>

```js
const samples = Array.from({ length: hi - lo + 1 }, (_, i) => ({
  count: lo + i,
}));
const strip = () =>
  chart(samples, { w: 160, axes: { x: { title: "count" }, y: false } })
    .flow(scatter({ x: "count" }))
    .mark(rect({ w: 4, h: 12, fill: "count" }));
```

The samples are made by hand over the data's extent. The axis is real. The histogram's bins are counted in JavaScript. Bars filled at values outside the data's extent changed the plot's colors until they were moved inside it.

</details>

</div>

<div class="card" markdown="1">

### 6. Sizes

<div class="pair" markdown="1">

![A row of three circles with their values](img/size-ladder.png)

![Three nested circles sharing a base](img/size-nested.png)

</div>

```js
chart(gapminder, { scales: { Population: { size: 40 } } })
  .flow(scatter({ x: "FertilityRate", y: "LifeExpectancy" }))
  .mark(circle({ area: "Population", fill: "Region" }));
```

A size at a point gets `Legend.swatches()` by default, over the field's ticks: the first picture. The cartographers' nested form is a second member.

```js
chart(gapminder, {
  scales: { Population: { size: 40, legend: Legend.nested() } },
});
```

Both stand for a chart of `domain("Population").ticks(3)` drawn with the plot's own mark, so the circles are sized by the plot's scale and cannot drift from it. In the prototype, the 1B circle in the legend measures r = 13.31 px and China (1.27B) measures 15 px in the plot, which is the same scale.

<details markdown="1">
<summary>Prototype in today's API (the row)</summary>

```js
const sizeValues = [1e8, 3e8, 1e9].map((p, i) => ({
  Population: p,
  i,
  label: fmt(p),
}));
spread({ dir: "y", spacing: 4 }, [
  chart(sizeValues, { axes: false, w: 110, h: 30 })
    .flow(scatter({ by: "Population", x: "i", y: 0 }))
    .mark(
      circle({
        area: "Population",
        fill: "none",
        stroke: "gray",
        strokeWidth: 1,
      })
    ),
  chart(sizeValues, { axes: false, w: 110, h: 12 })
    .flow(scatter({ by: "Population", x: "i", y: 0 }))
    .mark(text({ text: "label", font: { size: 10 }, fill: "gray" })),
]);
```

The circles and their values are two charts, because a circle in a layer with a text is refit to its room and loses the shared size. The nested picture's leaders and values are placed by hand (a sketch); its circles are real.

</details>

</div>

<div class="card" markdown="1">

### 7. Two fields in one legend

![A scatterplot colored by two binned fields with a 3 by 3 grid legend](img/bivariate-legend.png)

```js
// The palette is a table: one row per pair of classes, with its color.
const grid = chart(palette, {
  axes: { x: { title: "longer beak →" }, y: { title: "deeper beak →" } },
})
  .flow(
    spread({ by: "lengthClass", dir: "x", spacing: 1 }),
    spread({ by: "depthClass", dir: "y", spacing: 1 })
  )
  .mark(rect({ w: 22, h: 22, fill: "color" }));

spread({ dir: "x", spacing: 20, alignment: "start" }, [plot, grid]);
```

A legend that belongs to two fields has no single record to live in, and it needs none. It is a chart, so it sits beside the plot like any other node. The grid is two nested spreads, as any grid of cells is, and its two titles are ordinary axis titles. A paint that reads two fields is outside this proposal, so the colors here are a column of color strings, and no `domain()` is involved. When a two-field paint exists, this chart becomes its default legend.

<details markdown="1">
<summary>Prototype in today's API</summary>

```js
chart(bivarCells, { axes: false })
  .flow(
    spread({ by: "lx", dir: "x", spacing: 1 }),
    spread({ by: "dy", dir: "y", spacing: 1 })
  )
  .mark(rect({ w: 22, h: 22, fill: "color" }));
```

The axis titles are two `text` nodes placed with `distribute` and `align`, because a nested chart's axis titles and `side` are read only at the render root.

</details>

</div>

<div class="card" markdown="1">

### 8. One example, with the legends hung on it

Each flower is one lake. The stem is as tall as the lake's catch, and each petal is colored by its species. Two fields, so two guides. They are stated once, each under its field.

```js
const scales = {
  count: {
    legend: Legend.bracket({ title: "stem height = the lake's catch" }),
  },
  species: { legend: Legend.swatches({ title: "petal color = species" }) },
};
```

The chart then says only how its guides are arranged.

<div class="pair" markdown="1">

![The flower chart with its two guides listed in a column](img/flower-guides-listed.png)

![The flower chart with the same two guides hung on one enlarged flower](img/flower-guides-on-example.png)

</div>

```js
// Left: listed apart. This is the default arrangement.
chart(catchByLake, { scales, legend: { title: "one flower = one lake" } })
  .flow(scatter({ by: "lake", x: "x" }))
  .mark(flower(30));

// Right: hung on one example of the mark.
chart(catchByLake, {
  scales,
  legend: {
    title: "one flower = one lake",
    example: { where: { lake: "Lake B" }, h: 300 },
  },
})
  .flow(scatter({ by: "lake", x: "x" }))
  .mark(flower(30));
```

`example` draws the chart's own mark once more, larger, in the legend block, and seats each field's guide on the part of the mark that the field drives. The guides are the same nodes in both pictures. What changes is the rows they are drawn over and where they sit.

| The field drives                                     | Listed apart                                                                      | On the example                                                                                                  |
| ---------------------------------------------------- | --------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------- |
| a length or a size of a part (`h`, `w`, `r`, `area`) | its guide over the domain's ticks: a bracket of a round amount, or a row of sizes | its guide over the example's own row: a bracket along that part, with the title and the value read ("137 fish") |
| a paint of a part (`fill`, `stroke`)                 | its swatches or ramp                                                              | the same swatches or ramp, beside the example, with a leader from the part to the example's own value           |
| a position on an axis the chart draws                | nothing; the axis is its guide                                                    | nothing                                                                                                         |

So a guide is always a chart of some rows of its field. Listed apart, the rows are `domain(field)`. On an example, a length's rows are the example's. This is why the statement can stay per field: the whole-glyph form adds no second kind of legend, only a second arrangement.

The same on a bubble chart:

<div class="pair" markdown="1">

![A bubble chart with its color and size guides listed](img/bubble-guides-listed.png)

![The same chart with both guides hung on one enlarged bubble](img/bubble-guides-on-example.png)

</div>

```js
chart(gapminder, {
  scales: {
    Population: {
      size: 40,
      legend: Legend.swatches({ title: "area = population" }),
    },
    Region: { legend: Legend.swatches({ title: "color = region" }) },
  },
  legend: { example: { where: { Country: "China" } } },
});
```

- `example: true` lets GoFish pick: the mark whose bound values are nearest the middle of each field, so no part is tiny or huge.
- `where` takes a record of values to match, or a predicate. It is the word SQL and Typst (`figure.where(kind: table)`) use for picking by value. `at` is avoided because in GoFish it already means a position (`Placement.along({ at })`, an axis's `at`).
- `w` and `h` give the example its room. It owns its own length scales, so it can be larger than the marks in the plot. It keeps the plot's colors.
- A title left out is made from the bindings, as "channel = field": "height = count", "fill = species".

**The word.** Cartographers call this a key. That word is taken in GoFish (the keys of a split, `typed(rows, { keys })`, `key:` on a spread).

| Word                   | Who uses it                                                        | Trouble                                          |
| ---------------------- | ------------------------------------------------------------------ | ------------------------------------------------ |
| `example`              | plain English; this page's survey calls the drawn glyph an example | none found                                       |
| `key`                  | cartography, ggplot2's `key_glyph`, Datawrapper's "color key"      | already means a split's key in GoFish            |
| `howToRead`            | the most common title on infographics                              | names the block's title, not the thing; a phrase |
| `anatomy`              | Wang et al.'s visualization cheat sheets                           | odd for a bubble or a bar                        |
| `exemplar`, `specimen` | psychology, type design                                            | rare words for a plain idea                      |
| `sample`               |                                                                    | this page uses it for one item's small mark      |

<details markdown="1">
<summary>Prototype in today's API</summary>

Both arrangements are built by hand from the same helper functions: a `bracket("count")` sized through the plot's scale, and a swatch chart filled through the plot's color scale. In the listed flower picture the 50 fish bracket measures 113.1 px against a 310 px stem for 137 fish, which is the plot's scale. On the flower example the bracket runs the height of the Lake B stem, the leader is an `arrow` from the swatches to the flower head, and "137 fish" is typed by hand. On the bubble example the leader reaches China's own row of the list only through a spacer measured by hand (a sketch), because one row of a nested chart cannot be named from outside it. The petal-shaped swatches needed a polar stack with hidden parts, since a petal draws only inside one. The stories are `FlowerGuidesListed`, `FlowerGuidesOnExample`, `BubbleGuidesListed` and `BubbleGuidesOnExample`.

</details>

<div class="fork" markdown="1">

**Fork: is this the consistency you were after?** Stated per field: what a field's guide is (`scales`). Stated per chart: how the guides are arranged (`legend: { side }` or `legend: { example }`). The other design gives the example its own statement with its own labels, as the first round's `.key({ labels })` did. That one reads well for a single glyph but states each field's title twice, once for the legend and once for the label.

</div>

</div>

<div class="card" markdown="1">

### 9. An example labeled by hand

![A box plot with one box enlarged and its five parts labeled](img/how-to-read-boxplot.png)

A box plot's parts are five summaries of one field, and "75% of penguins weigh less" is not something a spec can know. So this one is written out. It is the same mark, one group of rows, and five labels.

```js
const boxKey = chart(penguins, {
  h: 320,
  axes: false,
  scales: { g: { domain: "independent" } },
})
  .flow(filter((d) => d.Species === "Gentoo"))
  .mark(
    boxGlyph().relate(({ whisker, box, median }) => [
      label({ text: "largest value", leader: {} }, [whisker.part("y-max")]),
      label({ text: "75% of penguins weigh less", leader: {} }, [
        box.part("y-max"),
      ]),
      label({ text: "median", leader: {} }, [median]),
      label({ text: "25% of penguins weigh less", leader: {} }, [
        box.part("y-min"),
      ]),
      label({ text: "smallest value", leader: {} }, [whisker.part("y-min")]),
    ])
  );

spread({ dir: "x", spacing: 40, alignment: "end" }, [plot, boxKey]);
```

This card leans on three pieces from the annotations proposal that are not signed off there: a `label` mark that takes its target as an operand, the `leader` option, and `.part(...)` for an edge of a mark. Legends add one requirement to that work: a label must be able to reach a named part of a mark from outside the mark, without editing the mark. `.relate(({ whisker, box }) => ...)` already reaches the names.

<details markdown="1">
<summary>Prototype in today's API</summary>

```js
const tick = (w) => rect({ w, h: 0.75, fill: "#999" });
chart(
  penguins.filter((d) => d.Species === "Gentoo"),
  { axes: false, h: 320, scales: { g: { domain: "independent" } } }
).mark(
  layer([
    boxGlyph(),
    tick(41.5).name("tHi"),
    tick(30).name("tQ3"),
    tick(30).name("tMed"),
    tick(30).name("tQ1"),
    tick(41.5).name("tLo"),
    note("largest value").name("nHi"),
    note("75% of penguins weigh less").name("nQ3"),
    note("median").name("nMed"),
    note("25% of penguins weigh less").name("nQ1"),
    note("smallest value").name("nLo"),
  ]).relate((n) => [
    ...[
      [n.whisker, "end", n.tHi, n.nHi],
      [n.box, "end", n.tQ3, n.nQ3],
      [n.median, "middle", n.tMed, n.nMed],
      [n.box, "start", n.tQ1, n.nQ1],
      [n.whisker, "start", n.tLo, n.nLo],
    ].flatMap(([part, edge, t, label]) => [
      Constraint.distribute({ dir: "x", spacing: 1 }, [part, t]),
      Constraint.distribute({ dir: "x", spacing: 4 }, [t, label]),
      Constraint.align({ y: [edge, "middle", "middle"] }, [part, t, label]),
    ]),
  ])
);
```

Each leader is a thin rect with a length typed by hand. The whisker's leaders are 11.5 px longer because the whisker sits 12.5 px into the box.

</details>

</div>

<div class="card" markdown="1">

### 10. Where the statement lives

```js
// Today: by channel, on the chart, read only at the render root.
chart(rows, {
  legend: { color: false, y: { title: "unemployed (thousands)" } },
});

// Proposed: by field, in the record that already holds the field's color and domain.
chart(rows, {
  scales: {
    series: { legend: false },
    count: { legend: Legend.bracket({ title: "unemployed (thousands)" }) },
  },
});
```

```python
chart(
    rows,
    scales={
        "series": {"legend": False},
        "count": {"legend": Legend.bracket(title="unemployed (thousands)")},
    },
    legend={"side": "top"},
)
```

The chart or layer that owns a field's scale draws its legend. That is already the rule for nested charts since scale scopes, and it removes the root-only reading. The chart-level `legend` option keeps two jobs: `false` turns every legend off, and `{ side, align }` places the block.

<div class="fork" markdown="1">

**By field, and what that says about the keys of `scales`.** By field matches the `scales` record decided for scale ranges (field, then channel), gives one legend for a field on two channels, and names the legend by something the user wrote. By channel (`legend: { color, size }`) breaks when a chart has two color fields, which per-field palettes now allow.

A legend belongs to a scale, so its key is whatever a `scales` key is, and `domain(name)` takes the same name. Today that is a unit's name (#1473 asks whether it should be a column instead). Legends add one piece of evidence: when two columns share a unit (two dollar columns on one axis and one gradient), a reader wants one legend titled by what they share, which is the unit. When a column has no declared unit, the column is its own unit and the two readings agree. So legends work under either answer, and lean toward the current one.

</div>

</div>

## The rules

### Which legend a field gets

The default is chosen from the field's type and the channels it drives. Every cell is a `Legend` member a user can write.

| The field                            | drives             | Default                                                                              |
| ------------------------------------ | ------------------ | ------------------------------------------------------------------------------------ |
| discrete                             | a color or pattern | `Legend.swatches()`, in the order the plot stacks the series, else the scale's order |
| discrete with `Trait.ordered()`      | a color            | `Legend.swatches()` in level order with no gaps between samples                      |
| continuous                           | a color            | `Legend.ramp()`                                                                      |
| continuous with `Trait.diverging(m)` | a color            | `Legend.ramp()` with a tick at `m`                                                   |
| time                                 | a color            | `Legend.ramp()`; its axis shows calendar ticks                                       |
| continuous                           | a size at a point  | `Legend.swatches()` over the field's ticks                                           |
| continuous, no origin                | a length           | `Legend.bracket()` (today's length entry)                                            |
| any                                  | only positions     | no legend; the axis is its guide                                                     |
| a role (`Tone`, `TextStyle`)         | anything           | none, as today                                                                       |

Later members, each forced by an example: `Legend.ring()` for a field with `HasCycle`, and a grid for a paint that reads two fields.

Shared options on every member: `title` (text, or `false`; the field's title by default, which closes #962), `dir`, and `format` for the item text. There are no options for the font or color of legend text. Those are `TextStyle("caption")` and `Tone("muted")`, so a theme changes them.

### What each piece stands for

| Written                              | Stands for                                                                                                                               |
| ------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------- |
| nothing                              | each field's default member, in a block at `{ side: "right", align: "start" }`                                                           |
| `legend: { side, align }` on a chart | a `layer` of the plot and a `spread` of `legend(field)` nodes, seated with `distribute` and `align` (the ring `legendRing` builds today) |
| `Legend.swatches()` under a field    | `chart(domain(field))` split by the field, one sample and one `.label()` per value                                                       |
| `Legend.ramp()`                      | `chart(domain(field).sample(40))` of thin filled rects with the field's axis                                                             |
| `Legend.nested()`                    | `chart(domain(field).ticks(3))` of the plot's mark, bottoms aligned, each with a leader label                                            |
| `Legend.bracket()`                   | one rect of length `datum(amount)` with end ticks and one label                                                                          |
| `legend(field)`                      | the node for that field's legend, for hand placement                                                                                     |
| `legend: { example }` on a chart     | a chart of the rows `where` picks, drawn by the same mark with its own length scales, with each field's guide seated on its part         |

### Axes and grid lines

An axis is the same idea on a position: the field's ticks, drawn as tick marks and text in the gutter. Grid lines are the same ticks drawn as rules across the plot.

```js
chart(seafood)
  .flow(spread({ by: "lake", dir: "x" }), stack({ by: "species", dir: "y" }))
  .mark(rect({ h: "count", fill: "species" }))
  .layer(
    chart(domain("count")).mark(
      rect({ y: "count", h: 0.5, fill: Tone("muted") })
    )
  );
```

So `domain()` is the one source for all three guides, and a log or time axis gets matching grid lines and legend ticks from the same rows. This page does not redesign axis options. Those are #1457 (plain charts draw axes by the coord guide rule) and #1151 (per-chart axis titles, sides and angles). It only fixes the shape they should share: a guide is a chart of a field's values, stated by the node that owns the field's scale.

### Where else `domain()` is used

`domain(field)` is the read side of the `domain:` a `scales` record states. Besides legends:

| Use                                | Spelling                                                                                                                                 |
| ---------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| Grid lines                         | `chart(domain("count")).mark(rect({ y: "count", h: 0.5 }))` under the plot                                                               |
| An axis written by hand            | the same rows drawn as ticks and text beside the plot                                                                                    |
| A slot per level, filled or not    | `spread({ by: "species" })` over `domain("species")` gives one slot per declared level, which is the gaps default decided for empty keys |
| Panel headers of small multiples   | `chart(domain("station"))` of `text` marks above the panels                                                                              |
| A filter control                   | a legend is already a row of marks with one row per value, so a click on an item is a selection of that value                            |
| The list beside lettered notes     | `chart(domain("marker"))`, from the annotations proposal                                                                                 |
| A reference line per tick or level | `.layer(chart(domain("quarter")).mark(...))`                                                                                             |

Other spellings considered for the source:

| Spelling                              | Reads as              | Trouble                                                                                    |
| ------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------ |
| `domain("species")`                   | the domain of species | shares a word with the `Domain` family, which builds domains; here it reads one            |
| `field("species").domain()`           | a method of the field | `field()` is a column of the chart's own rows; this source is not tied to any chart's rows |
| `scale("species")`                    | the scale             | GoFish avoids "scale" in the API, and the rows are the domain, not the mapping             |
| `levels("species")`, `ticks("count")` | by kind               | two names for one idea, and the caller must know the field's kind                          |

### What the build must fix

The prototypes found these. Each is a place where today's engine treats a second chart of the same field as more data.

1. **A guide must read a scale and never change it.** A legend chart placed before the plot took the first palette colors and recolored the plot (`LegendKeyFirst`). Histogram bars filled at values past the data's extent changed the heatmap's colors. A 2B circle in a size legend would shrink the plot's bubbles. Rule: rows that come from `domain()` add nothing to any domain, order or fit.
2. **Size is shared only by a bare mark at a point.** In a `spread`, each legend circle fills its band (radii 23, 52 and 73 px). In a `layer` with a text, the circle is refit to its room. Two minimal repros are in the stories: `BugAreaInLayerCollapsesScatter` (an area-sized circle in a layer feeds its size into the scatter's x domain) and `BugAreaKeyWidensPlotAxis` (area-sized circles beside a plot widen the plot's y axis to 40,000).
3. **A nested chart's axis options are ignored.** `side`, `levels` and the title are read only from the render-level `axes` (#1151). A legend whose text is an axis needs them.
4. **No leader and no bracket.** `arrow` always has a head and aims at boxes; the bracket in today's length legend is internal. Both belong to the annotations work (#521 leader, `Shape.bracket`), and the legend's bracket should become the public one.
5. **One row of a legend cannot be named from outside it**, so a leader cannot end on the example's own value without hand measuring.
6. **One part of a glyph cannot be named from outside.** `.relate` reaches `stem` and `head`, but `petals` matches all five, and an arrow to a polar part aims at its box (#975).

### Changes to existing code

- `legend: { color: false }` becomes `scales: { <field>: { legend: false } }`.
- `legend: { x | y: { title } }` becomes `scales: { <field>: { legend: Legend.bracket({ title }) } }`.
- A nested chart's or layer's `legend` option is read where it is written.
- Stories that set `legend: { color: false, y: { title } }` change spelling (the streamgraph label stories). No picture changes.

## How it fits the rest

- **Labels.** An item's text is `.label()` on the sample, with the same `Placement` family. Direct labels are the smallest legend: `.label("series")` on the marks and `legend: false`.
- **Patterns.** A sample is filled through the scale, so a palette of `Pattern` members needs nothing new.
- **Annotations.** An example with its legends is an annotated chart of one row. The annotation proposal's lettered notes ("A", "B", "C" badges with a list beside the chart) are the legend of a marker field: `chart(domain("marker"))`. Its round 6 reached the same conclusion from the other side.
- **Themes.** Legend text reads roles, so `scales: { ...Theme.dark }` restyles it.
- **Scale scopes.** `domain(field)` resolves in the scope that owns the field. Panels that each own a scale each draw their legend; a scale stated one level up draws one.
- **Interaction.** Items are marks with rows, so a hover or a click on an item is an ordinary selection. Clickable legends need no legend-specific design.
- **Python.** `chart(domain("species"))`, `Legend.swatches(dir="x")`, `legend("species")` and `legend={"example": {"where": {"lake": "Lake B"}}}` are plain data on the wire. No callbacks.

**Overlap check.** `legend(field)` is exactly a chart of `domain(field)`, and is defined by that rewrite. `legend: { example }` is exactly a chart of one row with the fields' guides placed on it. `domain` and `selectAll` are both late-bound data sources and share nothing else: one reads a scale, the other reads nodes. `Legend.ramp` and an axis share their ticks through `domain`, on purpose.

**Why C, against the design rules** ([`api-design.md`](../../apps/docs/docs/internals/design/api-design.md)):

- _A default is sugar, not a branch._ Every default on this page has a spelling.
- _The small core._ The legend adds one data source and no node type. Today's `legendColumn`, `legendColorbar` and `lengthEntryNode` become the bodies of three `Legend` members.
- _Meaning lives on the data type._ The legend kind comes from traits (`ordered`, `diverging`, later `HasCycle`), not from a `type: "gradient"` option.
- _Strategy families._ `Legend` is a noun for what one member is, and its key is `legend`.
- _Hard examples._ The bivariate grid, the histogram ramp and both how-to-read examples are drawn with the same pieces as the swatch column.

**The runner-up** is B with A's options: keep the fixed legend, let each mark draw its sample, add `side` and `title`. It is less to build and covers cards 1, 2, 3 and 6. Pick it if late binding of `domain()` in nested scopes turns out to be hard. It would leave cards 4, 5, 7, 8 and 9 to hand-built nodes with the scale typed twice.

## Suggested order of work

1. `domain(field)` with the read-only rule, and `legend` in the `scales` record. Today's three builders move behind `Legend.swatches`, `Legend.ramp` and `Legend.bracket` with no change to pictures.
2. `title`, `legend: { side, align }`, `legend(field)`, and the sample taken from the plot's mark.
3. Size: the two bugs, then `Legend.swatches` over ticks and `Legend.nested`.
4. With the annotations work: a public bracket, `leader`, labels on named parts from outside. Then `legend: { example }`.

## Related issues

- #1322: this effort (default legends, extensible guides, annotated-glyph legends).
- #441 the original legend stub. #962 a legend title from the scale's field. #262 legend order matches the bars. #270 legend placement when the width is omitted. #489 turning parts of a legend on and off.
- #649 axes and legends as first-class modifiers. #1279 the extensibility audit (legends cover color only, at the root only, with fixed placement).
- #1477 nested color-range legends do not say which chart they belong to. #1056 where axis options live per scope.
- #1457 plain charts draw axes and grid lines by the coord guide rule. #1151 per-chart axis titles, sides and label angles. #1310 chrome rings as layers a user could write.
- #1324 scale ranges (the `scales` record this builds on). #1473 revisit what a `scales` key is.
- #521 leader lines. #975 arrows end on outlines, not boxes. #1202 the label placement decisions. #1101 one extensibility model for strategy families.

## Research

- [`research/prior-work.md`](research/prior-work.md): 30 systems in four groups (grammars, maps, UI frameworks, papers), eight architectural models, and a vocabulary count.
- [`research/infographic-legends.md`](research/infographic-legends.md): the 34-piece corpus, a taxonomy of 21 patterns, practitioner quotes, and image credits. Reference images are third-party work, shown as cited precedent on the review page only. They are not committed to the repository, so five of the pictures near the top of this file load only on the artifact page. The Du Bois plate and the weather keys are public domain and are committed.
- Prototype stories: `packages/gofish-graphics/stories/_proposals/LegendsGuides.stories.tsx` (18 stories and 2 bug repros).
