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

<!-- prettier-ignore-end -->
