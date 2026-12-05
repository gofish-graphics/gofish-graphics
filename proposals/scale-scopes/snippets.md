# Code blocks for the scale scopes proposal

Each block is named by the comment above it. `page.html` places a block with `{{code:name}}`, and `build.py` builds `index.html` and `proposal.md` from the two. `build.py` formats every `js` block with prettier and every `python` block with black before it places it. Other languages are used as written.

<!-- prettier-ignore-start -->

<!-- id: today-shared -->

```js
// Today, on the prototype branch: one size scale
// for every lake (the default).
chart(hauls, { w: 360, h: 360 })
  .flow(pack({ by: "lake", spacing: 3 }), circleLake, pack({ by: "species", spacing: 2 }), circleSpecies, pack({ spacing: 1 }))
  .mark(circle({ r: "r", fill: "species" }));
```

<!-- id: today-independent -->

```js
// The stand-in option on this branch: each lake
// a scale of its own.
chart(hauls, { w: 360, h: 360 })
  .flow(pack({ by: "lake", spacing: 3, scales: "independent" }), circleLake, pack({ by: "species", spacing: 2 }), circleSpecies, pack({ spacing: 1 }))
  .mark(circle({ r: "r", fill: "species" }));
```

<!-- id: today-row -->

```js
// The row of lakes. Lake B's counts are 20 times larger.
chart(unevenCatch, { w: 640, h: 150 })
  .flow(spread({ by: "lake", dir: "x", spacing: 12, scales }), pack({ spacing: 2 }))
  .mark(circle({ r: "r", fill: "species" }));
```

<!-- id: today-frame-optout -->

```js
// The only opt-out on main: a frame with an identity
// coordinate transform starts a new space, so its
// content keys its domains apart (#1129, question 1).
frame({ coord: Coord.linear() }, [panel]);
```

<!-- id: a-default -->

```js
// What an omitted option means. Every nested chart
// shares with the chart around it.
chart({ scales: "shared" });
```

<!-- id: a-default-py -->

```python
chart(scales="shared")
```

<!-- id: a-lakes -->

```js
// Each lake is a chart that owns its size scale.
const lake = chart({ scales: { r: "independent" } })
  .flow(circleLake, pack({ by: "species", spacing: 2 }), circleSpecies, pack({ spacing: 1 }))
  .mark(circle({ r: "r", fill: "species" }));

chart(hauls, { w: 360, h: 360 }).flow(pack({ by: "lake", spacing: 3 })).mark(lake);
```

<!-- id: a-lakes-py -->

```python
lake = (
    chart(scales={"r": "independent"})
    .flow(circle_lake, pack(by="species", spacing=2), circle_species, pack(spacing=1))
    .mark(circle(r="r", fill="species"))
)
chart(hauls, w=360, h=360).flow(pack(by="lake", spacing=3)).mark(lake)
```

<!-- id: a-row -->

```js
chart(unevenCatch, { w: 640, h: 150 })
  .flow(spread({ by: "lake", dir: "x", spacing: 12 }))
  .mark(chart({ scales: "independent" }).flow(pack({ spacing: 2 })).mark(circle({ r: "r", fill: "species" })));
```

<!-- id: a-bars-shared -->

```js
// Shared, the default. Every panel's rain is one
// unit, so one domain.
chart(rain, { w: 520, h: 160 })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(chart().flow(spread({ by: "quarter", dir: "x" })).mark(rect({ h: "rain" })));
```

<!-- id: a-bars-independent -->

```js
chart(rain, { w: 520, h: 160 })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(chart({ scales: { rain: "independent" } }).flow(spread({ by: "quarter", dir: "x" })).mark(rect({ h: "rain" })));
```

<!-- id: a-bars-independent-py -->

```python
chart(rain, w=520, h=160).flow(spread(by="station", dir="x", spacing=40)).mark(
    chart(scales={"rain": "independent"})
    .flow(spread(by="quarter", dir="x"))
    .mark(rect(h="rain"))
)
```

<!-- id: a-colors -->

```js
chart(readings)
  .flow(spread({ by: "panel", dir: "x", spacing: 40 }))
  .mark(chart({ scales: { temp: "independent" } }).flow(spread({ by: "cell", dir: "x" })).mark(rect({ w: 32, h: 32, fill: "temp" })));
```

<!-- id: a-inset -->

```js
// One panel of three owns its x scale, a zoomed
// inset beside two panels that compare.
spread({ dir: "x", spacing: 24 }, [
  chart(before).flow(scatter({ x: "t", y: "v" })).mark(circle()),
  chart(detail, { scales: { t: "independent" } }).flow(scatter({ x: "t", y: "v" })).mark(circle()),
  chart(after).flow(scatter({ x: "t", y: "v" })).mark(circle()),
]);
```

<!-- id: b-lakes -->

```js
chart(hauls, { w: 360, h: 360 })
  .flow(pack({ by: "lake", spacing: 3, scales: { r: "independent" } }), circleLake, pack({ by: "species", spacing: 2 }), circleSpecies, pack({ spacing: 1 }))
  .mark(circle({ r: "r", fill: "species" }));
```

<!-- id: b-lakes-py -->

```python
chart(hauls, w=360, h=360).flow(
    pack(by="lake", spacing=3, scales={"r": "independent"}),
    circle_lake,
    pack(by="species", spacing=2),
    circle_species,
    pack(spacing=1),
).mark(circle(r="r", fill="species"))
```

<!-- id: b-bars -->

```js
chart(rain, { w: 520, h: 160 })
  .flow(spread({ by: "station", dir: "x", spacing: 40, scales: { rain: "independent" } }), spread({ by: "quarter", dir: "x" }))
  .mark(rect({ h: "rain" }));
```

<!-- id: b-default -->

```js
// What an omitted option means, on every operator
// that has children.
spread({ by: "station", dir: "x", scales: "shared" });
```

<!-- id: c-values -->

```js
// One scale value per station, made in the mark
// function, so each panel has its own.
chart(rain, { w: 520, h: 160 })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark((d) => {
    const y = Scale.linear();
    return chart(d).flow(spread({ by: "quarter", dir: "x" })).mark(rect({ h: field("rain").scale(y) }));
  });
```

<!-- id: c-default -->

```js
// What an omitted scale means, the one scale of
// the unit in this render.
rect({ h: field("rain").scale(Scale.of("rain")) });
```

<!-- id: c-cross -->

```js
// Two renders on one page that share a y scale,
// the one case only values reach.
const y = Scale.linear();
chart(north).flow(spread({ by: "month", dir: "x" })).mark(rect({ h: field("rain").scale(y) })).render(left);
chart(south).flow(spread({ by: "month", dir: "x" })).mark(rect({ h: field("rain").scale(y) })).render(right);
```

<!-- id: c-values-py -->

```python
def panel(d):
    y = Scale.linear()
    return chart(d).flow(spread(by="quarter", dir="x")).mark(rect(h=field("rain").scale(y)))


chart(rain, w=520, h=160).flow(spread(by="station", dir="x", spacing=40)).mark(panel)
```

<!-- id: d-bars -->

```js
// Declared once at the top, one rain scale per
// station, wherever its rows are drawn.
chart(rain, { w: 520, h: 160, scales: { rain: { per: "station" } } })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }), spread({ by: "quarter", dir: "x" }))
  .mark(rect({ h: "rain" }));
```

<!-- id: d-bars-py -->

```python
chart(rain, w=520, h=160, scales={"rain": {"per": "station"}}).flow(
    spread(by="station", dir="x", spacing=40), spread(by="quarter", dir="x")
).mark(rect(h="rain"))
```

<!-- id: d-lakes -->

```js
chart(hauls, { w: 360, h: 360, scales: { r: { per: "lake" } } })
  .flow(pack({ by: "lake", spacing: 3 }), circleLake, pack({ by: "species", spacing: 2 }), circleSpecies, pack({ spacing: 1 }))
  .mark(circle({ r: "r", fill: "species" }));
```

<!-- id: d-default -->

```js
// What an omitted option means, one scale per
// unit, split by nothing.
chart(rain, { scales: { rain: { per: [] } } });
```

<!-- id: hard-a -->

```js
// A. The layout must group by city first, so that
// the chart for a city is a subtree.
chart(population)
  .flow(spread({ by: "city", dir: "x", spacing: 40 }))
  .mark(chart({ scales: { people: "independent" } }).flow(spread({ by: "year", dir: "y" })).mark(rect({ w: "people", h: 30 })));
```

<!-- id: hard-d -->

```js
// D. The layout groups by year, and the scale
// still groups by city.
chart(population, { scales: { people: { per: "city" } } })
  .flow(spread({ by: "year", dir: "y", spacing: 40 }), spread({ by: "city", dir: "x", spacing: 40 }))
  .mark(rect({ w: "people", h: 30 }));
```

<!-- id: p-typst -->

```typ
// to the end of the file
#set text(size: 11pt)
#block[
  // to the end of this block only
  #set text(size: 9pt)
  #context text.size  // 9pt here
]
```

<!-- id: p-typst-counter -->

```typ
#let fig = counter("fig")
#fig.step()
// the value at the end of the document
#context fig.final()
```

<!-- id: p-react -->

```jsx
<ThemeContext value="dark">
  <ThemeContext value="light">
    <Footer /> {/* useContext(ThemeContext) is "light" */}
  </ThemeContext>
</ThemeContext>
```

<!-- id: p-solid -->

```jsx
const Theme = createContext("dark");
<Theme.Provider value="light">
  <Footer /> {/* useContext(Theme) is "light" */}
</Theme.Provider>
```

<!-- id: p-swiftui -->

```swift
// down
VStack { Footer() }
  .environment(\.colorScheme, .light)
// up, combined by WidthKey.reduce
Text("x")
  .preference(key: WidthKey.self, value: 40)
```

<!-- id: p-flutter -->

```dart
Theme(
  data: ThemeData(brightness: Brightness.light),
  // Theme.of(context) below is light
  child: Footer(),
)
```

<!-- id: p-compose -->

```kotlin
CompositionLocalProvider(
  LocalContentColor provides Color.Red
) {
  Footer()  // LocalContentColor.current is red
}
```

<!-- id: p-css-vars -->

```css
.chart  { --accent: navy; }
.inset  { --accent: crimson; }   /* this subtree only */
.bar    { fill: var(--accent); }
```

<!-- id: p-css-scope -->

```css
/* panels, but not inside an inset */
@scope (.panel) to (.inset) {
  .bar { fill: navy; }
}
.panel { container-type: inline-size; }
@container (width < 200px) {
  .label { display: none; }
}
```

<!-- id: p-css-counter -->

```css
/* each list starts a new counter */
ol { counter-reset: item; }
li::before {
  counter-increment: item;
  content: counters(item, ".") " ";
}
```

<!-- id: p-ggplot -->

```r
ggplot(rain, aes(quarter, rain)) + geom_col() +
  facet_wrap(~station, scales = "free_y")
```

<!-- id: p-vegalite -->

```json
{
  "facet": { "column": { "field": "station" } },
  "spec": {
    "mark": "bar",
    "encoding": {
      "x": { "field": "quarter" },
      "y": { "field": "rain" }
    }
  },
  "resolve": { "scale": { "y": "independent" } }
}
```

<!-- id: p-plot -->

```js
Plot.barY(rain, { fx: "station", x: "quarter", y: "rain" }).plot();
```

<!-- id: p-d3 -->

```js
const y = d3.scaleLinear().domain([0, d3.max(rows, (d) => d.rain)]).range([h, 0]);
panels.forEach((p) => p.selectAll("rect").attr("y", (d) => y(d.rain)));
```

<!-- id: p-plotly -->

```python
fig = make_subplots(rows=1, cols=3)
# panel 3 shares panel 1's y, panel 2 does not
fig.update_layout(yaxis3=dict(matches="y"))
```

<!-- id: p-matplotlib -->

```python
fig, axes = plt.subplots(2, 3, sharey="row")
# any two axes can be joined after the fact
axes[0, 0].sharey(axes[1, 2])
```

<!-- id: p-reader -->

```haskell
panel :: Reader Scale Picture
-- the subtree reads ownScale
local (const ownScale) panel
-- a Writer combines what the children
-- report: domain = mconcat childDomains
```

<!-- id: p-attr -->

```text
-- synthesized, up
Chart.domain = union of Panel.domain
-- inherited, down
Panel.scale  = Chart.scale
-- when the panel owns its scale
Panel.scale  = fit(Panel.domain, Panel.size)
```

<!-- id: gb-data -->

```js
// Four groups, keys a to d. South has no c, and West has only b and c.
const sales = [
  { group: "North", key: "a", value: 5 }, { group: "North", key: "b", value: 8 },
  { group: "North", key: "c", value: 6 }, { group: "North", key: "d", value: 3 },
  { group: "South", key: "a", value: 7 }, { group: "South", key: "b", value: 4 },
  { group: "South", key: "d", value: 6 },
  { group: "East", key: "a", value: 3 }, { group: "East", key: "b", value: 6 },
  { group: "East", key: "c", value: 9 }, { group: "East", key: "d", value: 5 },
  { group: "West", key: "b", value: 7 }, { group: "West", key: "c", value: 4 },
];
```

<!-- id: gb-today -->

```js
// Today. Picture 2a.
chart(sales, { w: 420, h: 220, color: Color.palette("tableau10") })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }), spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: gb-filled -->

```js
// Today, picture 1: fill in a 0 for every missing key in the data.
const filled = groups.flatMap((group) =>
  keys.map((key) => sales.find((r) => r.group === group && r.key === key) ?? { group, key, value: 0 })
);
chart(filled, { w: 420, h: 220, color: Color.palette("tableau10") })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }), spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: gb-fixed-group -->

```js
// Today, picture 2b: a literal width on the inner spread.
chart(sales, { w: 420, h: 220, color: Color.palette("tableau10") })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }), spread({ by: "key", dir: "x", spacing: 0, w: 80 }))
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: gb-declared -->

```js
// Declared levels reorder the keys a group has. They add no slot.
chart(sales, { w: 420, h: 220, schema: { key: Unit({ domain: Domain.discrete(["a", "b", "c", "d"]) }) } })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }), spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: gb-standin -->

```js
// The prototype's stand-in on the outer spread throws:
// "layer: axis 1 has a continuous type but no size claim."
spread({ by: "group", dir: "x", spacing: 24, scales: "independent" });
```

<!-- id: gb-a-1 -->

```js
// Picture 1, under every approach. Nothing written: the key's
// levels are on its type, so every group has a slot for each.
chart(sales, { w: 420, h: 220 })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }))
  .mark(chart().flow(spread({ by: "key", dir: "x", spacing: 0 })).mark(rect({ h: "value", fill: "key" })));
```

<!-- id: gb-a-2a -->

```js
// Picture 2a, under every approach. The inner split drops
// the levels its rows lack. No scales entry, so the fill
// keeps one color per key.
chart(sales, { w: 420, h: 220 })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: field("key").dropEmpty(), dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: gb-a-2b -->

```js
// Picture 2b, under every approach. The keys as in 2a, and a
// size on the group, so it fits its own band width.
spread({ by: field("key").dropEmpty(), dir: "x", spacing: 0, w: 80 });
```

<!-- id: gb-fix-kind -->

```js
// Fork 1. A unit has a position scale and a color scale,
// and the option can name one of them under the unit.
chart({ scales: { key: { position: "independent" } } })
  .flow(spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: gb-fix-levels -->

```js
// Fork 2. A palette maps a level to a color by the level,
// not by its place in a scope's domain. Declared levels fix
// that place for every scope, so a group that owns "key"
// still colors b as b. It still draws a legend of its own.
chart(sales, { schema: { key: Unit({ domain: Domain.discrete(["a", "b", "c", "d"]) }) } })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }))
  .mark(chart({ scales: { key: "independent" } }).flow(spread({ by: "key", dir: "x", spacing: 0 })).mark(rect({ h: "value", fill: "key" })));
```

<!-- id: gb-b -->

```js
// B, picture 2a. The same failure as A: the option names
// the unit, and fill reads the same unit.
chart(sales, { w: 420, h: 220 })
  .flow(spread({ by: "group", dir: "x", spacing: 24, scales: { key: "independent" } }), spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: gb-c -->

```js
// C. A band scale is a value. One value for every group is
// picture 1.
const slots = Scale.band();
spread({ by: "key", dir: "x", spacing: 0, scale: slots });
// A value made in the mark function, one per group, is
// picture 2a. fill never reads it, so color stays shared.
chart(sales, { w: 420, h: 220 })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }))
  .mark((d) => chart(d).flow(spread({ by: "key", dir: "x", spacing: 0, scale: Scale.band() })).mark(rect({ h: "value", fill: "key" })));
```

<!-- id: gb-d -->

```js
// D, picture 2a. The same failure as A: per names the unit.
chart(sales, { w: 420, h: 220, scales: { key: { per: "group" } } })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }), spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: p-dodge -->

```r
ggplot(sales, aes(group, value, fill = key)) +
  geom_col(position = position_dodge2(preserve = "single"))
```

<!-- id: p-facet-grid -->

```r
ggplot(sales, aes(key, value, fill = key)) + geom_col() +
  facet_grid(cols = vars(group), scales = "free_x", space = "free_x")
```

<!-- id: p-vl-offset -->

```json
{
  "mark": "bar",
  "encoding": {
    "x": { "field": "group" },
    "xOffset": { "field": "key" },
    "y": { "field": "value", "type": "quantitative" },
    "color": { "field": "key" }
  }
}
```

<!-- id: p-plot-fx -->

```js
Plot.barY(sales, { fx: "group", x: "key", y: "value", fill: "key" }).plot();
```

<!-- id: p-plotly-group -->

```python
fig = px.bar(sales, x="group", y="value", color="key", barmode="group")
```

<!-- id: rng-data -->

```js
// Rain by quarter at three stations. Station C has no Q1.
const panel = (s, opts) =>
  chart(at(s), { w: 120, h: 140, ...opts })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "quarter" }));
```

<!-- id: rng-a -->

```js
// (a) Panel C states a different palette for "quarter".
spread({ dir: "x", spacing: 40 }, [
  panel("A", { color: Color.palette("tableau10") }),
  panel("B", { color: Color.palette("tableau10") }),
  panel("C", { color: Color.palette(["#222", "#555", "#888", "#bbb"]) }),
]);
```

<!-- id: rng-b -->

```js
// (b) Every panel restates the same palette. C comes first.
spread({ dir: "x", spacing: 40 }, [
  panel("C", { color: Color.palette("tableau10") }),
  panel("A", { color: Color.palette("tableau10") }),
  panel("B", { color: Color.palette("tableau10") }),
]);
```

<!-- id: rng-b-once -->

```js
// (b) The palette stated once, on the chart around the panels.
chart(rain, { color: Color.palette("tableau10") })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(chart().flow(spread({ by: "quarter", dir: "x", spacing: 2 })).mark(rect({ h: "rain", fill: "quarter" })));
```

<!-- id: rng-c -->

```js
// (c) A small inset states radii of 2 to 10 px for "count".
// Size.range is a placeholder: the size family is open (#1324).
spread({ dir: "x", spacing: 40 }, [
  chart(lakeA).flow(scatter({ by: "id", x: "x" })).mark(circle({ area: "count" })),
  chart(lakeB).flow(scatter({ by: "id", x: "x" })).mark(circle({ area: "count" })),
  chart(inset, { size: { count: Size.range(2, 10) } }).flow(scatter({ by: "id", x: "x" })).mark(circle({ area: "count" })),
]);
```

<!-- id: rng-d -->

```js
// (d) Panel C states a smaller height. Today this is a node
// with a size of its own, so it solves its own σ.
spread({ dir: "x", spacing: 40, alignment: "end" }, [
  panel("A", { color: Color.palette("tableau10") }),
  panel("B", { color: Color.palette("tableau10") }),
  panel("C", { color: Color.palette("tableau10"), h: 60 }),
]);
```

<!-- id: rng-e -->

```js
// (e) A default at the top, overridden in one panel.
chart(rain, { color: Color.palette("tableau10") })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark((d) =>
    chart(d, d[0].station === "C" ? { color: Color.palette(["#222", "#555", "#888", "#bbb"]) } : {})
      .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
      .mark(rect({ h: "rain", fill: "quarter" }))
  );
```

<!-- id: rng-e-typst -->

```typ
#set text(fill: blue)
#block[
  #set text(fill: blue)  // restated: nothing changes
  #set text(fill: gray)  // overridden: this block only
]
```

<!-- id: rng-e-css -->

```css
.chart { --bar: steelblue; }
.panel { --bar: steelblue; }  /* restated: no change */
.panel.c { --bar: gray; }     /* overridden: this subtree */
```

<!-- id: rng-rec -->

```js
// The decided rule. A stated palette or size
// sets the fit for the chart's subtree, over the domain of
// the scope around it. Owning the domain is written in scales.
chart(at("C"), { color: Color.palette(["#222", "#555", "#888", "#bbb"]) }); // fit only
chart(at("C"), { scales: { quarter: "independent" } }); // domain and fit
```

<!-- id: rng2-data -->

```js
// Round 5. The same panels, with the quarters declared on the
// column's type in the form on main today. Station C still has
// no Q1 row.
const Quarter = Unit({
  domain: Domain.discrete(["Q1", "Q2", "Q3", "Q4"]),
});
const panel = (s, opts) =>
  chart(at(s), { w: 120, h: 140, schema: { quarter: Quarter }, ...opts })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "quarter" }));
```

<!-- id: rng2-a -->

```js
// (a) with the quarters declared. Panel C states a grey palette.
spread({ dir: "x", spacing: 40 }, [
  panel("A", { color: Color.palette("tableau10") }),
  panel("B", { color: Color.palette("tableau10") }),
  panel("C", { color: Color.palette(["#222", "#555", "#888", "#bbb"]) }),
]);
```

<!-- id: rng2-b -->

```js
// (b) with the quarters declared. Every panel restates the same
// palette, and C comes first.
spread({ dir: "x", spacing: 40 }, [
  panel("C", { color: Color.palette("tableau10") }),
  panel("A", { color: Color.palette("tableau10") }),
  panel("B", { color: Color.palette("tableau10") }),
]);
```

<!-- id: rng2-b-standin -->

```js
// A stand-in for the fit-only picture, drawn today. One chart
// and one palette, with C's Q1 written as a row of 0, so C has
// the empty Q1 slot that the decided gaps would give it.
chart([{ station: "C", quarter: "Q1", rain: 0 }, ...at("C"), ...at("A"), ...at("B")], {
  w: 440,
  h: 140,
  color: Color.palette("tableau10"),
  schema: { quarter: Quarter },
})
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(chart().flow(spread({ by: "quarter", dir: "x", spacing: 2 })).mark(rect({ h: "rain", fill: "quarter" })));
```

<!-- id: rng2-e -->

```js
// (e) with the quarters declared. A palette at the top, and
// greys in C's chart.
chart(rain, {
  w: 440,
  h: 140,
  color: Color.palette("tableau10"),
  schema: { quarter: Quarter },
})
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark((d) =>
    chart(d, d[0].station === "C" ? { color: Color.palette(["#222", "#555", "#888", "#bbb"]) } : {})
      .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
      .mark(rect({ h: "rain", fill: "quarter" }))
  );
```

<!-- id: rng2-f-once -->

```js
// (f) A continuous color. Each bar is filled by its rain, a
// number. The gradient is stated once, at the top.
const blues = Color.gradient(["#deebf7", "#08519c"]);
chart(rain, { w: 440, h: 140, color: blues })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(chart().flow(spread({ by: "quarter", dir: "x", spacing: 2 })).mark(rect({ h: "rain", fill: "rain" })));
```

<!-- id: rng2-f-override -->

```js
// (f) Panel C states a grey gradient.
const greys = Color.gradient(["#eeeeee", "#222222"]);
chart(rain, { w: 440, h: 140, color: blues })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark((d) =>
    chart(d, d[0].station === "C" ? { color: greys } : {})
      .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
      .mark(rect({ h: "rain", fill: "rain" }))
  );
```

<!-- id: rng2-f-restated -->

```js
// (f) Every panel restates the same gradient, and C comes first.
const panelG = (s) =>
  chart(at(s), { w: 120, h: 140, color: blues })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "rain" }));
spread({ dir: "x", spacing: 40 }, [panelG("C"), panelG("A"), panelG("B")]);
```

<!-- id: rng2-f-scales -->

```js
// Under the fit-only rule, C takes its own extent only when it
// says so (proposed). The keys of scales are units, and rain is
// both the height and the fill here, so this frees C's y too.
chart(d, {
  color: greys,
  scales: { rain: "independent" },
});
```

<!-- id: dt-binned -->

```js
// Today. The key is the same column as a number, 0 to 3, binned.
// A binned key's cells come from the column's type, so every
// group has every cell, and the empty ones leave gaps.
chart(salesN, { w: 420, h: 220, color: Color.palette("tableau10") })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: field("k").bin(Binning.step(1)), dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: dt-stacked -->

```js
// Today. The value column runs from 3 to 9. The y domain is
// 0 to 24, around the tallest stack, which no column holds.
chart(sales, { w: 300, h: 220, color: Color.palette("tableau10") })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }), stack({ by: "key", dir: "y" }))
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: dt-pct-bars -->

```js
// Today. Bars: the y domain is 0 to 55, because a bar is a
// length from 0.
chart(approval, { w: 260, h: 160 })
  .flow(spread({ by: "month", dir: "x", spacing: 6 }))
  .mark(rect({ h: "pct" }));
```

<!-- id: dt-pct-dots -->

```js
// Today. Dots: the same column, and the y domain is 41 to 55.
chart(approval, { w: 260, h: 160 })
  .flow(scatter({ by: "month", x: "month", y: "pct" }))
  .mark(circle({ r: 4 }));
```

<!-- id: dt-pct-declared -->

```js
// Proposed in the type system, not built: Domain.continuous.
// A percent runs from 0 to 100, whatever the data covers.
const Percent = Unit({ domain: Domain.continuous(0, 100) });
chart(approval, { w: 260, h: 160, schema: { pct: Percent } })
  .flow(spread({ by: "month", dir: "x", spacing: 6 }))
  .mark(rect({ h: "pct" }));
```

<!-- id: dt-t1 -->

```js
// T1. The key is a unit with a domain, the form on main today.
// Every group's split lists every level, so a missing key
// leaves a gap. The fill colors each level by its place in the
// list, so b has one color everywhere. No scales entry.
const Key = Unit({ domain: Domain.discrete(["a", "b", "c", "d"]) });
chart(sales, { w: 420, h: 220, schema: { key: Key } })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }), spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: dt-t1-typed -->

```js
// T1 in the type system proposal's form. The names typed,
// keys and values are not signed off.
const typedSales = typed(sales, {
  keys: { group: {}, key: Key },
  values: { value: {} },
});
chart(typedSales, { w: 420, h: 220 })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }), spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: dt-t1-dense -->

```js
// T1, dense groups. The split drops the levels its own rows
// lack. Only this spread's list narrows. fill still reads the
// column's type, so b keeps one color everywhere.
chart(sales, { w: 420, h: 220, schema: { key: Key } })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: field("key").dropEmpty(), dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: dt-t1-dense-py -->

```python
chart(sales, w=420, h=220, schema={"key": Key}).flow(
    spread(by="group", dir="x", spacing=24),
    spread(by=field("key").drop_empty(), dir="x", spacing=0),
).mark(rect(h="value", fill="key"))
```

<!-- id: dt-t1-dense-2b -->

```js
// T1, dense groups of one width. The same, plus a size on the
// inner spread, which owns its fit as a sized node does today.
spread({ by: field("key").dropEmpty(), dir: "x", spacing: 0, w: 80 });
```

<!-- id: dt-t2 -->

```js
// T2. No declared levels. The key's levels are inferred where
// the data is typed, every value in first-seen order, as a
// number column's domain is inferred today. The plain spec
// draws gaps, and dense groups are the same dropEmpty().
chart(sales, { w: 420, h: 220 })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }), spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: dt-filter -->

```js
// A filter keeps the column's type, so a level it removes
// keeps its slot, as an empty bin does today. dropEmpty(), or
// a derive that types the rows again, removes the slot.
chart(sales)
  .flow(
    filter((d) => d.key !== "c"),
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

<!-- id: dt-wall -->

```js
// The wall. Each chart types its own rows, so C's inferred
// levels are Q2 to Q4 and A's are Q1 to Q4. A continuous unit
// joins across the two in the keyed domain table. A list of
// levels made at the split would not.
spread({ dir: "x", spacing: 40 }, [
  chart(at("A")).flow(spread({ by: "quarter", dir: "x" })).mark(rect({ h: "rain", fill: "quarter" })),
  chart(at("C")).flow(spread({ by: "quarter", dir: "x" })).mark(rect({ h: "rain", fill: "quarter" })),
]);
```

<!-- id: dt-rain-declared -->

```js
// A declared domain on rain (not built), and one panel's own
// extent. The type says what rain can be. scales says that
// these panels show only the extent of the rows under each.
const Rain = Unit({ domain: Domain.continuous(0, 120) });
chart(rain, { w: 520, h: 160, schema: { rain: Rain } })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(
    chart({ scales: { rain: "independent" } })
      .flow(spread({ by: "quarter", dir: "x" }))
      .mark(rect({ h: "rain" }))
  );
```

<!-- id: dt-own-legend -->

```js
// Where a scales entry on a key still has a job: a pie per
// region of that region's own top products, each with its own
// legend from the start of the palette. Position and color
// both narrow, so the unit rule needs no fork.
chart(top5)
  .flow(spread({ by: "region", dir: "x", spacing: 40 }))
  .mark(
    chart({ coord: Coord.clock(), scales: { product: "independent" } })
      .flow(stack({ by: "product", dir: "x" }))
      .mark(rect({ w: "sales", fill: "product" }))
  );
```

<!-- id: rng-e-today -->

```js
// (e) Today. The story RangeOverride renders this.
chart(rain, { w: 440, h: 140, color: Color.palette("tableau10") })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark((d) =>
    chart(d, d[0].station === "C" ? { color: Color.palette(["#222", "#555", "#888", "#bbb"]) } : {})
      .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
      .mark(rect({ h: "rain", fill: "quarter" }))
  );
```

<!-- id: ek-desugar -->

```js
// The gaps default written by hand in today's API. Every group
// gets a row for every key, and a missing key's row is a
// placeholder. orEmpty calls the mark with a group's real rows,
// and calls `empty` for a group with none. The story file
// ScaleScopes.stories.tsx has this code.
const full = GROUPS.flatMap((group) =>
  KEYS.map(
    (key) =>
      sales.find((r) => r.group === group && r.key === key) ??
      { group, key, value: 0, empty: true }
  )
);
const orEmpty = (mark, empty) => (rows, ...rest) => {
  const real = rows.filter((r) => !r.empty);
  return (real.length ? mark : empty)(real, ...rest);
};
```

<!-- id: ek-candidates -->

```js
// The three candidates for EMPTY in every case below.
// E1. blank() with no size. Its w and h default to 0.
blank();
// E2. The author's mark over no rows. EMPTY is the same mark,
// so the empty group calls it with [].
rect({ h: "value", fill: "key" });
// E3. blank() with an explicit size.
blank({ w: 20 });
```

<!-- id: ek-i -->

```js
// (i) Bars that fill their slot, the equal case.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(orEmpty(rect({ h: "value", fill: "key" }), EMPTY));
```

<!-- id: ek-ii -->

```js
// (ii) Bars with a pixel width.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(orEmpty(rect({ w: 20, h: "value", fill: "key" }), EMPTY));
```

<!-- id: ek-iii -->

```js
// (iii) Bars with a width from the data, as in a marimekko.
// n is 2, 5, 3 and 1 for a to d. A missing key has no n.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(orEmpty(rect({ w: "n", h: "value", fill: "key" }), EMPTY));
```

<!-- id: ek-iv-text -->

```js
// (iv) Text labels of different lengths: apple, fig, banana
// and kiwi for a to d.
chart(full, { w: 560, h: 40, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 4 })
  )
  .mark(orEmpty(text({ text: "label", fill: "key" }), EMPTY));
```

<!-- id: ek-iv-field -->

```js
// (iv) E2 again, with the columns named by field(...). A string
// names a column only when the first row has it, so with no
// rows "label" is the literal text "label". field("label") with
// no rows has no value, so nothing is drawn.
const label = text({ text: field("label"), fill: field("key") });
chart(full, { w: 560, h: 40, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 4 })
  )
  .mark(orEmpty(label, label));
```

<!-- id: ek-iv-circles -->

```js
// (iv) Circles with a radius from the data.
chart(full, { w: 420, h: 60, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 2 })
  )
  .mark(orEmpty(circle({ r: "value", fill: "key" }), EMPTY));
```

<!-- id: ek-v -->

```js
// (v) The inner spread has spacing 8.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 8 })
  )
  .mark(orEmpty(rect({ h: "value", fill: "key" }), EMPTY));
```

<!-- id: ek-vi-y -->

```js
// (vi) The same in dir: "y". E3 is blank({ h: 20 }).
chart(full, { w: 300, h: 260, color })
  .flow(
    spread({ by: "group", dir: "y", spacing: 16 }),
    spread({ by: "key", dir: "y", spacing: 0 })
  )
  .mark(orEmpty(rect({ w: "value", fill: "key" }), EMPTY));
```

<!-- id: ek-vi-stack -->

```js
// (vi) Inside a stack. E3 is blank({ h: 20 }).
chart(full, { w: 300, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    stack({ by: "key", dir: "y" })
  )
  .mark(orEmpty(rect({ h: "value", fill: "key" }), EMPTY));
```

<!-- id: ek-vii -->

```js
// (vii) Main today, with no placeholder rows. The key is the
// same column as a number, 0 to 3, binned, so every group has
// every cell. Each picture below uses one of these marks.
chart(salesN, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: field("k").bin(Binning.step(1)), dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
// The others: rect({ w: 20, h: "value", fill: "key" }),
// rect({ w: "n", h: "value", fill: "key" }),
// text({ text: "label", fill: "key" }),
// circle({ r: "value", fill: "key" }), and the stack
// stack({ by: field("k").bin(Binning.step(1)), dir: "y" }).
```

<!-- id: ek-rule -->

```js
// What the author writes (proposed). The key's type lists the
// levels a to d.
chart(sales, { schema: { key: Key } })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));

// What it means for South. The inner split makes one group for
// every level, and each group calls the mark with its own rows.
// South has no c, so South's c calls the mark with [], which
// draws nothing and has the size the mark has with no data.
spread({ dir: "x", spacing: 0 }, [
  rect({ h: "value", fill: "key" })(rowsOf("South", "a")),
  rect({ h: "value", fill: "key" })(rowsOf("South", "b")),
  rect({ h: "value", fill: "key" })([]),
  rect({ h: "value", fill: "key" })(rowsOf("South", "d")),
]);
```

<!-- id: ek-override -->

```js
// Override 1. Remove the empty slot (decided).
spread({ by: field("key").dropEmpty(), dir: "x", spacing: 0 });

// Override 2. Give the empty slot its own size or its own mark.
// The mark is a function of the group's rows, and the empty
// group calls it with [].
chart(sales, { schema: { key: Key } })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark((rows) =>
    rows.length === 0
      ? blank({ w: 20 })
      : rect({ w: 20, h: "value", fill: "key" })(rows)
  );
```

<!-- id: ek-override-py -->

```python
# Override 1. Remove the empty slot (decided).
spread(by=field("key").drop_empty(), dir="x", spacing=0)

# Override 2. Give the empty slot its own size or its own mark.
chart(sales, schema={"key": Key}).flow(
    spread(by="group", dir="x", spacing=24),
    spread(by="key", dir="x", spacing=0),
).mark(
    lambda rows: blank(w=20)
    if len(rows) == 0
    else rect(w=20, h="value", fill="key")(rows)
)
```

<!-- id: ek-wall-declare -->

```js
// The wall, fix 1. Declare the levels. Each panel is its own
// chart with its own rows, and every panel's split lists the
// declared levels, so C gets an empty Q1.
const Quarter = Unit({ domain: Domain.discrete(["Q1", "Q2", "Q3", "Q4"]) });
const panel = (s) =>
  chart(at(s), { schema: { quarter: Quarter } })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "quarter" }));
spread({ dir: "x", spacing: 40 }, [panel("A"), panel("B"), panel("C")]);
```

<!-- id: ek-wall-one-chart -->

```js
// The wall, fix 2. Pass all the rows to one chart. The outer
// split hands each panel its rows with the column's type over
// all the rows, so C's levels are Q1 to Q4.
chart(rain)
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(
    chart()
      .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
      .mark(rect({ h: "rain", fill: "quarter" }))
  );
```

<!-- id: ek-decided -->

```js
// Decided. The key's levels are on its column's type, so every
// group's split lists a to d, and a missing key leaves a gap.
const Key = Unit({ domain: Domain.discrete(["a", "b", "c", "d"]) });
chart(sales, { w: 420, h: 220, schema: { key: Key } })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }), spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));

// Dense groups: the split drops the levels its rows lack.
spread({ by: field("key").dropEmpty(), dir: "x", spacing: 0 });
```

<!-- prettier-ignore-end -->
