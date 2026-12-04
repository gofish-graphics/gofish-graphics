# Code blocks for the proposal

Each block is named by the comment above it. `page.html` places a block with `{{code:name}}`, and `build.py` builds `index.html` and `proposal.md` from the two. The story blocks are formatted with prettier. The other blocks are used as written in the content, so the file is kept out of prettier's reach.

<!-- prettier-ignore-start -->

<!-- id: split-callback-js -->

```js
withBounds(({ w, h }) => (w >= h ? split("x", weights, [a, b]) : split("y", weights, [a, b])));
```

<!-- id: split-callback-py -->

```python
with_bounds(lambda b: split("x", weights, [a, b_]) if b.w >= b.h else split("y", weights, [a, b_]))
```

<!-- id: split-cases-js -->

```js
cases([bounds.w.gtEq(bounds.h), split("x", weights, [a, b])]).otherwise(split("y", weights, [a, b]));
```

<!-- id: split-cases-py -->

```python
cases((bounds.w >= bounds.h, split("x", weights, [a, b]))).otherwise(split("y", weights, [a, b]))
```

<!-- id: split-firstfit-js -->

```js
firstFit([split("x", weights, [a, b]), split("y", weights, [a, b])]);
```

<!-- id: split-firstfit-py -->

```python
first_fit([split("x", weights, [a, b]), split("y", weights, [a, b])])
```

<!-- id: p-geometryreader -->

```swift
GeometryReader { proxy in
  if proxy.size.width >= 400 { HStack { a; b } } else { VStack { a; b } }
}
```

<!-- id: p-compose -->

```kotlin
BoxWithConstraints {
  if (maxWidth < 400.dp) Column { A(); B() } else Row { A(); B() }
}
```

<!-- id: p-flutter -->

```dart
LayoutBuilder(builder: (context, constraints) =>
  constraints.maxWidth >= 400 ? Row(children: [a, b]) : Column(children: [a, b]))
```

<!-- id: p-typst -->

```typ
#layout(size => if size.width >= 400pt { grid(columns: 2, a, b) } else { stack(a, b) })
```

<!-- id: p-container -->

```css
.wrap { container-type: inline-size; }
.pair { display: flex; flex-direction: column; }
@container (width >= 400px) { .pair { flex-direction: row; } }
```

<!-- id: p-echarts -->

```js
{ baseOption: {...},
  media: [{ query: { maxWidth: 500 }, option: { legend: { orient: "vertical", right: 0 } } }] }
```

<!-- id: p-highcharts -->

```js
responsive: { rules: [{ condition: { maxWidth: 500 }, chartOptions: { legend: { enabled: false } } }] }
```

<!-- id: p-cicero -->

```js
{ metadata: { condition: "small", aspectRatio: "portrait" },
  transformations: [
    { specifier: { role: "view" }, action: "transpose" },
    { specifier: { role: "annotation" }, action: "reposition", option: { external: true } } ] }
```

<!-- id: p-viewthatfits -->

```swift
ViewThatFits(in: .horizontal) { HStack { a; b }; VStack { a; b } }
```

<!-- id: p-wadler -->

```haskell
group x = flatten x <|> x
```

<!-- id: p-autofit -->

```css
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(160px, 1fr)); }
```

<!-- id: p-clamp -->

```css
.pair > * { width: clamp(160px, 50%, 400px); }
```

<!-- id: story-transpose -->

```js
cases([
  bounds.w.gtEq(400),
  chart(totals, { axes: true })
    .flow(spread({ by: "lake", dir: "x", spacing: 8 }))
    .mark(rect({ h: "count", fill: "#4e79a7" })),
]).otherwise(
  chart(totals, { axes: true })
    .flow(spread({ by: "lake", dir: "y", spacing: 6 }))
    .mark(rect({ w: "count", fill: "#4e79a7" }))
);
```

<!-- id: story-facet -->

```js
// One lake's catch by species, the species cut to three letters so the
// labels fit a narrow panel.
const panel = (lake) =>
  chart(
    seafood
      .filter((d) => d.lake === lake)
      .map((d) => ({ ...d, species: d.species.slice(0, 3) })),
    { axes: true }
  )
    .flow(spread({ by: "species", dir: "x", spacing: 4 }))
    .mark(rect({ h: "count", fill: lakeColor(lake) }));
const panels = () => lakeNames.slice(0, 3).map(panel);

cases([
  bounds.w.gtEq(bounds.h),
  spread({ dir: "x", spacing: 24 }, panels()),
]).otherwise(spread({ dir: "y", spacing: 24 }, panels()));
```

<!-- id: story-sparkline -->

```js
cases([
  bounds.w.gtEq(400),
  chart(seafood, { axes: true })
    .flow(
      spread({ by: "lake", dir: "x", spacing: 8 }),
      stack({ by: "species", dir: "y" })
    )
    .mark(rect({ h: "count", fill: "species" })),
]).otherwise(
  chart(ordered, { axes: false })
    .mark(line({ x: "i", y: "count", stroke: "#4e79a7", strokeWidth: 2 }))
);
```

<!-- id: story-treemap -->

```js
rect({ fill: "lake" }).label(
  "species",
  firstFit([{ placement: "center" }, { hidden: true }])
);
```

<!-- id: bar-labels -->

```js
chart(lakeTotals)
  .flow(spread({ by: "lake", dir: "y" }))
  .mark(
    rect({ w: "count" }).label("count", {
      placement: firstFit(["inset-right", "outset-right"]),
    })
  );
```

<!-- id: multiples -->

```js
firstFit([3, 2, 1].map((cols) => grid(cols, panels)));
```

<!-- id: legend -->

```js
firstFit([
  spread({ dir: "x", spacing: 16 }, [plot, legend]),
  spread({ dir: "y", spacing: 12 }, [plot, legend]),
]);
```

<!-- id: rec-spellings -->

```js
firstFit([a, b, c]);                             // the first that fits
bestFit([a, b, c], { cost });                    // the best by a cost
cases([bounds.w.gtEq(400), a]).otherwise(b);     // the first whose condition holds
```

<!-- id: python -->

```python
cases((bounds.w >= bounds.h, row)).otherwise(column)
cases((bounds.w >= 400, full_chart)).otherwise(sparkline)
first_fit([beside, below])
```

<!-- id: names-decided -->

```js
firstFit([beside, below]);                                            // legend
placement: firstFit(["inset-right", "outset-right"])                 // bar label
label: { angle: firstFit([0, 45, 90]) }                               // axis labels
wrap: { cols: bestFit({ from: 4, to: 24 }, { cost: Cost.waste() }) }  // columns
```

<!-- id: names-sugar -->

```js
firstFit(xs);
// is the same as
bestFit(xs, { cost: [Cost.overflow(), Cost.order()] });
```

<!-- prettier-ignore-end -->
