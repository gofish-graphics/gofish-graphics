# Size ranges: one length, no `Size` family

API proposal for the size part of #1324 (how a chart states the range of a
color or size scale). It replaces the glyph-size section of the Scale Ranges
and Themes page. Nothing here is built.

**Summary.** The earlier proposal gave size three strategies, `Size.fit()`,
`Size.max(n)` and `Size.at(value, n)`. No other channel has anything like
them. This note removes the family. A size range is one length: what the top
of the field's domain is drawn as. `at` becomes the field's `domain`, which
every channel already reads. `fit` is what happens when no length is stated:
the layout picks it, as it picks positions.

**Recommendation.** `size: 60` under a field in `scales`. No `Size` family.

## Three questions

- **Why did only size have `at`?** Because `at` was a stated domain under
  another name. Position and color already get it from `domain`.
- **What does `fit` mean?** No length is stated, so the layout picks one. A
  row of circles grows until the row fills the chart, as bars grow to fill
  its height. A glyph in a cell grows until the largest fills its cell. A
  glyph at a point has nothing to fill, so it takes a pixel length.
- **Why is size so different?** It was the only channel given a family, and
  each member mixed a domain with a length. Split them and size reads like
  the other channels.

## Terms

- **Glyph.** A mark placed at a datum whose own size is in another unit: a
  bubble on a scatterplot, a small chart at a station on a map.
- **Domain.** The values a field's scale maps. Decided 12-10: one per field,
  made of everything its marks occupy. A size is an amount, so it occupies 0
  to its value, and the domain of a sized field starts at 0.
- **Range.** Where the domain goes on one channel.

## What a range is, on every channel

A scale sends the ends of the domain somewhere and fills in between.

| Channel  | The domain's ends go to      | Who states it                                 |
| -------- | ---------------------------- | --------------------------------------------- |
| Position | the two ends of the room     | the layout                                    |
| Color    | the two ends of the gradient | `color: Color.gradient(...)`                  |
| Size     | 0, and one length            | `size: 60`, or the layout when none is stated |

A size range has only one free number, because 0 is always drawn as nothing.
That number is a length in pixels.

## The three old strategies, respelled

### `Size.max(60)`: the largest glyph is 60 px

![Default](img/size-fit.png) ![size: 60](img/size-max.png)

Captions: "Default: the largest bubble, China, is 30 px across." and
"`size: 60`: China is 60 px across."

```js
chart(gapminder, { scales: { Population: { size: 60 } } })
  .flow(scatter({ by: "Country", x: "FertilityRate", y: "LifeExpectancy" }))
  .mark(circle({ area: "Population", fill: "Region", opacity: 0.7 }));
```

```python
chart(gapminder, scales={"Population": {"size": 60}}).flow(
    scatter(by="Country", x="FertilityRate", y="LifeExpectancy")
).mark(circle(area="Population", fill="Region", opacity=0.7))
```

The top of the domain is the largest population, so the largest bubble is 60
px across. The length is the glyph's box side, a circle's diameter, as `w`
and `h` are.

### `Size.at(1e9, 60)`: a stated value is 60 px

![size: 60 on Africa](img/size-max-africa.png) ![domain and size on Africa](img/size-at-africa.png)

Captions: "`size: 60`: the largest country shown is 60 px, so filtering to
Africa regrows every bubble." and "`domain: [0, 1e9], size: 60`: one billion
people is 60 px whatever is shown."

```js
chart(africa, { scales: { Population: { domain: [0, 1e9], size: 60 } } })
  .flow(scatter({ by: "Country", x: "FertilityRate", y: "LifeExpectancy" }))
  .mark(circle({ area: "Population", fill: "Region", opacity: 0.7 }));
```

```python
chart(africa, scales={"Population": {"domain": [0, 1e9], "size": 60}}).flow(
    scatter(by="Country", x="FertilityRate", y="LifeExpectancy")
).mark(circle(area="Population", fill="Region", opacity=0.7))
```

This is why `at` existed only for size: it was a stated domain under another
name. Position and color get the same thing from the same `domain`. A value
above the stated domain is drawn larger than 60 px, as a bar above a stated
domain is drawn taller.

### `Size.fit()`: no length stated

![Default row](img/row-fit.png) ![size: 40 row](img/row-max.png)

Captions: "Default: the row of circles grows until it fills the chart." and
"`size: 40`: the largest circle is 40 px across, whatever the chart's width."

```js
chart(seafood, { scales: { count: { size: 40 } } })
  .flow(spread({ by: "lake", dir: "x", spacing: 8 }))
  .mark(circle({ area: "count", fill: "lake" }));
```

```python
chart(seafood, scales={"count": {"size": 40}}).flow(
    spread(by="lake", dir="x", spacing=8)
).mark(circle(area="count", fill="lake"))
```

`fit` meant "as large as the layout allows". It is not a length. It is what
the layout does when no length is stated, and main does it today in three
ways:

- **In a row.** A circle in a `spread` is not a glyph. Its size is a length
  of the row, and the layout picks the pixels per unit so that the row fills
  the chart, as it picks them so bars fill the chart's height.
- **In a cell.** A glyph placed across a cell, such as a `partition` cell,
  grows until the largest glyph fills its cell.
- **At a point.** A glyph on a scatterplot is placed at a point. The layout
  gives it a position and no room, so there is nothing to fill. Its largest
  glyph is 30 px, a placeholder in the solver today.

So the default is to leave `size` out, as position leaves its range to the
layout. At a point the 30 px placeholder becomes a length from the theme:

```js
// part of Theme.light
const light = {
  continuous: { size: 30 },
  // ... the other definitions
};
```

```python
# part of Theme.light
light = {
    "continuous": {"size": 30},
    # ... the other definitions
}
```

The theme's length has to be a fallback for a glyph with nothing to fill,
not a range stated for every field. Otherwise the row of circles above would
stop filling the chart. (The `continuous` key itself is still open on the
parent page.)

No relative length names `fit`. An `fr(1)` is one share of the nearest
scope's pixels per unit, and where sizes are data that share is one data
unit, not a slot. A `percent(100)` in a spread is a percent of the whole
spread, not of one part's band.

## Why size looked different

It was the only channel given a family of strategies, and each strategy mixed
two things: which value is the anchor (a domain question) and how long it is
drawn (the range). With the domain stated on the field, only the length is
left. With no length, the layout picks it, as it does for position.

## Related cases

- **A discrete field on size** (small, medium, large): a record of lengths,
  as `Color.palette` takes a record of colors:
  `size: { small: 4, medium: 8, large: 16 }`.
- **Area or radius.** Whether a circle's value is its area or its radius is
  the mark's channel (`area` or `r`, both on `circle` today, #972 area
  circles), not part of the range. `size: 60` is the diameter of the largest
  circle either way.
- **A smallest size.** Not offered. A range that starts above 0 draws a value
  of 0 as something. A mark that must stay visible gets a `min` on the mark.

## Precedent

Every system states size with two ends, or with one number when 0 is fixed.
Every system pins a value to a size across filtered views through the domain.
Only Observable Plot fits a size to its room, and only for hexbins.

| System          | How size is stated                                                                                                                 | Lower bound above 0                               | Pin a value to a size across filtered views |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | ------------------------------------------- |
| Vega-Lite       | `scale: { range: [min, max] }` or `rangeMax`; size is the mark's pixel area; default from `config.scale.minSize` (9) and `maxSize` | yes, and on by default: `zero` is false for size  | `scale: { domain: [0, v] }`                 |
| Observable Plot | `r: { range: [0, max] }`; type `sqrt`; the domain starts at 0                                                                      | yes, through `range`                              | `r: { domain: [0, v] }`                     |
| ggplot2         | `scale_size(range = c(1, 6))` (area); `scale_size_area(max_size = 6)`, one number, 0 is 0; `scale_radius(range = c(1, 6))`         | yes in `scale_size`, no in `scale_size_area`      | `limits = c(0, v)`                          |
| D3              | `d3.scaleSqrt().domain([0, max]).range([0, r])`, by hand                                                                           | yes, any range                                    | the domain                                  |
| seaborn         | `sizes=(min, max)`, or a list or dict for categories                                                                               | yes                                               | `size_norm=(lo, hi)` in data units          |
| matplotlib      | `s=` per point in points squared; no size scale                                                                                    | not a scale                                       | by hand                                     |
| Tableau         | Edit Sizes: "Sizes vary" Automatically, By range, or From zero, with a range slider                                                | yes in By range; From zero fixes the low end at 0 | "End value for range"                       |

Notes:

- Vega-Lite: "the symbol size, or pixel area of the mark". `rangeMax` "Sets
  the maximum value in the scale range". The page gives `minSize` 9 and no
  value for `maxSize`.
- Observable Plot: the r scale type "defaults to sqrt", and its default
  range maps "a zero value ... to zero" and "the first quartile of values ...
  to a radius of three pixels". The hexbin page: "the default range of the r
  scale is set such that the hexagons do not overlap". That is the one
  fit-to-room default found. In the source, the default largest radius is
  also capped at 30 px.
- ggplot2: `scale_size_area()` "ensures that a value of 0 is mapped to a size
  of 0". In ggplot2 4.0 the default size palette can come from the theme
  (`palette.size.continuous`), with a fallback range of 1 to 6.
- D3's page defines `scaleSqrt` as a pow scale with exponent 0.5 and does not
  mention circles. Using it for circle area is common practice, not stated
  there.

Sources: vega.github.io/vega-lite/docs/scale.html,
vega.github.io/vega-lite/docs/encoding.html,
observablehq.com/plot/features/scales, observablehq.com/plot/transforms/hexbin,
ggplot2.tidyverse.org/reference/scale_size.html, d3js.org/d3-scale/pow,
seaborn.pydata.org/generated/seaborn.scatterplot.html,
matplotlib.org/stable/api/\_as_gen/matplotlib.pyplot.scatter.html,
help.tableau.com/current/pro/desktop/en-us/viewparts_marks_markproperties.htm.

## The fork

1. **One length (recommended).** `size: 60`. `at` is `domain`. `fit` is
   leaving `size` out.
2. **Keep the `Size` family.** `size: Size.max(60)`, `Size.fit()`,
   `Size.at(1e9, 60)`. Three names for what `domain`, a length, and the
   layout's default already say.
3. **A two-number range, as other tools have.** `size: [0, 60]`. Allows a
   lower bound above 0, which draws nothing as something.

```js
// 1
chart(gapminder, { scales: { Population: { size: 60 } } });
chart(africa, { scales: { Population: { domain: [0, 1e9], size: 60 } } });
chart(seafood); // no size: the layout fits the row
// 2
chart(gapminder, { scales: { Population: { size: Size.max(60) } } });
chart(africa, { scales: { Population: { size: Size.at(1e9, 60) } } });
chart(seafood, { scales: { count: { size: Size.fit() } } });
// 3
chart(gapminder, { scales: { Population: { size: [0, 60] } } });
chart(africa, { scales: { Population: { domain: [0, 1e9], size: [0, 60] } } });
chart(gapminder, { scales: { Population: { size: [6, 60] } } }); // 0 is 6 px
```
