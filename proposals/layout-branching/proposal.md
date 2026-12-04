# Branching a layout on its size

## Summary

- An author often wants a layout to change with the size it is given, e.g., a row when wide and a column when narrow.
- This proposal recommends one new kind of node, a choice, which holds its alternatives as values. An author writes it as `choose([a, b])` for "the first that fits", or as `cases([condition, a]).otherwise(b)` with a condition on the size.
- A callback that receives the width and height stays as a low-level tool for the few layouts that compute positions from the numbers, e.g., a squarified treemap.

Nothing here is built into the library. The pictures come from prototype stories on the branch `withbounds-prototype`, and each one says how it was made.

## What Josh asked

These are his notes, from a comment on the examples in "Layouts in User Space".

> The examples before this one seem like they would be a lot more declarative using the choice operator. Maybe at most we have a way to branch directly on width and height in the choice operator. \[...\] it would be nicer to just have "choose" possibly with access to width and height. This would also seem to avoid the complex children arg and children in the callback thing

> people often prefer raw ternaries or things like when/then or cases to stuff like choose. See our interaction syntax proposal for cases eg. \[...\] Choose is kind of like a smart if then else in a way. But anyway I'm just imagine a version of choose or similar (like maybe a different function) that takes a callback arg that is passed width and height so that it can be branched on because that's what the vast majority of the examples seem to be doing

Earlier in the same effort he said:

> I want full-strength choice. \[...\] I don't think choose is a composition of lower-level things, but probably its own primitive in the scenegraph

His notes raise four questions, and this page answers each.

- Is the branch a callback, or something the engine can read? See "Three ways to write the branch".
- Is `choose` different from a conditional? It is a conditional whose condition is "fits". See "The recommendation".
- Does this remove the children argument of `withBounds`? Yes, when the alternatives are values. See "What the prototype showed".
- Is `choose` its own kind of node? Yes, and the prototype shows why it has to be. See "What the prototype showed", point 4.

## Terms

- **Alternative.** One of the layouts that a choice can draw.
- **Condition.** A test that decides which alternative is drawn.
- **Bounds.** The width and height that a node's parent gives it.
- **Fits.** An alternative fits when the parts of it that do not scale are no larger than its bounds.
- **Inspectable.** The engine can read it before layout without running it. A list of values is inspectable. The inside of a function is not.
- **Boundary.** A node that takes the bounds its parent gives it and has a scale of its own. `withBounds` in the prototype is a boundary.

## Three ways to write the branch

The same example in each, a pair of cells side by side when the bounds are wider than tall.

![The largest lake and the other lakes as two cells side by side in a wide box](img/lb-split-wide.png)

_420 by 220_

![The same two cells stacked in a tall box](img/lb-split-tall.png)

_220 by 420_

### 1\. A callback that receives the bounds

```js
choose(({ w, h }) =>
  w >= h ? split("x", weights, [a, b]) : split("y", weights, [a, b])
);
```

```python
choose(lambda b: split("x", weights, [a, b_]) if b.w >= b.h else split("y", weights, [a, b_]))
```

The condition is plain JavaScript, so it can say anything. The engine cannot see the alternatives until it calls the function, which happens during layout.

### 2\. Conditions as data

```js
cases([bounds.w.gtEq(bounds.h), split("x", weights, [a, b])]).otherwise(
  split("y", weights, [a, b])
);
```

```python
cases((bounds.w >= bounds.h, split("x", weights, [a, b]))).otherwise(split("y", weights, [a, b]))
```

`cases` is the conditional from round 3 of the interaction syntax proposal, where it picks a value for a channel, e.g., `fill: cases([field("count").sum().gt(cut), "red"]).otherwise("blue")`. Here the values are layouts. `bounds.w` and `bounds.h` are two new leaves for the expression language. Every alternative is a value in the spec.

### 3\. No condition, only alternatives

```js
choose([split("x", weights, [a, b]), split("y", weights, [a, b])]);
```

```python
choose([split("x", weights, [a, b]), split("y", weights, [a, b])])
```

This is the `choose` of the choice and cost proposal. It takes the first alternative that fits. It cannot say this example, because both splits fit at every size. It can say an example where the wide layout stops fitting, e.g., a legend beside the plot.

## Precedent

### A callback receives the size

SwiftUI `GeometryReader`, Jetpack Compose `BoxWithConstraints`, Flutter `LayoutBuilder`, Typst `layout`. These are the foil. Each one documents a cost that comes from the function being opaque.

#### SwiftUI `GeometryReader`

```swift
GeometryReader { proxy in
  if proxy.size.width >= 400 { HStack { a; b } } else { VStack { a; b } }
}
```

**Model:** a closure gets the size its parent proposes and returns the views.

**Cost:** it fills the space it is offered. "This view returns a flexible preferred size to its parent layout."

[source](https://developer.apple.com/documentation/swiftui/geometryreader)

#### Jetpack Compose `BoxWithConstraints`

```kotlin
BoxWithConstraints {
  if (maxWidth < 400.dp) Column { A(); B() } else Row { A(); B() }
}
```

**Model:** a callback with `minWidth` and `maxWidth` from the parent in scope.

**Cost:** "`BoxWithConstraints` defers composition until the layout phase, when these constraints are known, causing more work to be performed during layout."

[source](https://developer.android.com/develop/ui/compose/layouts/adaptive/support-different-display-sizes)

#### Flutter `LayoutBuilder`

```dart
LayoutBuilder(builder: (context, constraints) =>
  constraints.maxWidth >= 400 ? Row(children: [a, b]) : Column(children: [a, b]))
```

**Model:** a callback that receives the parent's constraints.

**Cost:** it cannot report a natural size. "LayoutBuilder does not support returning intrinsic dimensions. Calculating the intrinsic dimensions would require running the layout callback speculatively, which might mutate the live render object tree."

[source](https://api.flutter.dev/flutter/widgets/LayoutBuilder-class.html)

#### Typst `layout`

```typ
#layout(size => if size.width >= 400pt { grid(columns: 2, a, b) } else { stack(a, b) })
```

**Model:** a callback that receives the container's width and height.

**Cost:** "the width or height provided by layout will be infinite if the corresponding page dimension is set to auto."

[source](https://typst.app/docs/reference/layout/layout/)

### A condition the system can read

CSS container queries, ECharts `media`, Highcharts `responsive.rules`. The two chart libraries are the closest precedent for a chart author.

#### CSS container queries

```css
.wrap {
  container-type: inline-size;
}
.pair {
  display: flex;
  flex-direction: column;
}
@container (width >= 400px) {
  .pair {
    flex-direction: row;
  }
}
```

**Model:** a condition on the nearest container, which the browser evaluates. It can read `width`, `height`, `aspect-ratio` and `orientation`.

**Cost:** the container's size cannot come from its contents. Size containment turns off "the ability of an element to get size information from its contents, which is important for container queries to avoid infinite loops".

[source](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_size_and_style_queries)

#### ECharts `media`

```js
{ baseOption: {...},
  media: [{ query: { maxWidth: 500 }, option: { legend: { orient: "vertical", right: 0 } } }] }
```

**Model:** a list of rules, each a condition on the chart's size and the options to override. "Media Query provides the ability to be responsive with container size."

**Cost:** a rule overrides options in place. The docs warn that an option changed by one rule must also appear in the other rules, or the chart cannot return to its first state. (I read the version 4 documentation.)

[source](https://apache.googlesource.com/echarts-doc/+/refs/heads/v4/en/tutorial/media-query.md)

#### Highcharts `responsive.rules`

```js
responsive: {
  rules: [
    {
      condition: { maxWidth: 500 },
      chartOptions: { legend: { enabled: false } },
    },
  ];
}
```

**Model:** the same shape. `maxWidth`: "The responsive rule applies if the chart width is less than this." The condition also takes a `callback`.

**Cost:** I found no documented cost. A rule overrides chart options, as in ECharts.

[source](https://www.highcharts.com/docs/chart-concepts/responsive)

#### Cicero (Kim and others, CHI 2022)

```js
{ metadata: { condition: "small", aspectRatio: "portrait" },
  transformations: [
    { specifier: { role: "view" }, action: "transpose" },
    { specifier: { role: "annotation" }, action: "reposition", option: { external: true } } ] }
```

**Model:** a rule names a size and lists changes to make to a chart.

**Cost:** the sizes are five named buckets, `xsmall` to `xlarge`.

[source](https://arxiv.org/abs/2203.08314)

### A list of alternatives, the first that fits

SwiftUI `ViewThatFits`, Wadler's pretty printer `group`, CSS grid `auto-fit`.

#### SwiftUI `ViewThatFits`

```swift
ViewThatFits(in: .horizontal) { HStack { a; b }; VStack { a; b } }
```

**Model:** it "selects the first child whose ideal size on the constrained axes fits within the proposed size".

**Cost:** no condition can be stated, so an author cannot put the change at 400.

[source](https://developer.apple.com/documentation/swiftui/viewthatfits)

#### Wadler's pretty printer

```haskell
group x = flatten x <|> x
```

**Model:** a choice between the flat layout and the broken one. "If one line fits in the available width and the other does not, the one that fits is better."

**Cost:** the only layout is text, and users reach the choice only through `group`.

[source](https://homepages.inf.ed.ac.uk/wadler/papers/prettier/prettier.pdf)

#### CSS grid `auto-fit`

```css
.grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
}
```

**Model:** as many columns as fit, with no condition written. `auto-fill` "Resolves to the largest number of repetitions that does not cause overflow".

**Cost:** it changes the number of columns and nothing else.

[source](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/repeat)

### No branch

CSS `clamp()` and Auto Layout inequalities change values inside one structure. They cannot swap a chart for a sparkline.

#### CSS `clamp()`

```css
.pair > * {
  width: clamp(160px, 50%, 400px);
}
```

**Model:** a value bends between a smallest and a largest. `clamp(MIN, VAL, MAX)` "is resolved as `max(MIN, min(VAL, MAX))`".

**Cost:** it cannot change structure.

[source](https://developer.mozilla.org/en-US/docs/Web/CSS/Reference/Values/clamp)

### What the survey says

- No system in the survey has both a condition on size that the system can read and a first fit choice over arbitrary alternatives, as one mechanism. CSS has the first. SwiftUI's `ViewThatFits` and the pretty printers have the second.
- The toolkits with a callback use it because their declarative forms run out. Josh's prior, from a conversation with a SwiftUI core developer, is that SwiftUI is not very declarative for custom layout, and that a choice operator may solve part of that. The survey agrees. SwiftUI's custom `Layout` is two functions the author writes by hand, and its one choice operator cannot state a condition.
- Research on responsive visualization states the condition as a few named sizes. Cicero (Kim and others, CHI 2022) writes `condition: "small"` with `aspectRatio: "portrait"`. Kim, Moritz and Hullman (EuroVis 2021) list the changes authors make between sizes, e.g., transposing the axes, or moving annotations outside the plot. The hard examples below come from that list.
- The names for the size inside a condition are `width` and `height` in CSS, `maxWidth` and `minWidth` in ECharts, Highcharts and Compose, and `size.width` in SwiftUI and Typst.

### The same split in Haskell

Josh asked whether `choose` is to a callback what an applicative is to a monad. It is close, and `choose` sits between the two.

| Layout form                                    | Haskell counterpart                            | What the engine can see before layout |
| ---------------------------------------------- | ---------------------------------------------- | ------------------------------------- |
| plain operators                                | applicative                                    | the one tree                          |
| `choose([a, b])`, `cases([c, a]).otherwise(b)` | `Alternative` (`a <\|> b`), selective functors | every alternative                     |
| a callback on the bounds                       | monadic bind                                   | nothing inside the function           |

Selective applicative functors (Mokhov, Lukyanov, Marlow and Dimino, ICFP 2019) are the general form of the middle row. The subtitle of their paper is "Declare Your Effects Statically, Select Which to Execute Dynamically". I read that and the type of `select` in the authors' repository, and I could not open the paper itself.

## The examples

Each picture below is a real render. The code under it is the story's code in spelling 2, and it runs on the prototype unless the card says otherwise.

### Transposing a bar chart

Vertical bars when the bounds are at least 400 wide, horizontal bars when they are narrower. Both alternatives are whole charts with their own axes.

![Vertical bars of the catch per lake, with axes](img/lb-transpose-wide.png)

![Horizontal bars of the catch per lake, with axes](img/lb-transpose-narrow.png)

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

In the narrow picture the count labels overlap. The axis has no option for the number of ticks, which is issue \#1063.

### Small multiples in a row or a column

The alternatives are bare `spread` operators over the same panels.

![Three bar chart panels in a row](img/lb-facet-wide.png)

![The same three panels in a column](img/lb-facet-tall.png)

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

### A full chart or a sparkline

![Stacked bars of the catch per lake and species, with axes](img/lb-sparkline-wide.png)

![A sparkline of the total catch per lake](img/lb-sparkline-narrow.png)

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
  chart(ordered, { axes: false }).mark(
    line({ x: "i", y: "count", stroke: "#4e79a7", strokeWidth: 2 })
  )
);
```

### Treemap names that show only when they fit

A label is an option of the mark, so the choice goes on the option's value, as the choice and cost proposal has it. The cell is one mark, and its label is either centered or hidden.

![A squarified treemap of the catch where most cells show the species name](img/lb-treemap-labels-that-fit.png)

The proposed code:

```js
rect({ fill: "lake" }).label(
  "species",
  choose([{ placement: "center" }, { hidden: true }])
);
```

The picture was rendered with one choice node for each cell, which gives the same result. Two cells have no name. Some names touch the edge of their cell, because the prototype's fit test has no padding.

### Bar labels inside the bar or outside it

The count sits inside the bar when it fits there and outside when it does not. This is also a choice on an option's value.

![Horizontal bars with the count inside long bars and beside short ones](img/lb-bar-labels-inside-or-outside.png)

_Made by hand. The story picks inside or outside for each bar from a guessed scale._

The proposed code:

```js
chart(lakeTotals)
  .flow(spread({ by: "lake", dir: "y" }))
  .mark(
    rect({ w: "count" }).label("count", {
      placement: choose(["inset-right", "outset-right"]),
    })
  );
```

`choose` as the value of an option is not built. An earlier draft of this page wrote this example as one choice node for each bar. Josh pointed out that a label alternative belongs on the option.

### A choice is a value

`cases` already picks a value for a channel, and `choose` in the choice and cost proposal picks a value for an option, e.g., `angle: choose([0, 45, 90])`. A layout is one more kind of value. So the same two forms work in three places.

- As a node, where the values are layouts.
- As the value of an option, e.g., `placement: choose([...])` or `cols: cases([bounds.w.gtEq(400), 3]).otherwise(2)`.
- As the value of a channel, e.g., `fill: cases([...]).otherwise("blue")`.

Use the option form when the alternatives differ in one option of one mark. Use the node form when they differ in structure.

### Small multiples in as many columns as fit, and a legend beside or below

These two are from the earlier tab and use "fits" only.

![Small multiples in three columns](img/wb-multiples-wide.png)

![The same small multiples in fewer columns](img/wb-multiples-narrow.png)

```js
choose([3, 2, 1].map((cols) => grid(cols, panels)));
```

![A chart with its legend beside it](img/wb-legend-beside.png)

![The same chart with its legend below it](img/wb-legend-below.png)

```js
choose([
  spread({ dir: "x", spacing: 16 }, [plot, legend]),
  spread({ dir: "y", spacing: 12 }, [plot, legend]),
]);
```

### Which spelling can say which example

Example

1\. Callback

2\. Conditions as data

3\. Alternatives only

Split by `w >= h`

yes

yes

no, both always fit

Transpose at 400 wide

yes

yes

only with a smallest width on the chart (\#630)

Row or column of panels

yes

yes

yes

Full chart or sparkline

yes

yes

only with a smallest width on the chart (\#630)

As many columns as fit

yes, with `floor(w / 165)`

a chain of thresholds

yes, and it is the shortest

Legend beside or below

only through a `fits` tool

only with `fits` as a condition

yes

Names that fit, labels inside or outside

an option value, `placement: choose([...])`, not a node

Squarify, force layout

yes

no

no

No one spelling covers the table. Spellings 2 and 3 together cover every row but the last, and the last row is the callback's. The label row is covered by `choose` as an option value.

## What the prototype showed

The prototype's `cases` is a thin helper. It passes every alternative to one `withBounds` as a child, and the function returns the one to draw. So every alternative exists before layout, and the node is a boundary.

**1. Alternatives as values work.** The split, the transposed chart, the row or column of panels and the sparkline all ran with no change to the prototype. There is no children argument and no callback in the author's code.

**2. An alternative that exists before layout gets its labels. A layout built during layout gets none.** The three pictures below are the same stacked columns.

![Columns with a count axis and lake names](img/lb-axes-no-branch.png)

_No branch. The count axis and the lake names are drawn._

![Columns with lake names and no count axis](img/lb-axes-on-alternative.png)

_An alternative of `cases`. The lake names are drawn. The count axis is not._

![Columns with no axis and no names](img/lb-axes-on-late-operator.png)

_Built inside a callback during layout. Nothing is drawn._

The count axis is missing in the middle picture because the node is a boundary. It has a scale of its own, so the root has no count scale to draw an axis for.

**3. The legend lists every alternative.** It was built before one was picked.

![Stacked columns with a legend that lists both species and lakes](img/lb-legend-on-alternative.png)

_One alternative is drawn. The legend lists the entries of both._

**4. A choice node inside a row of bars fails when the node is a boundary.** The story put one choice node on each bar. Labels are better written as an option value, as above, but the picture still shows what a boundary does inside a layout that shares a scale.

![Bars squashed to no height, each as wide as the chart](img/lb-bar-labels-choose-fit.png)

_One choice for each bar, on a boundary node._

Each bar's node got a slot with no height, because a boundary reports no size of its own. Each bar is as wide as the chart, because each node has its own scale. The treemap names work only because a treemap cell's size is given from outside.

Points 2, 3 and 4 have one cause. A boundary cuts the choice off from the layout around it. So the choice has to be a node kind of its own that sizes itself to the alternative it draws and shares its parent's scale. That is the full `choose` Josh asked for, and "Layouts in User Space" has a sketch of how to build it.

## The recommendation

**One node kind, the choice.** It holds its alternatives as values. It sizes itself to the alternative it draws, and it shares its parent's scale. The legend and the axes are built from the alternative that is drawn.

**Two spellings for it.**

```js
choose([a, b, c]); // the first that fits
cases([bounds.w.gtEq(400), a]).otherwise(b); // the first whose condition holds
```

The two differ in who supplies the test. In `cases` the author writes the test. In `choose` the engine supplies it. The next section says why they do not overlap.

There are two new leaves for a condition, `bounds.w` and `bounds.h`. They combine with the operations the expression language already has, e.g., `bounds.w.gtEq(400).and(bounds.h.gtEq(200))`.

**One rule for picking.** The engine takes the alternatives in order. For each one, it lays out with that alternative and tests its condition. It keeps the first alternative whose condition holds. This is the same rule for a condition on the bounds and for "fits", so an author has one thing to learn.

Josh chose this sizing rule on 2026-12-04, and the leaf names `bounds.w` and `bounds.h`.

**The same forms as option values.** Where the alternatives differ in one option, `choose` and `cases` go on that option. Labels are the main case.

**The callback stays, as a low-level tool.** `withBounds` is for a layout that computes positions from the width and height as numbers. Squarify and the force layout are the two in the examples. It is a boundary, it does not serialize, and a chart author should not need it.

Why this and not the others:

- **The engine can read it.** The parity branch's API rules say "Inspectable by default; closures degrade gracefully". Points 2 and 3 above are what that rule buys: labels, axes and a legend for the alternative that is drawn.
- **It crosses to Python.** A Python function that is read during layout raises today, because layout is synchronous and the bridge is not. `cases` and `choose` are data.
- **One concept is one operator.** A conditional on data and a conditional on size are the same `cases`. `choose` is a different concept, and the two share no case.
- **A default is sugar.** "The first that fits" is `choose` with its default cost, and an author can write that cost out.
- **It is the combination the survey did not find.** CSS has the condition and SwiftUI has the first fit. Neither has both.

What would change the pick:

- If conditions on the bounds turn out to be rare next to "fits", spelling 3 alone is enough, and `bounds` can wait. In the table above, two of the eight rows need a condition on the bounds and cannot be said with a smallest size.
- If `cases` is not signed off in the interaction syntax proposal, this follows whatever form replaces it.

### What is still open

- **A smallest size (\#630).** A chart with a data scale always fits, because the scale shrinks. "Full chart or sparkline" with `choose` alone needs a way to say the full chart is at least 400 wide.
- **Bounds under a coordinate transform.** Inside `Coord.polar()` the bounds are an angle and a radius. With the dimension names from \#838, the leaves there would be `bounds.theta` and `bounds.r`, and comparing them would be a type error. That belongs to the coordinate work (\#1238).
- **Cost.** The rule lays out once for each alternative it tests. Several choices in one layout are picked one at a time, in order. Picking the best combination is the pretty printer problem, and the choice and cost proposal covers it.
- **Padding in the fit test.** The treemap names touch their cells' edges.

## Are `cases` and `choose` orthogonal?

Josh's worry, in his words:

> it seems like choose is more tightly integrated with layout than cases... but the name `choose` suggests something more generic than that\! On the other hand, cases makes a lot of sense for generic branching everywhere eg just picking colors based on some data, but then if we give it access to bounds all of a sudden it starts to have something to do with layout as well

They are orthogonal if the line between them is who supplies the test.

- **`cases`**: the author writes the test, as an expression over inputs. The inputs are the data, the pointer, time, and now the bounds.
- **`choose`**: the engine supplies the test. It lays out an alternative and judges the result, by fit or by a cost. The author gives the alternatives and at most names the cost.

What each one selects is a separate question, and both can select any value. So there are two independent axes, and all four combinations exist.

|                  | The author's condition decides                                   | The engine's test decides    |
| ---------------- | ---------------------------------------------------------------- | ---------------------------- |
| Selects a value  | `fill: cases([field("count").gt(cut), "red"]).otherwise("blue")` | `angle: choose([0, 45, 90])` |
| Selects a layout | `cases([bounds.w.gtEq(400), row]).otherwise(column)`             | `choose([beside, below])`    |

On the two halves of the worry:

**`cases` does not become a layout operator.** `bounds` is an input, as the pointer and the clock are inputs. A fill whose condition reads the pointer has to do with interaction, and nobody would call `cases` an interaction operator for it. What an expression has to do with comes from the leaves it reads. At the root, the bounds are the size passed to `render`, which is an input in the plainest sense.

A leaf does bring one rule with it, which is when it can be read. A field can be read once there is a datum. The pointer can be read on each frame. The bounds can be read only during layout. So an expression that reads `bounds` cannot set something that layout itself depends on from the outside, e.g., a bar's data height, and that is an error. The prototype's measured lengths already have a rule of this kind.

**`choose` is tied to layout by its test, and that is where it should be.** The only thing an engine can judge without the author's help is the result of laying something out. That is why its tests are "fits" and the `Cost` family. What it selects is as generic as its name says: an angle, a column count, a label placement, or a whole layout.

To keep the two from overlapping, this page drops one thing from its earlier draft. `fits(alternative)` is not a leaf of the expression language. With it, `cases([fits(a), a]).otherwise(b)` and `choose([a, b])` would be two spellings of one thing. Without it, a `cases` condition never mentions the alternative it guards, and a `choose` never takes a condition from the author. To use both, nest them.

Underneath, both are one kind of node, as the next section shows. That is shared machinery, and it is not an overlap an author sees.

Josh agreed with this line on 2026-12-04, and said that `fits` inside `cases` makes it much blurrier. He also asked for other names for `choose`, because the two names are too similar to tell which one to use. The next section lists them.

## Names for `choose`

The name should tell an author when to use it and not `cases`. The difference is that the engine supplies the test, and the test is about how the result lays out. Each candidate below is shown in the four places the operator appears. The names from other systems are from memory and were not checked again for this section.

#### `fits`

```js
fits([beside, below]);
label: {
  angle: fits([0, 45, 90]);
}
wrap: {
  cols: fits({ from: 4, to: 24 });
}
fits([a, b, c], { cost: [Cost.overflow(), Cost.lines()] });
```

- Josh's suggestion. It names the test, so the contrast with `cases` is plain: a condition I write, or whichever fits.
- SwiftUI's operator for this is `ViewThatFits`.
- With a cost it reads as "best fit", which is still a fit.
- `fits(x)` also reads as a question with a yes or no answer. The low-level callback has a tool of that name that returns a boolean, and it would need another name.

#### `fit`

```js
fit([beside, below]);
label: {
  angle: fit([0, 45, 90]);
}
wrap: {
  cols: fit({ from: 4, to: 24 });
}
fit([a, b, c], { cost: [Cost.overflow(), Cost.lines()] });
```

- A verb, as `spread` and `stack` are.
- It does not read as a yes or no question.
- "Fit" also means scaling something to its box, as in CSS `object-fit` and Flutter's `FittedBox`. A reader could take `fit([a, b])` to mean "scale these to fit".

#### `firstFit` and `bestFit`

```js
firstFit([beside, below]);
label: {
  angle: firstFit([0, 45, 90]);
}
wrap: {
  cols: bestFit({ from: 4, to: 24 }, { cost: Cost.waste() });
}
bestFit([a, b, c], { cost: [Cost.overflow(), Cost.lines()] });
```

- Both are the standard names of two bin packing rules, and they say exactly what each does.
- The engine's internal helper is already called `chooseFirstFit`.
- They are two names for one operator. `firstFit(xs)` is `bestFit(xs)` with list order as the cost, so one of them is sugar.

#### `auto`

```js
auto([beside, below]);
label: {
  angle: auto([0, 45, 90]);
}
wrap: {
  cols: auto({ from: 4, to: 24 });
}
auto([a, b, c], { cost: [Cost.overflow(), Cost.lines()] });
```

- It names who decides, which is the line between the two operators: in `cases` the author decides, and in `auto` the engine does.
- GoFish already has `angle: "auto"`, and in CSS `auto` means that the layout engine decides. The string becomes sugar for a list.
- It does not say what the engine tests.

#### Keep `choose`

```js
choose([beside, below]);
label: {
  angle: choose([0, 45, 90]);
}
wrap: {
  cols: choose({ from: 4, to: 24 });
}
choose([a, b, c], { cost: [Cost.overflow(), Cost.lines()] });
```

- It is the name in the choice and cost proposal and in the pretty printer papers, where the operator is called choice.
- An author also chooses with `cases`, so the name does not say which one to use. This is Josh's objection.

### Names set aside

- `fallback`, as in a CSS font list and `position-try-fallbacks`. It suits an ordered list and does not suit a range of column counts or a cost.
- `prefer`. It says the list is in order of preference and does not say what is tested.
- `oneOf`, as in Elm's parser. In JSON Schema it means "exactly one of", and it has the same problem as `choose`.
- `coalesce`, as in SQL and polars. It means the first value that is not null.

### The recommendation

Josh narrowed the list to `fits`, `fit` and `bestFit` on 2026-12-04, because `auto` and `choose` have nothing to do with layout. Of those three, `bestFit` used alone, with no `firstFit` beside it. The list is in order of preference, so the best of the alternatives that fit is the first one that fits, and with a cost it is the best by that cost. One name covers both. It is a noun phrase for one thing, so it does not read as a yes or no question as `fits(x)` does, and it does not read as "scale these to fit" as `fit` can. An earlier draft of this section recommended `fits`.

This would also rename the operator in the choice and cost proposal, which is not signed off.

## Does this extend to `choose` with a cost?

Josh asked whether this extends to the general `choose`, the one that picks by dynamic programming. It does, with one correction to how the two spellings relate.

The general node is a set of alternatives, a condition on each, and a cost. The rule is to take the allowed alternative with the lowest cost, and list order breaks a tie. The spellings are cases of it.

| Spelling                                                       | Which alternatives are allowed | Cost           |
| -------------------------------------------------------------- | ------------------------------ | -------------- |
| `cases([c1, a], [c2, b]).otherwise(d)`                         | those whose condition holds    | list order     |
| `choose([a, b, c])`                                            | those that fit                 | list order     |
| `choose([a, b, c], { cost: [Cost.overflow(), Cost.lines()] })` | all                            | the cost given |

So the engine needs one kind of node for both. "The first whose condition holds" is "the lowest cost" when the cost is the position in the list. The author still sees two operators, because one takes conditions and the other takes a cost.

The rule on this page picks one node at a time. Dynamic programming changes that step and nothing an author writes. Each alternative reports its size as a set of candidates, a parent combines the sets and drops a candidate that another one beats on every count, and the pick happens once for the whole group that shares a scale. This is the method of the pretty printers of Bernardy and of Porncharoenwase, Pombrio and Torlak, and the choice and cost proposal covers it.

What dynamic programming needs from a condition:

- **`fits` is safe.** If a larger candidate fits, a smaller one fits too. That is the property that lets the engine drop a beaten candidate without losing the best answer.
- **A condition on the bounds is safe where the bounds come from outside the group being optimized.** The root, a treemap cell and a panel with a stated size are such places. There the condition only removes alternatives before the search starts.
- **A condition on the bounds is not always safe inside the group.** "Only when narrower than 300" can hold for a larger candidate and fail for a smaller one, so the engine could not drop beaten candidates across it. I have not worked out what the engine should do there. It could search without dropping, or it could report an error.

A cost goes on `choose`. `cases` has no cost, because an author who writes a conditional means the first branch that holds. To use both, nest them, e.g., `choose([cases([bounds.w.gtEq(400), a]).otherwise(b), c], { cost })`.

## Python

Python's comparison operators stand in for the methods, as they do in the expression language today.

```python
cases((bounds.w >= bounds.h, row)).otherwise(column)
cases((bounds.w >= 400, full_chart)).otherwise(sparkline)
choose([beside, below])
```

## Related issues

- \#486, a choice operator with cost. The earlier exploration this builds on.
- \#630, `min` in the size algebra. How a choice reports its smallest size.
- \#1194, layout choices for axis labels and ticks as one mechanism. A client of `choose`.
- \#1017 and \#746, automatic label angle. Today's only first fit choice, and it reruns the whole chart for each candidate.
- \#1063, ticks that account for their labels. The overlap in the transposed chart.
- \#122, a wrap operator. Small multiples in as many columns as fit.
- \#1205, label placement. Its chooser takes the first free spot.
- \#1322, legend defaults. A legend beside or below is a `choose`.
- \#1238 and \#1176, the units of the bounds under a coordinate transform.
- \#1101, one model for extending strategy families. The callback as an escape hatch follows it.
- \#1417, a circle with a data position and size is measured as a point. Found in the same prototype.

Stories that pick by hand today and would use this are `FacetedScatterDriving` and `FacetedScatterY` (the same chart at two sizes with the direction flipped), the labels in `Treemap` and `BarStackedWithLabels`, and the column counts in the waffle charts.

## Decisions

1.  What is `choose` called?

Decided on 2026-12-04: a choice sizes itself to the alternative it draws and shares its parent's scale, and the leaves are `bounds.w` and `bounds.h`. The line between the two operators is who supplies the test, and `fits` is not a leaf of the expression language.
