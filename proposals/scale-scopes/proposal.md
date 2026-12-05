# Scale scopes

This proposal came out of [Layouts in User Space](https://claude.ai/artifact/JDLfHPePJ1GkP6GuVjXDHg), where a nested pack showed that the engine has no way to say which parts of a visualization share a scale.

## Summary

- Every part of a visualization shares one scale per unit by default, for position, size and color alike, because the same size should mean the same amount everywhere.
- A nested `chart` starts a scope of its own for the units it names, e.g., `chart({ scales: { rain: "independent" } })`. It solves those scales from its own data and draws their axes and legends.
- This replaces the stand-in `scales: "independent"` on `pack`, `spread` and `createOperator`, and the `frame({ coord: Coord.linear() })` workaround on main.

The runner-up is a scale split by a data key, written once at the top, e.g., `scales: { rain: { per: "station" } }`. It is the only approach here that handles a scope that is not a subtree. The recommendation says what would make it the pick. Nothing here is built. The pack pictures are real renders from the prototype branch, and every other picture is a hand-made sketch, labeled as one.

## What Josh asked

He wrote this after the prototype showed that the built-in nested pack put every level on one size scale, while a user operator fit each group to its own box.

> seems like this is a bigger issue about how to treat scale scopes... not limited to just this. either behavior might be what you want I think? well maybe having the fish being the same size is always correct? I'm not sure. I could believe there are counterexamples

He also wrote this about the stand-in option `scales: "independent"`.

> we should do an api-proposal on this and try to separate it out from the main problem we're focused on here. I'm particularly interested in any precedent there is around scopes or theming in typst and ui component frameworks. My prior is to be skeptical of the vega-lite way of specifying it b/c from a gofish perspective it seems to be more tightly connected to the tree hierarchy (scales are scoped to subtrees) than is expressible in vega-lite

His notes raise these questions, and this page answers each.

- Is one size everywhere always right? See "Josh's two questions". The answer is that it is the right default, and there are real counterexamples.
- Is a scale scope tied to the tree? Mostly yes. The hardest example where it is not is in "Josh's two questions".
- What do Typst and UI frameworks do? See "Precedent". They all scope a value to a subtree, with the nearest ancestor winning.
- What exactly can Vega-Lite not say? See the Vega-Lite card. Its `resolve` is per subtree too, but only at a composition node and only for all of a node's children at once.

## Terms

- Scale  
  The map from data values to a visual value. Position and size map to pixels, and color maps to colors. A scale has two halves, its domain and its fit.
- Domain  
  The data half of a scale, which is the range of values it covers. A domain is the union of what the marks under it need, so it is computed from the leaves up.
- Fit  
  The visual half of a scale. For position and size it is the pixels per data unit, which the engine calls σ. For color it is the colors a domain maps to. It is computed where the room is known and then handed down.
- Unit  
  What a value measures, e.g., millimeters of rain or a count of fish. In GoFish a unit is a type, and a column with no declared unit has its own name as its unit.
- Scope  
  The part of the tree that shares one scale for a unit. A scope has one domain and one fit.
- Shared and independent  
  A part that is shared uses the scale of the scope around it. A part that is independent starts a scope of its own.
- Panel  
  One of the small charts in a row or grid of small charts (small multiples).
- Guide  
  An axis or a legend, which is the drawing of a scale.

## The problem in pictures

![Sketch. A domain flows up from the marks to the node that owns the scale, and the fitted scale flows down. A scope says where the union stops.](img/sketch-up-down.png)

### Fish in lakes, one scale or one per lake

Each picture has the user operator `packLayout` on the left and the built-in `pack` on the right. The lakes are packed, each lake holds its species, and each species holds its hauls of up to 8 fish.

![Six lakes packed, every haul on one size scale](img/pl-scope-shared-v5.png)

_One scale. A haul of 8 fish is the same size in every lake, so a lake with more fish is a bigger circle._

![Six lakes packed, each lake filling an equal circle](img/pl-scope-independent-v5.png)

_A scale for each lake. Every lake fills an equal circle, and sizes compare only inside one lake._

### A row of lakes where Lake B is 20 times larger

Lake B's counts are multiplied by 20. The top row of each picture is the user operator and the bottom row is the built-in.

![A row of lakes on one scale: Lake B is large and the rest are small dots](img/pl-scope-row-shared-v5.png)

_One scale. Lake B fills its slot and every other lake is a few dots. The slots are as wide as their packs, so the row is proportional._

![A row of lakes, each on its own scale, all similar in size](img/pl-scope-row-independent-v5.png)

_A scale for each lake. Each lake is readable, and a circle in Lake B no longer means the same count as one in Lake A._

### Small multiples of bar charts

Rain by quarter at three stations. Station C is a desert station, about ten times drier than the others.

![Three bar chart panels on one y scale from 0 to 100; Station C's bars are tiny](img/sketch-bars-shared.png)

_Sketch. One y scale and one axis. Station C is visibly dry, and its seasons cannot be read._

![Three bar chart panels each with its own y axis; Station C goes to 10](img/sketch-bars-independent.png)

_Sketch. A y scale for each panel, each with its own axis. The seasons read in every panel, and the heights no longer compare across panels._

### A color scale shared or one for each panel

![Sketch. One color scale needs one legend. A color scale for each panel needs a legend for each panel, and the same color then means different values.](img/sketch-colors.png)

### Position, size and color are all scales

Each of the three has a domain that is a union from below and a fit from above. Position and size are fit to pixels, and both are fit by the same σ in the engine, so a circle's radius in a pack is on the same scale as its position. Color is fit to a list of colors and needs no room. So one mechanism can say where each scope starts for all three, and only the fit differs. Every approach below treats the three alike, and the recommendation depends on it.

## Today's rule in the engine

Line numbers are on the branch `withbounds-prototype`, under `packages/gofish-graphics/src/ast/`.

### Domains are shared by unit inside a space

- Each node has a sharing rule, a `SharingPlan` (`constraints/compose.ts:370`), that says which children share each axis. A layer shares every child (`shareAll`, `_node.ts:606`). A spread gives each child a slot (`childRole`, `compose.ts:408`). A `tile` gives each child a room (`nestEach`, `_node.ts:613`).
- One pass builds the keyed domain table (`KeyedDomains`, `keyedDomains.ts:177`). For each space root and each unit, the domain is the union of every part with that unit. A space root is the render root or a coordinate transform (`keyedDomains.ts:187`). A child placed at a datum keys its domain in a frame of its own (`keyedDomains.ts:226`).
- So two panels that plot one column share one domain wherever they sit, and a column in another unit keeps its own. Slots, sizes and nesting a `chart` do not split a domain (\#1114).

### The fit is solved by a sized node

- σ is solved once per scope by the `ScopeRegistry` (`solver/scopes.ts:271`). A node solves when its room is given to it. That is the render root, a coordinate transform, a node with a literal or data size, a node in a room its parent gives it, or pinned data in a slot, which is a panel (`isScope`, `_node.ts:1957`). Every other node inherits.
- A panel solves its own σ, but over the shared domain. Panels of equal size therefore get equal σ, which is why small multiples line up today.

### Color is one scale per render

- `resolveColorScale` (`_node.ts:1327`) writes one color map on the render's `scaleContext`. A gradient's domain is set by the first node to resolve it, the root, over every value (`_node.ts:1397`). A nested chart's palette only colors keys that have no color yet. No part of a render can have a color scale of its own.

### Where the outcome is accidental

- **The only opt-out is a workaround.** On main, a part gets its own domain only inside `frame({ coord: Coord.linear() })`, an identity coordinate transform that starts a new space. The design note for \#1129 asked whether that is the opt-out or whether a named one is needed (question 1), and the Gapminder rows use it for now.
- **\#954.** Under `alignment: "middle"`, a spread's rows have no shared zero, and the issue found that each row built a scale of its own and drew garbage axis labels. Whether rows share was decided as a side effect of alignment. The keyed domain table now keeps a separate domain of widths for such rows (`keyedDomains.ts`, `domainId`). I did not render the issue's repro again, so I do not know whether it is fixed.
- **The stand-in.** The prototype added `scales: "shared" | "independent"` on `pack`, `spread` and `createOperator` (`withScaleSharing`, `_node.ts:636`). It marks every child as a space of its own (`SharingPlan.spaces`, `compose.ts:386`), and `isScope` then solves σ there (`_node.ts:1963`). It was added to draw the pictures above, not proposed.
- **The deleted option.** `sharedScale` on `spread` and `stack` marked a node as the root of a scale scope. \#581 proposed renaming it to `scaleRoot`. \#1129 deleted it when every sized node began to solve and domains became keyed by unit, and \#581 is still open.

<!-- end list -->

```js
// The only opt-out on main: a frame with an identity
// coordinate transform starts a new space, so its
// content keys its domains apart (#1129, question 1).
frame({ coord: Coord.linear() }, [panel]);
```

## Precedent

Each card says what the author writes, what the system decides, how a subtree starts a new scope, how a part below reads the value, and whether a value can flow up from the children. A scale needs both directions, since its domain flows up and its fit flows down. Claims marked "from memory" were not checked against a page in this session.

### Typst

#### Typst `set` and `show` rules

```typ
// to the end of the file
#set text(size: 11pt)
#block[
  // to the end of this block only
  #set text(size: 9pt)
  #context text.size  // 9pt here
]
```

**Model:** "A top level set rule stays in effect until the end of the file. When nested inside of a code or content block, it is only in effect until the end of that block." Show rules are scoped the same way. A function body is a block, so a rule inside a function stays in it.

**New scope:** open a block and write a rule in it. The nearest rule wins. **Read:** `context` reads the current value, e.g., `context text.lang`. **Up:** no.

[source](https://typst.app/docs/reference/styling/), [context](https://typst.app/docs/reference/context/)

#### Typst `counter` and `state`

```typ
#let fig = counter("fig")
#fig.step()
// the value at the end of the document
#context fig.final()
```

**Model:** a counter has a key that "identifies the counter globally", and "counter updates are always applied in layout order". It is not scoped to a block.

**Up:** yes, in a sense. `final()` "retrieves the value of the counter at the end of the document", so a part early in the document can read what later parts did. It is ordered by position in the document, not by the tree.

[source](https://typst.app/docs/reference/introspection/counter/)

### UI component frameworks

#### React Context

```jsx
<ThemeContext value="dark">
  <ThemeContext value="light">
    <Footer /> {/* useContext(ThemeContext) is "light" */}
  </ThemeContext>
</ThemeContext>
```

**Model:** the value is "the value passed to the closest SomeContext above the calling component in the tree". "You can override the context for a part of the tree by wrapping that part in a provider with a different value." With no provider, the default from `createContext` is used.

**Up:** no.

[source](https://react.dev/reference/react/useContext)

#### Solid context

```jsx
const Theme = createContext("dark");
<Theme.Provider value="light">
  <Footer /> {/* useContext(Theme) is "light" */}
</Theme.Provider>;
```

**Model:** the same as React. A provider sets a value for a subtree, the nearest provider wins, and a default is used without one (from memory).

**Up:** no.

[source](https://docs.solidjs.com/reference/component-apis/create-context)

#### SwiftUI environment and preferences

```swift
// down
VStack { Footer() }
  .environment(\.colorScheme, .light)
// up, combined by WidthKey.reduce
Text("x")
  .preference(key: WidthKey.self, value: 40)
```

**Model:** `.environment` sets a value of `EnvironmentValues` for a view and everything inside it, and the nearest setting wins. A `PreferenceKey` sends a value up. Children set it, a static `reduce(value:nextValue:)` combines the children's values, and an ancestor reads the result. (From memory. Apple's pages did not load for the fetch tool.)

**Up:** yes, and this is the one framework here with both directions as named features. A preference works like a domain, with a value from each child and a rule that combines them.

[environment](https://developer.apple.com/documentation/swiftui/environmentvalues), [preferences](https://developer.apple.com/documentation/swiftui/preferencekey)

#### Flutter `InheritedWidget` and `Theme.of`

```dart
Theme(
  data: ThemeData(brightness: Brightness.light),
  // Theme.of(context) below is light
  child: Footer(),
)
```

**Model:** a `Theme` widget provides theme data to its subtree, and `Theme.of(context)` finds the nearest one above. Wrapping a subtree in another `Theme` overrides it there (from memory).

**Up:** not for values. Notifications bubble events up (from memory).

[source](https://api.flutter.dev/flutter/widgets/InheritedWidget-class.html)

#### Jetpack Compose `CompositionLocal`

```kotlin
CompositionLocalProvider(
  LocalContentColor provides Color.Red
) {
  Footer()  // LocalContentColor.current is red
}
```

**Model:** "tree-scoped named objects". The `current` value "corresponds to the closest value provided by an ancestor". `MaterialTheme` is built from three of them.

**Cost:** the guide warns that it "makes a composable's behavior harder to reason about" and asks for "a good default value". **Up:** no.

[source](https://developer.android.com/develop/ui/compose/compositionlocal)

#### CSS custom properties and the cascade

```css
.chart {
  --accent: navy;
}
.inset {
  --accent: crimson;
} /* this subtree only */
.bar {
  fill: var(--accent);
}
```

**Model:** a custom property is inherited by every descendant, and setting it on an element overrides it for that subtree (from memory).

**Up:** no.

[source](https://developer.mozilla.org/en-US/docs/Web/CSS/Using_CSS_custom_properties)

#### CSS `@scope` and container queries

```css
/* panels, but not inside an inset */
@scope (.panel) to (.inset) {
  .bar {
    fill: navy;
  }
}
.panel {
  container-type: inline-size;
}
@container (width < 200px) {
  .label {
    display: none;
  }
}
```

**Model:** `@scope` applies rules to a subtree with an optional lower bound where the scope stops. A container query lets a part read the size of the nearest ancestor marked as a container (from memory).

**Up:** a container's size comes from layout, so a part reads something its parent computed. No value from the children is combined.

[@scope](https://developer.mozilla.org/en-US/docs/Web/CSS/@scope), [containers](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_containment/Container_queries)

#### CSS counters

```css
/* each list starts a new counter */
ol {
  counter-reset: item;
}
li::before {
  counter-increment: item;
  content: counters(item, ".") " ";
}
```

**Model:** "The counter-reset property always creates a new counter." A new counter "is nested inside the counter with the same name received from the parent", and `counters()` reads the whole chain from outermost to innermost.

**New scope:** the element that resets starts a new counter for itself and what follows inside it. This is the closest precedent to "this subtree starts its own scale". The statement sits on the subtree, not on its parent. **Up:** no.

[source](https://developer.mozilla.org/en-US/docs/Web/CSS/CSS_counter_styles/Using_CSS_counters)

### Visualization libraries

#### ggplot2 `facet_wrap(scales)`

```r
ggplot(rain, aes(quarter, rain)) + geom_col() +
  facet_wrap(~station, scales = "free_y")
```

**Model:** "Should scales be fixed (fixed, the default), free (free), or free in one dimension (free_x, free_y)?" The `axes` argument draws axes on inner panels even when the scale is fixed. `facet_grid(space = "free")` sizes panels in proportion to their range (from memory), which is what GoFish's shared row of lakes does.

**New scope:** each panel, all or none. **Up:** the panels' data is unioned for a fixed scale.

[source](https://ggplot2.tidyverse.org/reference/facet_wrap.html)

#### Vega-Lite `resolve` (the foil)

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

**Model:** `resolve` sits on each composite view, which is a layer, concat, facet or repeat. Its default depends on the kind. In the compiler's `defaultScaleResolve`, a facet and a layer share, and a concat makes x and y independent and shares the rest. "Independent scales imply independent axes and legends."

**Fair:** it is per subtree. A concat of `[concat(a, b), c]` with a shared inner and an independent outer gives a and b one scale and c another (from memory, not run). **What it cannot say:**

- one child of a composition independent and its siblings shared, without a composition level added only for the scale,
- a scope below a single view, e.g., each pie of a scatter of pies, since marks do not nest,
- a scope by a data key across the layout.

[source](https://vega.github.io/vega-lite/docs/resolve.html), [defaults in code](https://cdn.jsdelivr.net/npm/vega-lite@6.4.2/src/compile/resolve.ts)

#### Observable Plot `fx` and `fy`

```js
Plot.barY(rain, {
  fx: "station",
  x: "quarter",
  y: "rain",
}).plot();
```

**Model:** facets are channels on a mark, and every facet shares the plot's scales. There is no option for a scale per facet (from memory, the facets page does not mention one).

**Up:** one union over all facets.

[source](https://observablehq.com/plot/features/facets)

#### D3 scales

```js
const y = d3
  .scaleLinear()
  .domain([0, d3.max(rows, (d) => d.rain)])
  .range([h, 0]);
panels.forEach((p) => p.selectAll("rect").attr("y", (d) => y(d.rain)));
```

**Model:** a scale is a plain function the author makes and passes around. Two parts share a scale when the author hands both the same one. Scope is the scope of a JavaScript variable (from memory).

**Up:** the author computes the domain by hand, e.g., with `d3.max`.

[source](https://d3js.org/d3-scale)

#### Plotly `matches`

```python
fig = make_subplots(rows=1, cols=3)
# panel 3 shares panel 1's y, panel 2 does not
fig.update_layout(yaxis3=dict(matches="y"))
```

**Model:** any axis can name another axis it matches, so groups need not follow the grid. Zooming one zooms the others.

**New scope:** by name, not by tree. This is the one library here that can join panels 1 and 3 and leave out panel 2.

[source](https://plotly.com/python/axes/)

#### matplotlib `sharex` and `sharey`

```python
fig, axes = plt.subplots(2, 3, sharey="row")
# any two axes can be joined after the fact
axes[0, 0].sharey(axes[1, 2])
```

**Model:** `subplots` takes `True`, `False`, `"row"` or `"col"`, and `Axes.sharey` joins any two axes later. Like Plotly, the groups are by name (the value strings are from memory, because the page did not load in full).

[source](https://matplotlib.org/stable/api/_as_gen/matplotlib.pyplot.subplots.html)

#### Glyph-maps (Wickham and others, 2012)

**Model:** a small time series glyph at each map location. The paper compares global scaling, one scale for every glyph, with local scaling, a scale for each glyph, and shows that local scaling is needed to see the shape of a series whose level is small (from memory).

This is the clearest published counterexample to "one size everywhere is always right".

[source](https://vita.had.co.nz/papers/glyph-maps.html)

#### Bluefish and GoTree

Bluefish has no data scales, and its relations work in pixels. GoTree lays out a tree with node sizes from its own options and has no scale-sharing option (both from memory). Neither has precedent here.

[GoTree](https://github.com/BIT-VIS/gotree)

### Typed precedent

#### Attribute grammars

```text
-- synthesized, up
Chart.domain = union of Panel.domain
-- inherited, down
Panel.scale  = Chart.scale
-- when the panel owns its scale
Panel.scale  = fit(Panel.domain, Panel.size)
```

**Model:** each tree node has inherited attributes, which come down from the parent, and synthesized attributes, which are computed from the children and go up (Knuth, 1968, from memory).

A scale is one of each. The domain is synthesized and the fit is inherited. A scope is a node where the inherited fit is recomputed from that node's own synthesized domain instead of copied from above.

[source](https://en.wikipedia.org/wiki/Attribute_grammar)

#### `Reader`, `local`, `Writer`, implicit parameters

```haskell
panel :: Reader Scale Picture
-- the subtree reads ownScale
local (const ownScale) panel
-- a Writer combines what the children
-- report: domain = mconcat childDomains
```

**Model:** in Haskell, `Reader` gives every part a value to read, and `local` runs a part with a changed value, which is a scope that starts at a subtree. A `Writer` collects a value from each part with a monoid, which is the upward union. GHC's implicit parameters bind `?x` for an expression and the nearest binding wins (from memory).

These are dynamic scoping, the same as context in UI frameworks. D3's scale variables are lexical scoping.

[mtl](https://hackage.haskell.org/package/mtl/docs/Control-Monad-Reader.html), [implicit parameters](https://downloads.haskell.org/ghc/latest/docs/users_guide/exts/implicit_parameters.html)

### What the precedent says

- Every UI framework and Typst scope a value to a subtree, and the nearest ancestor that sets it wins. The statement sits on the subtree that starts the scope, not on its parent. CSS counters are the closest case, because `counter-reset` creates a new counter for the subtree.
- Only SwiftUI preferences and attribute grammars name both directions. A scale needs both, so GoFish's scope rule is a rule about where an upward union stops and a downward fit restarts.
- Visualization libraries put the statement on the composition (ggplot2, Vega-Lite) or on named scales (D3, Plotly, matplotlib). The composition form is all children or none. The named form is the only one that reaches groups that are not subtrees.

## Four approaches

The approaches differ in where the statement lives. Each is shown on the lake pictures, the bar panels and the colors. A second, separate choice is what the statement names, a unit or a channel, and it comes after the four. The examples key by unit.

### A. A scope is a chart

A nested `chart` states which scales it owns. Everything not named is shared with the chart around it. This is the shape of CSS counters and React providers, where the subtree says that it starts a scope.

```js
// Each lake is a chart that owns its size scale.
const lake = chart({ scales: { r: "independent" } })
  .flow(
    circleLake,
    pack({ by: "species", spacing: 2 }),
    circleSpecies,
    pack({ spacing: 1 })
  )
  .mark(circle({ r: "r", fill: "species" }));

chart(hauls, { w: 360, h: 360 })
  .flow(pack({ by: "lake", spacing: 3 }))
  .mark(lake);
```

```python
lake = (
    chart(scales={"r": "independent"})
    .flow(
        circle_lake,
        pack(by="species", spacing=2),
        circle_species,
        pack(spacing=1),
    )
    .mark(circle(r="r", fill="species"))
)
chart(hauls, w=360, h=360).flow(
    pack(by="lake", spacing=3)
).mark(lake)
```

![Each lake on its own scale](img/pl-scope-independent-v5.png)

_Render of the stand-in on the prototype, which draws the same picture._

```js
chart(unevenCatch, { w: 640, h: 150 })
  .flow(spread({ by: "lake", dir: "x", spacing: 12 }))
  .mark(
    chart({ scales: "independent" })
      .flow(pack({ spacing: 2 }))
      .mark(circle({ r: "r", fill: "species" }))
  );
```

![Row of lakes each on its own scale](img/pl-scope-row-independent-v5.png)

_Render of the stand-in on the prototype._

```js
// Shared, the default. Every panel's rain is one
// unit, so one domain.
chart(rain, { w: 520, h: 160 })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(
    chart()
      .flow(spread({ by: "quarter", dir: "x" }))
      .mark(rect({ h: "rain" }))
  );
```

![Bar panels on one scale](img/sketch-bars-shared.png)

_Sketch._

```js
chart(rain, { w: 520, h: 160 })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(
    chart({ scales: { rain: "independent" } })
      .flow(spread({ by: "quarter", dir: "x" }))
      .mark(rect({ h: "rain" }))
  );
```

```python
chart(rain, w=520, h=160).flow(
    spread(by="station", dir="x", spacing=40)
).mark(
    chart(scales={"rain": "independent"})
    .flow(spread(by="quarter", dir="x"))
    .mark(rect(h="rain"))
)
```

![Bar panels each with its own y](img/sketch-bars-independent.png)

_Sketch._

```js
chart(readings)
  .flow(spread({ by: "panel", dir: "x", spacing: 40 }))
  .mark(
    chart({ scales: { temp: "independent" } })
      .flow(spread({ by: "cell", dir: "x" }))
      .mark(rect({ w: 32, h: 32, fill: "temp" }))
  );
```

![Color strips, shared and per panel](img/sketch-colors.png)

_Sketch. The lower half is this code._

The default is written out as below. The render root has no chart around it, so it owns every scale.

```js
// What an omitted option means. Every nested chart
// shares with the chart around it.
chart({ scales: "shared" });
```

```python
chart(scales="shared")
```

A chart can own a scale while its siblings share, e.g., a zoomed inset.

```js
// One panel of three owns its x scale, a zoomed
// inset beside two panels that compare.
spread({ dir: "x", spacing: 24 }, [
  chart(before)
    .flow(scatter({ x: "t", y: "v" }))
    .mark(circle()),
  chart(detail, { scales: { t: "independent" } })
    .flow(scatter({ x: "t", y: "v" }))
    .mark(circle()),
  chart(after)
    .flow(scatter({ x: "t", y: "v" }))
    .mark(circle()),
]);
```

- **Desugars to:** the chart node becomes a space root for the units it names, in the keyed domain table, the way a coordinate transform is one today for every unit. Where its content carries data it solves σ (`isScope`). The prototype's `SharingPlan.spaces` is this rule set on a parent for all its children, and under A it is set on the child. One change is needed. The table keys a space root per axis today, and A keys it per unit.
- **Position, size and color:** alike. The same chart option names a position unit, a size unit or a color unit. Color moves from the one map per render into the keyed table, which is the one engine change A needs beyond the per-unit key.
- **`createOperator`:** nothing to do. The scope is the chart above the operator, so a user operator's `place` gets `scales.r` from the nearest scope, as it does now.
- **Axes and legends:** the chart that owns a scale draws its guide. This is the rule the `axes` option already states, "a chart nested in another reads its own option and draws only the axes of the domains it owns". A shared scale's guide is drawn by its owner, and a panel may draw a copy of it (\#1056 splits the owner of a scale from the node that draws an axis).
- **Overlap:** `frame({ coord: Coord.linear() })` is exactly `chart({ scales: "independent" })`, so the frame form is defined by that rewrite and its use as an opt-out goes away. A `coord` on a chart already starts a space for both axes, which is a chart owning its position scales. `normalize` overlaps in a small, degenerate case. A pie per lake fills its circle either way, but normalizing changes the unit to a fraction of the total, so the axis says so.
- **Trade-offs:** it follows \#1056 ("nest a chart to start a new continuous space") and the rule that a coordinate transform lives only on a chart. One new option on one construct and no new term. In the flow form, the steps under the scope move into a nested chart in `.mark()`, which is longer than an option on the split. It cannot say a scope that is not a subtree.

### B. An option on the operator that splits

The stand-in. The operator that makes the children says whether they share, as ggplot2's `scales` and Vega-Lite's `resolve` do.

```js
chart(hauls, { w: 360, h: 360 })
  .flow(
    pack({
      by: "lake",
      spacing: 3,
      scales: { r: "independent" },
    }),
    circleLake,
    pack({ by: "species", spacing: 2 }),
    circleSpecies,
    pack({ spacing: 1 })
  )
  .mark(circle({ r: "r", fill: "species" }));
```

```python
chart(hauls, w=360, h=360).flow(
    pack(by="lake", spacing=3, scales={"r": "independent"}),
    circle_lake,
    pack(by="species", spacing=2),
    circle_species,
    pack(spacing=1),
).mark(circle(r="r", fill="species"))
```

![Each lake on its own scale](img/pl-scope-independent-v5.png)

_Render. This is the stand-in itself._

```js
chart(rain, { w: 520, h: 160 })
  .flow(
    spread({
      by: "station",
      dir: "x",
      spacing: 40,
      scales: { rain: "independent" },
    }),
    spread({ by: "quarter", dir: "x" })
  )
  .mark(rect({ h: "rain" }));
```

```js
// What an omitted option means, on every operator
// that has children.
spread({ by: "station", dir: "x", scales: "shared" });
```

![Bar panels each with its own y](img/sketch-bars-independent.png)

_Sketch._

- **Desugars to:** `SharingPlan.spaces` for every child (`withScaleSharing`), as built.
- **Position, size and color:** alike, as in A.
- **`createOperator`:** the factory adds the option to every operator, as the prototype does.
- **Axes and legends:** each child owns its scales but is not a chart, so which node draws its axis needs a new rule.
- **Overlap:** B on a parent is exactly A on each of its children, so it is sugar for A. Every operator with children takes the option, which is the spread of scope options across operators that the coordinate rule asked to avoid ("giving group() a bunch of options cuts against that").
- **Trade-offs:** short in the flow form. All children or none, so the inset cannot be said. It is the Vega-Lite shape Josh is skeptical of.

### C. Scales are values the author names

The D3 shape. The author makes a scale value and passes it to the channels that use it. Parts that get the same value share.

```js
// One scale value per station, made in the mark
// function, so each panel has its own.
chart(rain, { w: 520, h: 160 })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark((d) => {
    const y = Scale.linear();
    return chart(d)
      .flow(spread({ by: "quarter", dir: "x" }))
      .mark(rect({ h: field("rain").scale(y) }));
  });
```

```python
def panel(d):
    y = Scale.linear()
    return (
        chart(d)
        .flow(spread(by="quarter", dir="x"))
        .mark(rect(h=field("rain").scale(y)))
    )

chart(rain, w=520, h=160).flow(
    spread(by="station", dir="x", spacing=40)
).mark(panel)
```

![Bar panels each with its own y](img/sketch-bars-independent.png)

_Sketch._

```js
// What an omitted scale means, the one scale of
// the unit in this render.
rect({ h: field("rain").scale(Scale.of("rain")) });
```

```js
// Two renders on one page that share a y scale,
// the one case only values reach.
const y = Scale.linear();
chart(north)
  .flow(spread({ by: "month", dir: "x" }))
  .mark(rect({ h: field("rain").scale(y) }))
  .render(left);
chart(south)
  .flow(spread({ by: "month", dir: "x" }))
  .mark(rect({ h: field("rain").scale(y) }))
  .render(right);
```

- **Desugars to:** a scale value becomes one more key in the keyed domain table, next to the unit, and its scope is every part that uses it. Its fit is solved at the lowest node that holds every use.
- **Position, size and color:** alike, by passing a value to any channel.
- **`createOperator`:** a size channel needs a way to take a scale value.
- **Axes and legends:** drawn by the lowest node that holds every use, which can be far from where the author made the value.
- **Overlap:** it overlaps units in a large, partial way. A unit already names which values share a domain, and a scale value would name it a second way. That is the overlap the API rules warn against.
- **Trade-offs:** it reaches any grouping and two renders on one page. It puts the scale back in the author's hands, which GoFish moved onto the data type. A declared domain in the schema reaches two renders in the type's way (domains are types), once a continuous domain can be declared.

### D. A scale split by a data key, declared at the top

An environment form. The top chart states, for a unit, which data key splits its scale. Every part whose rows carry that key reads the scale for its value of the key, wherever the layout puts it. This is the essay's "independence is narrowing" (a group re-types its rows to a narrower domain) made into an option.

```js
// Declared once at the top, one rain scale per
// station, wherever its rows are drawn.
chart(rain, {
  w: 520,
  h: 160,
  scales: { rain: { per: "station" } },
})
  .flow(
    spread({ by: "station", dir: "x", spacing: 40 }),
    spread({ by: "quarter", dir: "x" })
  )
  .mark(rect({ h: "rain" }));
```

```python
chart(
    rain, w=520, h=160, scales={"rain": {"per": "station"}}
).flow(
    spread(by="station", dir="x", spacing=40),
    spread(by="quarter", dir="x"),
).mark(
    rect(h="rain")
)
```

![Bar panels each with its own y](img/sketch-bars-independent.png)

_Sketch._

```js
chart(hauls, {
  w: 360,
  h: 360,
  scales: { r: { per: "lake" } },
})
  .flow(
    pack({ by: "lake", spacing: 3 }),
    circleLake,
    pack({ by: "species", spacing: 2 }),
    circleSpecies,
    pack({ spacing: 1 })
  )
  .mark(circle({ r: "r", fill: "species" }));
```

```js
// What an omitted option means, one scale per
// unit, split by nothing.
chart(rain, { scales: { rain: { per: [] } } });
```

![Each lake on its own scale](img/pl-scope-independent-v5.png)

_Render of the stand-in, the same picture._

- **Desugars to:** the domain key becomes the unit plus the value of the split key. The fit is solved at the lowest sized node that holds every row of one group.
- **Position, size and color:** alike.
- **`createOperator`:** nothing to do.
- **Axes and legends:** each panel draws a copy of the scale of its group. When one panel holds two groups, it needs two axes, a dual axis.
- **Overlap:** where each group is a subtree, D is A written at the top. Where it is not, D says something A cannot. A zoomed inset has no key that sets it apart, so D cannot say it and A can.
- **Trade-offs:** no nesting in the flow form and it reaches groups that are not subtrees. The scope is no longer visible in the tree, which is the cost Compose's guide names for `CompositionLocal`, since a part's behavior depends on a statement far above it.

## Does the statement name a unit or a channel?

This choice is separate from where the statement lives. `scales: { y: "independent" }` names a channel, as ggplot2 and Vega-Lite do. `scales: { rain: "independent" }` names a unit.

- The engine keys domains by unit, and the signed-off color ranges are keyed by unit too (`color: { Region: Color.palette(...) }`). Naming a unit matches both, so `scales: "independent"` is every unit and `scales: { rain: "independent" }` is one, the same shape as `color`.
- A unit separates a dual axis, with two units on y, one owned and one shared. A channel cannot.
- In a pack, the radius is on the x and y scale, so naming a channel would mean writing `x` and `y` to free a size. A unit names `r` directly.
- A channel is the name an author from ggplot2 or Vega-Lite expects, e.g., "free y".

## Josh's two questions

### Is the same size everywhere always right?

It is the right default and not always right. One size everywhere means the same amount looks the same everywhere, which is the expressiveness principle the data type work follows. A scale for each part breaks that without warning. \#1056's example is a weather station that started in 2019, whose panel silently starts its x axis there. ggplot2, Vega-Lite's facets and Plot all share by default.

The counterexamples are of three kinds, and only one needs a scope.

- **A scope.** The question is the shape inside each part, and the parts differ in level by a large factor, e.g., the desert station's seasons. Here an author wants an independent scale and says so.
- **A unit.** The row where Lake B's counts are 20 times larger is, as built, a different unit. Two units never share a domain in the keyed table, so stating the unit separates them with no scope.
- **A fraction.** "What share of each lake is each species" is a question about fractions. `normalize` answers it, and its unit says so on the axis.

So the default is shared for position, size and color, and independence is something an author writes.

### Is a scope tied to the tree?

Almost always. Every precedent from Typst and the UI frameworks is a subtree, and so is every example above. The hardest case found is a scale grouped by one key while the layout groups by another.

![Sketch. Rows by year, and a scale for each city across the rows.](img/sketch-hard-by-city.png)

```js
// A. The layout must group by city first, so that
// the chart for a city is a subtree.
chart(population)
  .flow(spread({ by: "city", dir: "x", spacing: 40 }))
  .mark(
    chart({ scales: { people: "independent" } })
      .flow(spread({ by: "year", dir: "y" }))
      .mark(rect({ w: "people", h: 30 }))
  );
```

```js
// D. The layout groups by year, and the scale
// still groups by city.
chart(population, { scales: { people: { per: "city" } } })
  .flow(
    spread({ by: "year", dir: "y", spacing: 40 }),
    spread({ by: "city", dir: "x", spacing: 40 })
  )
  .mark(rect({ w: "people", h: 30 }));
```

| Case                                                                             | A, a chart                                             | B, on the split    | C, values | D, a key                   |
| -------------------------------------------------------------------------------- | ------------------------------------------------------ | ------------------ | --------- | -------------------------- |
| The grid above                                                                   | Yes, by nesting city first. The picture is the same.   | Yes, the same way. | Yes.      | Yes, as drawn.             |
| Grouped bars, with a group per year, a bar per city inside, and a scale per city | No. The cities are not a subtree.                      | No.                | Yes.      | Yes, with two y axes.      |
| Panels 1 and 3 share, panel 2 is an inset                                        | Yes, panel 2 owns its scale.                           | No.                | Yes.      | No key sets panel 2 apart. |
| Two renders on one page share a scale                                            | No. Render them as one graphic, or declare the domain. | No.                | Yes.      | No.                        |

The grouped bar chart with a scale per city is a dual axis chart, which the principles page names as a chart that falls out of `layer`. A grouping by a key column is also what \#1122 asks for, where a column names the quantity each row measures, and a unit from a key column would give it a unit per city with no scope at all.

## The recommendation

**A, keyed by unit.** A nested chart starts a scope for the units it names, shared is the default and is written `scales: "shared"`, and the stand-in and the `frame` opt-out are deleted.

- It desugars into what exists. A space root per unit in the keyed table and `isScope` are the whole rule, and a coordinate transform is already the case where a node owns every unit (principles, "Why keep the core small").
- One construct holds it, the one that already holds the coordinate transform, the axes option and the color range. It is \#1056's lean, and it answers \#1129's open question 1 with a named opt-out.
- The statement sits on the subtree, as in every Typst and UI framework precedent, and the scope is visible in the tree. This matches Josh's prior that scales are scoped to subtrees.
- Position, size and color follow one rule, and a user operator gets it with no work.
- Keys are units, the same shape as the signed-off `color` option, with the same form in JS and Python.

**The runner-up is D.** It would become the pick if real gallery examples need a scale grouped by a key that is not a subtree, such as the grouped bars above. If it comes, `per` is a value of the same `scales` option on the top chart, and A's form stays as the subtree case. B is sugar for A and is not needed. C is rejected, because a unit already names what shares, and the case only C reaches, two renders on one page, is better served by declaring the domain on the column's type.

## Related issues

- **\#1056.** Is the chart the only root of a continuous space? It splits the owner of a scale from the node that draws its axis. This proposal is its answer for scales.
- **\#954.** Under middle alignment, each row got a scale of its own as a side effect, and the fix waits for this choice.
- **\#581.** Renaming the deleted `sharedScale` option to `scaleRoot`. Still open, and it closes with this.
- **\#1129.** Deleted `sharedScale`, keyed domains by unit, and left open which opt-out to name.
- **\#1114.** A size never splits a domain, and every sized node solves.
- **\#1122.** A unit from a key column, which covers some cases that look like scopes.
- **\#972 and \#967.** Area circles and fitting a pack to its bounds, where the size scale question came up.
- **\#1324 and \#1322.** Ranges for color and size scales, and legends. A size legend does not exist yet.
- **\#1396.** Themes, where the same "nearest ancestor wins" shape is proposed for styling.
- **\#616.** `.layer()` and `resolve`, which treat a nested chart as a unit.

## Decisions

1.  Should the keys of `scales` be units (`rain`), as recommended, or channels (`y`)?
2.  Should a range stated on a nested chart, e.g., `color: { Region: Color.palette(...) }`, also make that chart own the scale, as the scale ranges sign-off suggested, or must ownership always be written in `scales`?
3.  Should D's `per` wait for a real example, as recommended, or be added now beside A?

The syntax to review:

```js
chart(rain, { w: 520, h: 160 })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(
    chart({ scales: { rain: "independent" } })
      .flow(spread({ by: "quarter", dir: "x" }))
      .mark(rect({ h: "rain" }))
  );
```
