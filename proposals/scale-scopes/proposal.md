# Scale scopes

This proposal came out of [Layouts in User Space](https://claude.ai/artifact/JDLfHPePJ1GkP6GuVjXDHg), where a nested pack showed that the engine has no way to say which parts of a visualization share a scale.

## Summary

- Every part of a visualization shares one scale per unit by default, for position, size and color alike, because the same size should mean the same amount everywhere.
- A nested `chart` starts a scope of its own for the units it names, e.g., `chart({ scales: { rain: "independent" } })`. It solves those scales from its own data and draws their axes and legends.
- This replaces the stand-in `scales: "independent"` on `pack`, `spread` and `createOperator`, and the `frame({ coord: Coord.linear() })` workaround on main.
- <span class="new">Added 2026-12-04, after Josh's note</span> A scale has two halves, and each half has its own owner. `scales` owns the domain. A stated size or range owns the fit. The grouped bar chart with missing keys needs this split, and today's engine already works this way for the fit.
- <span class="new">Added 2026-12-04, after Josh's note</span> Ordinal domains, the lists of keys, should be shared by unit as continuous ones are. Today each spread keeps its own keys.
- <span class="decided">Decided 2026-12-04</span> The keys of `scales` are units, and the split by a data key waits for a real example. Unit keys fail on one case on this page, a column that drives both position and color, and "A fork for unit keys" shows the failure and two ways to fix it.

The runner-up is a scale split by a data key, written once at the top, e.g., `scales: { rain: { per: "station" } }`. It is the only approach here that handles a scope that is not a subtree. The recommendation says what would make it the pick. Nothing here is built. The pack pictures are real renders from the prototype branch, and every other picture is a hand-made sketch, labeled as one.

## What Josh asked

He wrote this after the prototype showed that the built-in nested pack put every level on one size scale, while a user operator fit each group to its own box.

> seems like this is a bigger issue about how to treat scale scopes... not limited to just this. either behavior might be what you want I think? well maybe having the fish being the same size is always correct? I'm not sure. I could believe there are counterexamples

He also wrote this about the stand-in option `scales: "independent"`.

> we should do an api-proposal on this and try to separate it out from the main problem we're focused on here. I'm particularly interested in any precedent there is around scopes or theming in typst and ui component frameworks. My prior is to be skeptical of the vega-lite way of specifying it b/c from a gofish perspective it seems to be more tightly connected to the tree hierarchy (scales are scoped to subtrees) than is expressible in vega-lite

<span class="new">Added 2026-12-04, after Josh's note</span> After the first version of this page he wrote this.

> another example I'd like you to consider is a grouped bar chart where some of the bars are missing keys and others aren't

He also answered the three decisions. The keys of `scales` are units, and `per` waits for a real example. On whether a range stated on a nested chart makes that chart own the scale, he wrote this.

> good question worth closer inspection. I want to see some examples

"Grouped bars where some groups lack keys" and "Does stating a range make a chart own the scale?" answer these two notes.

His first notes raise these questions, and this page answers each.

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

<span class="decided">Decided 2026-12-04</span> Units. The reasons below are the ones the decision rests on. "A fork for unit keys" tests the rule on the grouped bars, where it fails for one column on two channels.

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

| Case                                                                                                                                                                       | A, a chart                                                                                 | B, on the split                                     | C, values                                                   | D, a key                      |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------ | --------------------------------------------------- | ----------------------------------------------------------- | ----------------------------- |
| The grid above                                                                                                                                                             | Yes, by nesting city first. The picture is the same.                                       | Yes, the same way.                                  | Yes.                                                        | Yes, as drawn.                |
| Grouped bars, with a group per year, a bar per city inside, and a scale per city                                                                                           | No. The cities are not a subtree.                                                          | No.                                                 | Yes.                                                        | Yes, with two y axes.         |
| Grouped bars where some groups lack keys, each group with only its own keys, and one color per key everywhere <span class="new">Added 2026-12-04, after Josh's note</span> | No, not with one word. `scales: { key: "independent" }` splits the fill too. See the fork. | No, for the same reason. The stand-in throws today. | Yes. A band scale value per group, and fill never reads it. | No, for the same reason as A. |
| Panels 1 and 3 share, panel 2 is an inset                                                                                                                                  | Yes, panel 2 owns its scale.                                                               | No.                                                 | Yes.                                                        | No key sets panel 2 apart.    |
| Two renders on one page share a scale                                                                                                                                      | No. Render them as one graphic, or declare the domain.                                     | No.                                                 | Yes.                                                        | No.                           |

The grouped bar chart with a scale per city is a dual axis chart, which the principles page names as a chart that falls out of `layer`. A grouping by a key column is also what \#1122 asks for, where a column names the quantity each row measures, and a unit from a key column would give it a unit per city with no scope at all.

## Grouped bars where some groups lack keys <span class="new">Added 2026-12-04, after Josh's note</span>

A grouped bar chart has an outer spread by group and an inner spread by key. Here there are four groups and four keys, a to d. South has no c, and West has only b and c. The height is a value and the fill is the key.

```js
// Four groups, keys a to d. South has no c, and West has only b and c.
const sales = [
  { group: "North", key: "a", value: 5 },
  { group: "North", key: "b", value: 8 },
  { group: "North", key: "c", value: 6 },
  { group: "North", key: "d", value: 3 },
  { group: "South", key: "a", value: 7 },
  { group: "South", key: "b", value: 4 },
  { group: "South", key: "d", value: 6 },
  { group: "East", key: "a", value: 3 },
  { group: "East", key: "b", value: 6 },
  { group: "East", key: "c", value: 9 },
  { group: "East", key: "d", value: 5 },
  { group: "West", key: "b", value: 7 },
  { group: "West", key: "c", value: 4 },
];
```

An author may want one of three pictures.

- **Picture 1, a shared list of keys.** Every group has a slot for every key. A missing bar leaves a gap, a key sits at the same place in every group, and every bar has one width.
- **Picture 2a, a list of keys for each group, one bar width.** Each group lays out only its own keys, with no gaps. Every bar has one width, so a group with fewer keys is narrower.
- **Picture 2b, a list of keys for each group, one group width.** Each group lays out only its own keys and every group has one width, so a group with fewer keys has wider bars.

In every picture the fill is the same color for the same key in every group, so the color scale stays shared. Only the inner position changes.

### What GoFish draws today

These are real renders of today's API, from `stories/_proposals/ScaleScopes.stories.tsx`. Today's GoFish can draw all three pictures, but each takes a different trick.

![Grouped bars with a gap where each missing key would be](img/gb-filled-rows.png)

_Picture 1. Render, with a 0 filled in for every missing row. The axis lists c under South with no bar._

![Grouped bars with no gaps, every bar one width, West narrower](img/gb-today.png)

_Picture 2a. Render of the plain spec, which is what GoFish draws by default._

![Grouped bars with no gaps, every group one width, West's bars wide](img/gb-fixed-group-width.png)

_Picture 2b. Render, with `w: 80` on the inner spread._

```js
// Today. Picture 2a.
chart(sales, {
  w: 420,
  h: 220,
  color: Color.palette("tableau10"),
})
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

```js
// Today, picture 1: fill in a 0 for every missing key in the data.
const filled = groups.flatMap((group) =>
  keys.map(
    (key) =>
      sales.find((r) => r.group === group && r.key === key) ?? {
        group,
        key,
        value: 0,
      }
  )
);
chart(filled, {
  w: 420,
  h: 220,
  color: Color.palette("tableau10"),
})
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

```js
// Today, picture 2b: a literal width on the inner spread.
chart(sales, {
  w: 420,
  h: 220,
  color: Color.palette("tableau10"),
})
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0, w: 80 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

The default is picture 2a, and its two halves come from two places.

- **The list of keys is per group.** The inner spread's split groups only the rows it is given, which are one group's rows (`Map.groupBy(rows, ...)`, `datumProjection.ts:757`). The spread folds an ordinal space over those keys only (`distributeSpaceFold`, `constraints/distribute.ts:598` and `:675`). The keyed domain table skips any space that is not continuous (`keyedDomains.ts:135`), so no union of keys across groups is ever made.
- **The bar width is shared.** A bar with no width fills its slot, and a node that fills a share claims one σ of the scope around it (`_node.ts:1825`). Every bar is in the root's scope, so the root solves one σ for all 13 bars, (420 − 3 × 24) / 13 = 26.8 px (`solveScope`, `solver/scopes.ts:569`). A literal `w` makes the inner spread a sized node, which solves its own σ (`isScope`, `_node.ts:1957`). That is picture 2b.

Other things an author would try today, and what they draw.

- Declaring the key's levels in the schema draws picture 2a again. The levels reorder the keys a group has and add no slot (`datumProjection.ts:758`).
- A nested chart around the inner spread draws picture 2a again, with a "key" axis title under each group. Nesting a chart does not split or join anything here.
- A literal bar width, `rect({ w: 20 })`, draws picture 2a with 20 px bars and leaves the rest of the width empty.
- `size: field("key").count()` on the outer spread draws picture 2a, the same as the default, because the default already sizes a group by its count of bars.
- The prototype's stand-in, `scales: "independent"` on the outer spread, throws. It frees every unit, so each group also gets its own value scale on y, and the group has no claim for it.
- `frame({ coord: Coord.linear() })` is not in the public API on this branch (`Coord` has no `linear`), so I did not try it.

```js
// Declared levels reorder the keys a group has. They add no slot.
chart(sales, {
  w: 420,
  h: 220,
  schema: {
    key: Unit({
      domain: Domain.discrete(["a", "b", "c", "d"]),
    }),
  },
})
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

```js
// The prototype's stand-in on the outer spread throws:
// "layer: axis 1 has a continuous type but no size claim."
spread({
  by: "group",
  dir: "x",
  spacing: 24,
  scales: "independent",
});
```

![The same as the default: no gaps](img/gb-declared-levels.png)

_Render with declared levels. It is the same as the default._

The fill stays one color per key in all of these, because color is one map per render.

### Each approach on the three pictures

The code below assumes the change "Ordinal scales and the two halves" proposes, that a list of keys is shared by unit like a continuous domain. Without it, picture 1 needs the filled rows under every approach.

| Picture                             | A, a chart                                                            | B, on the split                                                                | C, values                                              | D, a key                                                      |
| ----------------------------------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------ | ------------------------------------------------------ | ------------------------------------------------------------- |
| 1, shared keys                      | Nothing written.                                                      | Nothing written.                                                               | One band scale value for every group.                  | Nothing written.                                              |
| 2a, keys per group, one bar width   | `chart({ scales: { key: "independent" } })`, but the fill splits too. | `scales: { key: "independent" }` on the outer spread, and the fill splits too. | A band scale value made per group. Color is untouched. | `scales: { key: { per: "group" } }`, and the fill splits too. |
| 2b, keys per group, one group width | The same, plus `w: 80` on the nested chart.                           | The same, plus `w: 80` on the inner spread.                                    | The same, plus `w: 80`.                                | The same, plus `w: 80` on the inner spread.                   |

```js
// A, picture 1. Nothing written: the key's domain is shared
// by unit, so every group has a slot for every key.
chart(sales, { w: 420, h: 220 })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }))
  .mark(
    chart()
      .flow(spread({ by: "key", dir: "x", spacing: 0 }))
      .mark(rect({ h: "value", fill: "key" }))
  );
```

![Picture 1](img/gb-filled-rows.png)

_Picture 1. The render with filled rows draws the same picture._

```js
// A, picture 2a, as the unit rule reads it. The group owns
// the unit "key", and fill reads "key" too, so each group
// also gets its own color domain: West's b takes the first
// color. This is the failure.
chart(sales, { w: 420, h: 220 })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }))
  .mark(
    chart({ scales: { key: "independent" } })
      .flow(spread({ by: "key", dir: "x", spacing: 0 }))
      .mark(rect({ h: "value", fill: "key" }))
  );
```

![Picture 2a](img/gb-today.png)

_Picture 2a, the picture the author wants here. The render is today's default. Under the unit rule as written, West's b and c would take the first two colors instead._

```js
// A, picture 2b. The domain as in 2a, and a size on the
// group, so it fits its own band width.
chart({ w: 80, scales: { key: "independent" } })
  .flow(spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));
```

![Picture 2b](img/gb-fixed-group-width.png)

_Picture 2b. The render uses today's `w: 80`._

```js
// B, picture 2a. The same failure as A: the option names
// the unit, and fill reads the same unit.
chart(sales, { w: 420, h: 220 })
  .flow(
    spread({
      by: "group",
      dir: "x",
      spacing: 24,
      scales: { key: "independent" },
    }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

```js
// C. A band scale is a value. One value for every group is
// picture 1.
const slots = Scale.band();
spread({ by: "key", dir: "x", spacing: 0, scale: slots });
// A value made in the mark function, one per group, is
// picture 2a. fill never reads it, so color stays shared.
chart(sales, { w: 420, h: 220 })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }))
  .mark((d) =>
    chart(d)
      .flow(
        spread({
          by: "key",
          dir: "x",
          spacing: 0,
          scale: Scale.band(),
        })
      )
      .mark(rect({ h: "value", fill: "key" }))
  );
```

```js
// D, picture 2a. The same failure as A: per names the unit.
chart(sales, {
  w: 420,
  h: 220,
  scales: { key: { per: "group" } },
})
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

C is the only approach that draws picture 2a as asked, because it names a scale and not a unit. A, B and D all name the unit "key", and the position and the fill both read it. B also has nowhere to put the size, because its option is on the outer spread and the size is on the inner one.

### Precedent for this example

#### ggplot2 `position_dodge` and `position_dodge2`

```r
ggplot(sales, aes(group, value, fill = key)) +
  geom_col(position = position_dodge2(preserve = "single"))
```

**Default:** picture 2b. The `preserve` option asks "Should dodging preserve the "total" width of all elements at a position, or the width of a "single" element?" The default is total, so a group with fewer bars has wider ones.

**The others:** `preserve = "single"` draws one bar width, which is picture 2a. `position_dodge2` centers the narrower group, and `position_dodge` does not (from memory). Neither leaves a gap at a missing key, so picture 1 needs the missing rows filled in, e.g., with `tidyr::complete` (from memory).

[source](https://ggplot2.tidyverse.org/reference/position_dodge.html)

#### ggplot2 `facet_grid(scales, space)`

```r
ggplot(sales, aes(key, value, fill = key)) + geom_col() +
  facet_grid(cols = vars(group), scales = "free_x", space = "free_x")
```

**Default:** picture 1. With a panel per group and the key on x, `scales = "fixed"` gives every panel every key.

**The others:** `scales = "free_x"` gives each panel only its keys in panels of one size, which is picture 2b. Adding `space = "free_x"` makes "their width ... proportional to the length of the x scale", which is picture 2a. The page says the space option "has no effect unless the appropriate scales also vary". This is the one precedent that names both halves, the domain in `scales` and the fit in `space`.

[source](https://ggplot2.tidyverse.org/reference/facet_grid.html)

#### Vega-Lite `xOffset`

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

**Default:** picture 1. The offset is a band scale over every key in the view, so a missing key leaves a gap (from memory). The scale docs confirm that `xOffset` has a band scale of its own, with its own padding defaults.

**The others:** `resolve` works only between views, so in one view there is no list of keys per group. A facet by group with x by key and `resolve: { scale: { x: "independent" } }` draws picture 2b (from memory). I found no spelling of 2a.

[source](https://vega.github.io/vega-lite/docs/scale.html)

#### Observable Plot `fx`

```js
Plot.barY(sales, {
  fx: "group",
  x: "key",
  y: "value",
  fill: "key",
}).plot();
```

**Default:** picture 1. The x scale is shared across facets, so each facet has a band for every key (from memory; the facets page did not load).

**The others:** none, since there is no scale per facet (from memory).

[source](https://observablehq.com/plot/features/facets)

#### Plotly `barmode="group"`

```python
fig = px.bar(
    sales, x="group", y="value", color="key", barmode="group"
)
```

**Default:** picture 1. Each key is a trace with a fixed offset in every group, so a missing value leaves a gap (from memory; the bar chart page does not say). "Bars that have the same `offsetgroup` will share the same position on the axis."

**The others:** none built in (from memory).

[source](https://plotly.com/python/bar-charts/)

Plot, Vega-Lite and Plotly draw picture 1 by default, ggplot2's dodge draws 2b, and GoFish today draws 2a. Only ggplot2 draws all three, and its facets name the domain and the fit with two options.

## Ordinal scales, and the two halves of a scale <span class="new">Added 2026-12-04, after Josh's note</span>

\#1056's question 4 asks this. "Ordinal spaces are created by each spread today. Does the rule apply only to continuous spaces, or to ordinal spaces too?" The grouped bars answer it half by half.

- **The fit already follows the rule.** An ordinal scale's fit is its band width, and the engine solves it as one σ per scope, the same σ it solves for a continuous axis. A sized node owns its band width as it owns a continuous fit. So pictures 2a and 2b differ only in the fit, and a size already says which one.
- **The domain does not.** A continuous domain is shared by unit across the render. An ordinal domain is made by each spread from its own rows and never shared. So today the defaults are opposite for the two kinds, shared for a continuous domain and independent for a list of keys.

The proposal's answer is that the rule applies to ordinal spaces too. A list of keys joins the keyed domain table, keyed by the unit of the `by` column, and is shared by default. Then the plain spec draws picture 1, as Plot, Vega-Lite and Plotly do, and picture 2a is written. This changes today's default, so every story whose groups lack some keys would draw gaps. I did not check which stories those are.

It also answers whether one word must cover both halves. It does not. `scales` owns the domain, and a stated size owns the fit, as ggplot2 splits them into `scales` and `space`. Picture 2a is the domain alone, and 2b is the domain plus a size. A shared list of keys with a band width per group is a size alone, and it looks like picture 1 when the groups have the same number of keys. The next sections test the same split on colors and sizes.

## A fork for unit keys <span class="new">Added 2026-12-04, after Josh's note</span>

The decided rule fails on picture 2a. The column "key" is read by the inner position and by the fill. The author wants the position's list of keys per group and the color shared, so that b is orange in every group. `scales: { key: "independent" }` names the unit, so it frees both. Each group then colors its own keys from the start of the palette, and West's b takes the color North gives a. Writing a channel, `scales: { x: "independent" }`, would work here, but the keys are decided as units, so this page does not switch.

Two small designs fix it and keep unit keys.

**Fork 1. Name the kind under the unit.** A unit has one scale for each kind of channel that reads it, position, size and color. The value under the unit may name one of them. A bare `"independent"` stays every kind. This is a unit key with a channel family nested in it, and it adds one level to the option.

```js
// Fork 1. A unit has a position scale and a color scale,
// and the option can name one of them under the unit.
chart({ scales: { key: { position: "independent" } } })
  .flow(spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));
```

**Fork 2. A palette maps a level by the level.** With declared levels, a palette gives each level the color of its place in the declared list, in every scope. A group that owns "key" then still colors b as b, so nothing new is written. The cost is that each group owns its color scale and draws a legend of its own, and the fix works only where the levels are declared.

```js
// Fork 2. A palette maps a level to a color by the level,
// not by its place in a scope's domain. Declared levels fix
// that place for every scope, so a group that owns "key"
// still colors b as b. It still draws a legend of its own.
chart(sales, {
  schema: {
    key: Unit({
      domain: Domain.discrete(["a", "b", "c", "d"]),
    }),
  },
})
  .flow(spread({ by: "group", dir: "x", spacing: 24 }))
  .mark(
    chart({ scales: { key: "independent" } })
      .flow(spread({ by: "key", dir: "x", spacing: 0 }))
      .mark(rect({ h: "value", fill: "key" }))
  );
```

C draws this picture with no fork, because it names a scale and not a unit. Fork 1 is the part of C this case needs, written under a unit.

## Does stating a range make a chart own the scale? <span class="new">Added 2026-12-04, after Josh's note</span>

The scale ranges sign-off (\#1324) made `color: Color.palette(...)` the range for every color mapping and `color: { Region: Color.palette(...) }` the range for one unit. It also signed off, in spirit, that "a nested chart that keys a unit owns an independent scale". That is rule (i) below. Josh was unsure when independence is needed and asked for cases. Size ranges are still open. The two rules are these.

- **Rule (i).** A range stated on a nested chart makes that chart own the scale, its domain and its fit, and draw its guide.
- **Rule (ii).** Ownership is only ever written in `scales`. A range stated on a chart that does not own the scale is an error when it differs from the owner's range, and nothing when it is the same.

Each example below is rain by quarter at three stations, where Station C has no Q1, unless it says otherwise. Renders are today's API, and sketches are labeled.

```js
// Rain by quarter at three stations. Station C has no Q1.
const panel = (s, opts) =>
  chart(at(s), { w: 120, h: 140, ...opts })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "quarter" }));
```

### (a) One panel states a different palette for the same unit

```js
// (a) Panel C states a different palette for "quarter".
spread({ dir: "x", spacing: 40 }, [
  panel("A", { color: Color.palette("tableau10") }),
  panel("B", { color: Color.palette("tableau10") }),
  panel("C", {
    color: Color.palette(["#222", "#555", "#888", "#bbb"]),
  }),
]);
```

![C's grey palette is ignored](img/range-other-palette.png)

_Render of today. The first palette to color a key wins, so C's grey palette is ignored and nothing says so._

![C in greys from the start of the palette, with its own legend](img/sketch-range-a-own.png)

_Sketch of rule (i). C owns its color scale. Its Q2 is the first grey, and it has a legend of its own._

![C in greys by the shared quarters, with its own legend](img/sketch-range-a-half.png)

_Sketch of the fit only. C's palette maps the shared list of quarters, so Q2 is the second grey in C as it is the second color in A._

Rule (ii) makes this an error that tells the author to write `scales: { quarter: "independent" }`. Two palettes for one unit mean two legends whichever rule holds. The author most likely wants C to look different and still mean the same quarters, which is the third picture. Rule (i) draws something close, but a key's place in C's palette depends on which keys C has. So the answer differs by half. The author wants the fit to change and the domain to stay shared.

### (b) Every panel restates the same palette

```js
// (b) Every panel restates the same palette. C comes first.
spread({ dir: "x", spacing: 40 }, [
  panel("C", { color: Color.palette("tableau10") }),
  panel("A", { color: Color.palette("tableau10") }),
  panel("B", { color: Color.palette("tableau10") }),
]);
```

```js
// (b) The palette stated once, on the chart around the panels.
chart(rain, { color: Color.palette("tableau10") })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(
    chart()
      .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
      .mark(rect({ h: "rain", fill: "quarter" }))
  );
```

![Q1 and Q2 share a color, and the legend lists both](img/range-same-palette.png)

_Render of today. Each chart assigns colors by its own list of keys, into one shared map. C gives Q2 the first color, then A gives Q1 the first color too, so Q1 and Q2 are both blue in one legend. This is a bug today._

![C's Q2 is blue and A's Q1 is blue, with two legends](img/sketch-range-b-own.png)

_Sketch of rule (i). Each panel owns its list of keys, so C's Q2 has the color of A's Q1, and there are two legends._

![One color per quarter in every panel](img/range-stated-once.png)

_Render of the palette stated once. This is what rule (ii) draws for the restated spec._

Rule (ii) wins. An author who repeats a palette, e.g., in a helper that makes each panel, means one palette. Rule (i) silently splits the domain, so a color means different quarters in different panels. Restating the fit changes nothing, so both halves stay shared.

### (c) A size range on one panel

```js
// (c) A small inset states radii of 2 to 10 px for "count".
// Size.range is a placeholder: the size family is open (#1324).
spread({ dir: "x", spacing: 40 }, [
  chart(lakeA)
    .flow(scatter({ by: "id", x: "x" }))
    .mark(circle({ area: "count" })),
  chart(lakeB)
    .flow(scatter({ by: "id", x: "x" }))
    .mark(circle({ area: "count" })),
  chart(inset, { size: { count: Size.range(2, 10) } })
    .flow(scatter({ by: "id", x: "x" }))
    .mark(circle({ area: "count" })),
]);
```

![Sketch. The top row keeps the shared counts and gives the inset smaller dots. The bottom row is rule (i), where 8 in the inset is as large as 40 in Lake A.](img/sketch-range-c.png)

Rule (ii) makes this an error, since only one size range can hold for one scale. A small inset that asks for small dots most likely wants smaller dots for the same counts, the top row. The bottom row is what `scales: { count: "independent" }` should draw, and the author should say so. So again the fit changes and the domain stays shared. Neither size row can be rendered today, because the size family is open.

### (d) A position range: one panel states its own height

```js
// (d) Panel C states a smaller height. Today this is a node
// with a size of its own, so it solves its own σ.
spread({ dir: "x", spacing: 40, alignment: "end" }, [
  panel("A", { color: Color.palette("tableau10") }),
  panel("B", { color: Color.palette("tableau10") }),
  panel("C", { color: Color.palette("tableau10"), h: 60 }),
]);
```

![C is 60 px tall with an axis from 0 to 100](img/range-panel-height.png)

_Render of today. C solves its own σ for 60 px over the shared domain, 0 to 100._

![C is 60 px tall with an axis from 0 to 8](img/sketch-range-d-own.png)

_Sketch of rule (i) for position. C owns its domain too, 0 to 8._

A size is the range of a position scale, and today it is already half of rule (i). A node with a size of its own solves its own σ, so it owns the fit, and its domain stays the shared one. This is the "fit only" rule, built and in use, and it is what makes small multiples of different sizes line up on their values. Full rule (i) would make every sized panel own its domain too, which no one would want from a size.

### (e) A default at the top, overridden in one panel

```js
// (e) A default at the top, overridden in one panel.
chart(rain, { color: Color.palette("tableau10") })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark((d) =>
    chart(
      d,
      d[0].station === "C"
        ? {
            color: Color.palette(["#222", "#555", "#888", "#bbb"]),
          }
        : {}
    )
      .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
      .mark(rect({ h: "rain", fill: "quarter" }))
  );
```

```typ
#set text(fill: blue)
#block[
  #set text(fill: blue)  // restated: nothing changes
  #set text(fill: gray)  // overridden: this block only
]
```

```css
.chart {
  --bar: steelblue;
}
.panel {
  --bar: steelblue;
} /* restated: no change */
.panel.c {
  --bar: gray;
} /* overridden: this subtree */
```

![C in greys by the shared quarters](img/sketch-range-a-half.png)

_Sketch. The override draws the same picture as (a) under the fit-only rule._

This is a theme. In Typst, a `set` rule that restates the value in effect changes nothing, and one that differs applies to its block only. CSS custom properties work the same way for a subtree. Neither has a domain, so both only ever restate a fit. Read as a theme, a palette on a nested chart is a fit for its subtree, which is the third picture of (a) and the restated case of (b) together. Rule (i) is not how either system treats a restated value.

### What the examples say

- (a) A different palette. The fit changes, the domain stays shared.
- (b) The same palette restated. Rule (ii), both halves shared.
- (c) A size range on an inset. The fit changes, the domain stays shared.
- (d) A panel's own height. Today already the fit only, and correct.
- (e) A theme override. The fit only, as in Typst and CSS.

Rule (i) is never the picture an author most likely wants, and rule (ii) turns (a) and (c) into errors that have a reasonable meaning. The rule the examples point to is a third one. Ownership follows the half. A stated range restates the fit for the chart's subtree and never splits the domain, and the domain splits only in `scales`. This narrows the in-spirit sign-off. Keying a unit in `color` sets how that unit is drawn below the chart, and owning the unit's values is written in `scales`. It is the same split as size and `scales` on the grouped bars.

```js
// The rule this page recommends. A stated palette or size
// sets the fit for the chart's subtree, over the domain of
// the scope around it. Owning the domain is written in scales.
chart(at("C"), {
  color: Color.palette(["#222", "#555", "#888", "#bbb"]),
}); // fit only
chart(at("C"), { scales: { quarter: "independent" } }); // domain and fit
```

## The recommendation

**A, keyed by unit.** A nested chart starts a scope for the units it names, shared is the default and is written `scales: "shared"`, and the stand-in and the `frame` opt-out are deleted.

- It desugars into what exists. A space root per unit in the keyed table and `isScope` are the whole rule, and a coordinate transform is already the case where a node owns every unit (principles, "Why keep the core small").
- One construct holds it, the one that already holds the coordinate transform, the axes option and the color range. It is \#1056's lean, and it answers \#1129's open question 1 with a named opt-out.
- The statement sits on the subtree, as in every Typst and UI framework precedent, and the scope is visible in the tree. This matches Josh's prior that scales are scoped to subtrees.
- Position, size and color follow one rule, and a user operator gets it with no work.
- Keys are units, the same shape as the signed-off `color` option, with the same form in JS and Python. <span class="decided">Decided 2026-12-04</span>
- <span class="new">Added 2026-12-04, after Josh's note</span> Lists of keys are shared by unit too. They join the keyed domain table, so the plain grouped bar chart draws gaps for missing keys, as Plot, Vega-Lite and Plotly do.
- <span class="new">Added 2026-12-04, after Josh's note</span> Ownership follows the half. `scales` owns the domain. A stated size or range owns only the fit, for the chart's subtree. Today's sized nodes already work this way for position.

**The runner-up is D.** <span class="decided">Decided 2026-12-04</span> It waits for a real example. It would become the pick if real gallery examples need a scale grouped by a key that is not a subtree, such as the grouped bars with a scale per city above. If it comes, `per` is a value of the same `scales` option on the top chart, and A's form stays as the subtree case. B is sugar for A and is not needed. C is rejected, because a unit already names what shares, and the case only C reaches, two renders on one page, is better served by declaring the domain on the column's type.

<span class="new">Added 2026-12-04, after Josh's note</span> The grouped bars with missing keys are a second case only C reaches today, one column whose position is per group and whose color is shared. C stays rejected, and Fork 1 takes the one part of it this case needs.

## Related issues

- **\#1056.** Is the chart the only root of a continuous space? It splits the owner of a scale from the node that draws its axis. This proposal is its answer for scales, and "Ordinal scales, and the two halves of a scale" answers its question 4.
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

<span class="decided">Decided 2026-12-04</span> The keys of `scales` are units, and D's `per` waits for a real example.

<span class="new">Added 2026-12-04, after Josh's note</span> These are open.

1.  Should a stated range own only the fit, as "Does stating a range make a chart own the scale?" recommends? A palette or size on a nested chart then changes how its subtree draws the scale over the shared domain, as a size does for position today, and only `scales` splits the domain. This replaces the in-spirit sign-off that a chart keying a unit owns the scale. Examples (a) to (e) are the evidence.
2.  When one column is read by position and by color, as in the grouped bars, how does an author free one of them? Fork 1 names the kind under the unit, `scales: { key: { position: "independent" } }`. Fork 2 adds nothing and colors declared levels the same in every scope.
3.  Should lists of keys be shared by unit by default, so the plain grouped bar chart with missing keys draws gaps (picture 1) instead of today's picture 2a?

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

```js
// A, picture 2a, as the unit rule reads it. The group owns
// the unit "key", and fill reads "key" too, so each group
// also gets its own color domain: West's b takes the first
// color. This is the failure.
chart(sales, { w: 420, h: 220 })
  .flow(spread({ by: "group", dir: "x", spacing: 24 }))
  .mark(
    chart({ scales: { key: "independent" } })
      .flow(spread({ by: "key", dir: "x", spacing: 0 }))
      .mark(rect({ h: "value", fill: "key" }))
  );
```

```js
// Fork 1. A unit has a position scale and a color scale,
// and the option can name one of them under the unit.
chart({ scales: { key: { position: "independent" } } })
  .flow(spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));
```

```js
// The rule this page recommends. A stated palette or size
// sets the fit for the chart's subtree, over the domain of
// the scope around it. Owning the domain is written in scales.
chart(at("C"), {
  color: Color.palette(["#222", "#555", "#888", "#bbb"]),
}); // fit only
chart(at("C"), { scales: { quarter: "independent" } }); // domain and fit
```
