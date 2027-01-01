# Loops, breaks and repeats: a cycle on a circle and on a line

**In short.** The type says whether the last item is next to the first. A cyclic key closes the circle with an even gap. Any other key leaves one empty place there. An author who wants even spacing over names writes `Spacing.around(…)`, and one who wants part of a circle writes `centralAngle`. On a straight axis, a cyclic column goes on past its ends when the axis is asked for more than one cycle.

This is Claude’s proposal of 2026-12-25, from Josh’s questions that day. Nothing on this tab is built. Every picture is drawn by the library as it is now, with the stand-ins named in the text.

## 1. What happens today

A spread on a full circle always keeps one more gap, between the last item and the first, whatever the key is. So age groups look like a loop, with 70+ next to 0–9 in the same way that 10–19 is next to 20–29. The line over them is already stricter: it closes only over a cyclic key. The spacing should follow the same rule.

**Ages today** (reads as a loop). Nothing shows where the ages start.

![Ages today](ages-even.png)

```js
spread({ by: "age", dir: "theta", spacing: 0.12 });
```

```python
spread(by="age", dir="theta", spacing=0.12)
```

**Only dropping the last gap** (worse). The first and last bars touch, so they look closer than any other two. Points a fixed share apart would land on the same angle. So the rule cannot stop at “no gap”.

![Only dropping the last gap](ages-touch.png)

## 2. The three pictures and how to write each

**A full loop** (the key is cyclic). The gap between NW and N is the same as the rest. Nothing is written on the chart.

![A full loop](loop.png)

```js
const Compass = Unit({
  domain: Domain.discrete(points),
  traits: [Trait.cyclic()],
});

chart(wind, { coord: Coord.clock() })
  .flow(
    spread({
      by: "point",
      dir: "theta",
      spacing: 0.12,
    })
  )
  .mark(rect({ h: "hours" }));
```

```python
Compass = Unit(
    domain=Domain.discrete(points),
    traits=[Trait.cyclic()],
)

chart(wind, coord=Coord.clock()).flow(
    spread(by="point", dir="theta", spacing=0.12)
).mark(rect(h="hours"))
```

**A circle with a break** (the default for any other key). One place is left empty between the last item and the first, as wide as an average one. Eight ages take eight ninths of the circle. Drawn here with a `centralAngle` of 8/9 of a turn.

![A circle with a break](ages-open.png)

```js
chart(people, { coord: Coord.clock() })
  .flow(
    spread({
      by: "age",
      dir: "theta",
      spacing: 0.12,
    })
  )
  .mark(rect({ h: "people" }));
```

```python
chart(people, coord=Coord.clock()).flow(
    spread(by="age", dir="theta", spacing=0.12)
).mark(rect(h="people"))
```

**Part of a circle** (works today). The arc’s own ends keep the items apart, so there is no empty place, even over a cyclic key. This is also how to pick another size for the break.

![Part of a circle](ages-arc.png)

```js
chart(people, {
  coord: Coord.clock({
    centralAngle: Math.PI,
    baselineAngle: Math.PI,
  }),
})
  .flow(
    spread({
      by: "age",
      dir: "theta",
      spacing: 0.12,
    })
  )
  .mark(rect({ h: "people" }));
```

```python
chart(
    people,
    coord=Coord.clock(central_angle=pi, baseline_angle=pi),
).flow(
    spread(by="age", dir="theta", spacing=0.12)
).mark(rect(h="people"))
```

**Even, over names** (new spelling). Chromosomes are not a loop, and an even circle is still the usual picture. The author asks for it. The picture is today’s.

![Even, over names](circos-even.png)

```js
chart(chromosomes, { coord: Coord.clock() })
  .flow(
    spread({
      by: "chrom",
      dir: "theta",
      spacing: Spacing.around(0.04),
    })
  )
  .mark(rect({ w: "length", h: 18, fill: "chrom" }));
```

```python
chart(chromosomes, coord=Coord.clock()).flow(
    spread(
        by="chrom",
        dir="theta",
        spacing=Spacing.around(0.04),
    )
).mark(rect(w="length", h=18, fill="chrom"))
```

`Spacing.around(gap)` puts half a gap on each side of every item, which is CSS’s [`space-around`](https://developer.mozilla.org/docs/CSS/justify-content). It is not about circles. On a straight axis it leaves half a gap before the first item and after the last, and on a circle those two halves make one more full gap. It takes a pitch too: `Spacing.around(Spacing.pitch(fr(1)))`. It says something about the layout and nothing about the data, so nobody has to call chromosomes cyclic to space them evenly, and a line over them stays open.

The empty place matches what people do by hand. [The Python Graph Gallery](https://www.python-graph-gallery.com/circular-barplot-with-groups) and [the R Graph Gallery](https://r-graph-gallery.com/297-circular-barplot-with-groups.html) add empty bars to a circular bar chart to make the break. In ggplot2, `coord_radial()` leaves a wider gap at the top for names, and [a user who wanted it even](https://forum.posit.co/t/coord-radial-bars-removing-gap-at-north-of-polar-coords/195069) had to adjust the scale’s expansion. In circlize, [`gap.after`](https://search.r-project.org/CRAN/refmans/circlize/html/circos.par.html) can give each sector its own gap. None of them ask the data.

## 3. Pies, roses, radar charts and trees

| Chart                                           | What happens                                                                                                                    |
| ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------- |
| Pie or donut                                    | no change. A pie is a `stack`, its parts make up a whole, and a whole fills the circle.                                         |
| Radial bars over names or ordered levels        | one empty place, unless the author writes `Spacing.around`                                                                      |
| Rose over months or compass points              | type the column cyclic, and it closes evenly                                                                                    |
| Radar chart over names                          | one empty place, and an open outline. To close both, retype the column as a loop. Section 4 shows what the outline still needs. |
| Bars with a width that already fills the circle | no room is left, so no empty place. Only sizes that stretch give it up.                                                         |
| A tree around its root                          | no change. A tree’s children have no key, and `tree()` would ask for `Spacing.around` itself.                                   |

## 4. A radar chart needs the loop outside the circle

Josh pointed out that the picture sent earlier was not a radar chart: its lines were drawn in polar, so they curved. A radar chart puts the points in polar and joins them with straight lines in a layer outside it. Drawn that way, **the outline does not close today, even when the column is cyclic**.

**Today** (open). The column is cyclic, and Safety is still not joined to Speed.

![Today](radar2--outside-loop.png)

```js
layer([
  chart(scores, { coord: Coord.clock() })
    .flow(
      group({ by: "car" }),
      spread({
        by: "attribute", // cyclic
        dir: "theta",
        spacing: Spacing.pitch(fr(1), { at: "middle" }),
      })
    )
    .mark(circle({ r: 3.5, y: "score" }).name("points")),
  chart(selectAll("points"))
    .flow(group({ by: "car" }))
    .mark(line({ stroke: "car", curve: Curve.linear() })),
]);
```

```python
layer([
    chart(scores, coord=Coord.clock())
    .flow(
        group(by="car"),
        spread(
            by="attribute",  # cyclic
            dir="theta",
            spacing=Spacing.pitch(fr(1), at="middle"),
        ),
    )
    .mark(circle(r=3.5, y="score").name("points")),
    chart(select_all("points"))
    .flow(group(by="car"))
    .mark(line(stroke="car", curve=Curve.linear())),
])
```

**Wanted** (same code). Drawn by adding the first point to the end of each line by hand, with `derive((d) => [...d, d[0]])`.

![Wanted](radar2--outside-again.png)

```js
layer([
  chart(scores, { coord: Coord.clock() })
    .flow(
      group({ by: "car" }),
      spread({
        by: "attribute", // cyclic
        dir: "theta",
        spacing: Spacing.pitch(fr(1), { at: "middle" }),
      })
    )
    .mark(circle({ r: 3.5, y: "score" }).name("points")),
  chart(selectAll("points"))
    .flow(group({ by: "car" }))
    .mark(line({ stroke: "car", curve: Curve.linear() })),
]);
```

```python
layer([
    chart(scores, coord=Coord.clock())
    .flow(
        group(by="car"),
        spread(
            by="attribute",  # cyclic
            dir="theta",
            spacing=Spacing.pitch(fr(1), at="middle"),
        ),
    )
    .mark(circle(r=3.5, y="score").name("points")),
    chart(select_all("points"))
    .flow(group(by="car"))
    .mark(line(stroke="car", curve=Curve.linear())),
])
```

The type is not lost. I checked: the line outside still knows that every point it reads comes from a loop. What fails is the second half of the test. The line asks whether <em>its own</em> axis is a full turn, and outside polar its axis is a plain x.

So the answer belongs to the points and not to the line. The spread that placed them already works out whether its last item is next to its first: the key is cyclic, and it was laid around a full circle. It should record that once. The gap reads it, and so does any line through the points, wherever that line is drawn. The same points laid out flat, or on part of a circle, record that the ends are apart, and the line stays open. Names spaced evenly with `Spacing.around` stay open too.

## 5. Which existing examples would move

| Example                                                                           | What to write to keep today’s picture                                                                                |
| --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| Circos: sectors, rings and the full plot (3)                                      | `Spacing.around(0.02)`                                                                                               |
| Labels around a clock (3)                                                         | `Spacing.around(0.1)`                                                                                                |
| Polar ribbon chart, and its copies in the charts tutorial and on the landing page | nothing. I would let it move: the lakes have a first and a last. It changes little, because its gap is already wide. |
| Rose charts with no gap over plain names: the vintage rose and three small tests  | type months cyclic, or `Spacing.around(0)` for the tests                                                             |
| Wind rose, pies, Nightingale’s rose, all trees                                    | nothing, they do not move                                                                                            |

**Polar ribbon chart today** ().

![Polar ribbon chart today](ribbon-even.png)

**With the empty place** (). Drawn with a `centralAngle` of 6/7 of a turn.

![With the empty place](ribbon-open.png)

## 6. A cycle drawn flat, past its ends

Josh is right that people do this, and in several fields it is the normal way. The reason is always the same: a peak that sits on the cut is split in two, and it cannot be read.

| Where                            | How much repeats                   | Source                                                                                                                                                                                                 |
| -------------------------------- | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Pulsar brightness over one turn  | a whole second cycle               | “For clarity the curve is shown over two cycles” ([B0540-69, figure 1](https://arxiv.org/pdf/1012.0738)). Another paper “plotted two cycles” ([B1509-58, figure 3](https://arxiv.org/pdf/1704.00460)). |
| Directions in statistics (Stata) | half a cycle at each end           | Nick Cox’s `circhistogram` adds “a pad of values (default 180°) to both extremes” ([slides, 2004](https://www.stata.com/meeting/10uk/cox.pdf))                                                         |
| World maps                       | whole copies, as many as fit       | `renderWorldCopies` in [MapLibre](https://www.maplibre.org/maplibre-gl-js/docs/examples/render-world-copies/) and [Mapbox](https://docs.mapbox.com/mapbox-gl-js/example/render-world-copies.md)        |
| Global fields on a map           | one column, only to close the seam | “The routine `add_cyclic` repeats the last data column” ([Cartopy](https://cartopy.readthedocs.io/stable/gallery/scalar_data/wrapping_global.html))                                                    |
| Sleep and activity charts        | the next day, beside each day      | a “double-plotted” actogram, for “an unbroken free run” ([Groningen textbook](https://opentextbooks.rug.nl/circadianbiology/chapter/chapter-2-investigation-what-is-your-question/))                   |

The last one looks the same and is not. An actogram’s right half is <em>the next real day</em>, and not a copy of the same one, so it is two days of time in each row. It belongs with time partitions and is left out here.

I did not find a convention for marking the repeat. The sources above state it in the caption or show it only through the axis labels. I also looked for climate charts that repeat some months and did not find a source I can quote, though the months example below is the same idea.

Tools mostly leave it to the author, who copies rows. The best model is R’s [ggperiodic](https://www.stats.bris.ac.uk/R/web/packages/ggperiodic/vignettes/wraping-around-ggplot2.html). The data says its period once, with `periodic(x = c(0, 360))`, and the chart then asks for a range, as in `ggplot(Z, x = c(0, 360) * 3)` for three copies. That is a type and an axis range, and GoFish has both.

## 7. How to write it in GoFish

The axis asks for more than one cycle. A column with `Trait.cyclic()` then fills it, because 450° is a real place on a loop: it is 90°. No new word is needed for numbers.

**Today** (empty ends). The wider range is accepted, and the ends stay empty.

![Today](domain-today.png)

```js
chart(speeds, {
  scales: { "°": { domain: [-90, 450] } },
}).mark(line({ x: "from", y: "speed" }));
```

```python
chart(
    speeds,
    scales={"°": {"domain": [-90, 450]}},
).mark(line(x="from", y="speed"))
```

**Proposed** (same code). The low and the peak are both whole. Drawn by copying rows, so it stops at the last copied row. The real one would run to the edges of the axis, and its labels would read 270, 0, 90 and so on.

![Proposed](flat-past.png)

```js
chart(speeds, {
  scales: { "°": { domain: [-90, 450] } },
}).mark(line({ x: "from", y: "speed" }));
```

```python
chart(
    speeds,
    scales={"°": {"domain": [-90, 450]}},
).mark(line(x="from", y="speed"))
```

Levels have no numbers to run past, so they need one word. `Domain.repeat` counts in levels here, and in the unit for numbers, so `Domain.repeat({ before: 90, after: 90 })` is the same as the range above.

**One year** (winter is split). The rainy season is cut in half by the edge of the axis.

![One year](months-one.png)

```js
chart(rain)
  .flow(spread({ by: "month", dir: "x" }))
  .mark(rect({ h: "rain" }));
```

```python
chart(rain).flow(
    spread(by="month", dir="x")
).mark(rect(h="rain"))
```

**Three more months at each end** (proposed). Drawn by copying rows. The pale color is written by hand.

![Three more months at each end](months-past.png)

```js
chart(rain, {
  scales: {
    month: {
      domain: Domain.repeat({ before: 3, after: 3 }),
    },
  },
})
  .flow(spread({ by: "month", dir: "x" }))
  .mark(rect({ h: "rain" }));
```

```python
chart(
    rain,
    scales={
        "month": {"domain": Domain.repeat(before=3, after=3)},
    },
).flow(
    spread(by="month", dir="x")
).mark(rect(h="rain"))
```

## 8. Why repeats do not get counted twice

The repeat is made when the chart is drawn, and not in the data. One mark is drawn at two places. Totals, averages, stacks, percentages, the color scale and `selectAll` all see it once. Copying rows gets this wrong: the year above has 734 mm of rain, and the same rows with six months copied add up to 1,326 mm.

- A line or a ribbon goes on through the seam and is cut at the edges of the axis. That would also settle [#1427](https://github.com/gofish-graphics/gofish-graphics/issues/1427), how a wind line that crosses north is drawn on a straight axis.
- A mark and its copy are one mark to the reader too, so hovering one highlights both.
- Repeats keep their full color by default, as in the sources. The axis labels say what repeats. A chart that wants them pale can shade them itself.
- A column with no cycle keeps its empty ends, as today. Asking for a repeat of one is an error, and so is a repeat on a full circle, where the copies would lie on top of each other.

## 9. What is open

One question changes what people see by default. The rest follows from it.

**What should plain names do on a full circle?** (1) Leave one empty place, like any key that is not cyclic (recommended). One rule, and it is the one the lines use. (2) Space evenly, and leave the empty place only for ordered keys. Names have no first or last, so an even circle says nothing false, but untyped names in a meaningful order would look like a loop again.

**Names spaced evenly** ().

![Names spaced evenly](circos-even.png)

**Names with an empty place** ().

![Names with an empty place](circos-open.png)
