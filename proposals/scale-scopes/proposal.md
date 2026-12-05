# Scale scopes

This proposal came out of [Layouts in User Space](https://claude.ai/artifact/JDLfHPePJ1GkP6GuVjXDHg), where a nested pack showed that the engine has no way to say which parts of a visualization share a scale.

## Summary

- Every part of a visualization shares one scale per unit by default, for position, size and color alike, because the same size should mean the same amount everywhere.
- A nested `chart` starts a scope of its own for the units it names, e.g., `chart({ scales: { rain: "independent" } })`. It solves those scales from its own data and draws their axes and legends.
- This replaces the stand-in `scales: "independent"` on `pack`, `spread` and `createOperator`, and the `frame({ coord: Coord.linear() })` workaround on main.
- A scale has two halves, and each half has its own owner. `scales` owns the domain, and a stated size or range owns the fit. Today's engine already works this way for a size.
- Types cannot give every domain. The type gives what values are possible and what shares, the data in a scope gives the extent when the type declares none, and the view gives the fit and any override. `scales` speaks only to the last two, so it stays for continuous units.
- <span class="decided">Decided 2026-12-04</span> The keys of `scales` are units, and the split by a data key waits for a real example.
- <span class="decided">Decided 2026-12-04</span> A chart that states a range for a continuous scale, e.g., a color gradient or a size range, draws it over the extent shared with the charts around it. Only `scales` splits who shares values.
- <span class="decided">Decided 2026-12-04</span> A key's list of levels lives on its column's type, so grouped bars with missing keys leave gaps. The [Empty keys](https://claude.ai/artifact/XzhYspy4xH7kT5PznDxtnm) page has the rest of that question.

The runner-up is a scale split by a data key, written once at the top, e.g., `scales: { rain: { per: "station" } }`. It is the only approach here that handles a scope that is not a subtree. The recommendation says what would make it the pick. Nothing here is built. A picture captioned "Render" is a real render of today's API or of the prototype branch, and every other picture is a hand-made sketch, labeled as one.

## What Josh asked

He wrote this after the prototype showed that the built-in nested pack put every level on one size scale, while a user operator fit each group to its own box.

> seems like this is a bigger issue about how to treat scale scopes... not limited to just this. either behavior might be what you want I think? well maybe having the fish being the same size is always correct? I'm not sure. I could believe there are counterexamples

He also wrote this about the stand-in option `scales: "independent"`.

> we should do an api-proposal on this and try to separate it out from the main problem we're focused on here. I'm particularly interested in any precedent there is around scopes or theming in typst and ui component frameworks. My prior is to be skeptical of the vega-lite way of specifying it b/c from a gofish perspective it seems to be more tightly connected to the tree hierarchy (scales are scoped to subtrees) than is expressible in vega-lite

After the first version of this page he answered its decisions. The keys of `scales` are units, and `per` waits for a real example. On whether a range stated on a nested chart makes that chart own the scale, he wrote this.

> good question worth closer inspection. I want to see some examples

> I need to see code and output examples first to judge this

On "scales owns the domain", he wrote this.

> hmm... if we're going to start talking about domains we also have to consider the type system which intersects with domains a bit (although I think there was some evidence that types can't completely drive domains)

"Domains and types" answers that note, and every example in "Does stating a range make a chart own the scale?" has its code directly above its picture. After seeing the examples drawn again with declared levels, he chose the shared extent for a stated range. <span class="decided">Decided 2026-12-04</span>

<span class="new">Added 2026-12-04</span> Grouped bars with missing keys came up as an example here and grew into a question of its own. He asked for the split with this note.

> We're getting sidetracked again. This is a cool issue but also deserves its own artifact.

It is now the [Empty keys](https://claude.ai/artifact/XzhYspy4xH7kT5PznDxtnm) page, which has his notes on it. "Empty keys" below keeps only what was decided.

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

<span class="decided">Decided 2026-12-04</span> Units. The reasons below are the ones the decision rests on.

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

| Case                                                                                                          | A, a chart                                                                       | B, on the split    | C, values                                           | D, a key                   |
| ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------- | ------------------ | --------------------------------------------------- | -------------------------- |
| The grid above                                                                                                | Yes, by nesting city first. The picture is the same.                             | Yes, the same way. | Yes.                                                | Yes, as drawn.             |
| Grouped bars, with a group per year, a bar per city inside, and a scale per city                              | No. The cities are not a subtree.                                                | No.                | Yes.                                                | Yes, with two y axes.      |
| Grouped bars where some groups lack keys, each group with only its own keys, and one color per key everywhere | Yes, with no scope. `field("key").dropEmpty()` on the split, as in "Empty keys". | Yes, the same way. | Yes, the same way, or a band scale value per group. | Yes, the same way.         |
| Panels 1 and 3 share, panel 2 is an inset                                                                     | Yes, panel 2 owns its scale.                                                     | No.                | Yes.                                                | No key sets panel 2 apart. |
| Two renders on one page share a scale                                                                         | No. Render them as one graphic, or declare the domain.                           | No.                | Yes.                                                | No.                        |

The grouped bar chart with a scale per city is a dual axis chart, which the principles page names as a chart that falls out of `layer`. A grouping by a key column is also what \#1122 asks for, where a column names the quantity each row measures, and a unit from a key column would give it a unit per city with no scope at all.

## Empty keys

Josh asked about grouped bars where some groups lack keys, e.g., South has no c and West has only b and c. <span class="decided">Decided 2026-12-04</span> He decided these.

- Grouped bars with missing keys leave gaps by default, with a slot for every key.
- A key's list of levels lives on its column's type, declared or inferred where the data is typed.
- Dense groups are written `by: field("key").dropEmpty()` on the split.

```js
// Decided. The key's levels are on its column's type, so every
// group's split lists a to d, and a missing key leaves a gap.
const Key = Unit({
  domain: Domain.discrete(["a", "b", "c", "d"]),
});
chart(sales, { w: 420, h: 220, schema: { key: Key } })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));

// Dense groups: the split drops the levels its rows lack.
spread({
  by: field("key").dropEmpty(),
  dir: "x",
  spacing: 0,
});
```

![Grouped bars with a gap where each missing key would be](img/gb-filled-rows.png)

_The picture the decided rule draws. The render is main with a 0 filled in for each missing row._

So the gaps come from the type, not from `scales`. The [Empty keys](https://claude.ai/artifact/XzhYspy4xH7kT5PznDxtnm) page has the rest. It covers what an empty slot draws, what changes in the engine, and panels that are separate charts.

## Domains and types <span class="new">Added 2026-12-04, round 3</span>

A domain is the data half of a scale, and GoFish already puts some domains on column types. This section asks which part of a domain the type can give, which part it cannot, and what is left for `scales`. It builds on the [type system proposal](https://claude.ai/artifact/AofV4dWnFyeZiFunfxKjKs), which is not signed off.

### What the type system already says

- A key is a unit with a domain, and this form is on main. `apps/docs/docs/internals/design/api-design.md:135` states the rule "A unit is a domain plus traits", and `Unit({ domain: Domain.discrete(levels) })` declares one.
- The type system proposal, section "A domain set outside the unit", says that "the intention is that this domain replaces scale domains", and that it is "unclear yet if that fully covers typical chart semantics". It suggests, unsigned, a narrowed unit, `USD.domain(Domain.continuous(0, 5000))`, which is still USD and so shares an axis with any USD column. `Domain.continuous` is not built.
- Units decide what shares an axis. Units compare by normal form, with conversion on a shared axis (decided 2026-11-22), and a narrowed domain does not make a new unit.
- Choice 11 of the proposal's archive (`proposal-archive-2026-11-23.md:1265`) reads "Declared levels keep empty groups, as cells do. A declared level is part of the domain whether or not a row has it. Alternative: drop the levels with no rows." That is the gaps default for a declared key. It was unsigned there, and it is now decided (see "Empty keys").

### The evidence that types cannot drive every domain

Josh remembered "some evidence that types can't completely drive domains". The clearest statement of it is the caution in the same section of the type system proposal (`proposal.md:481` in the type system worktree).

> A caution: a fact about the data, such as a percent running from 0 to 100, differs from one view's extent. A zoom, nice ticks, or one extent shared across small multiples are about the view. So a view may still need its own override even when the unit has a domain.

His own design note on \#997 (2026-10-03) drew the same line earlier. "A per-encoding scale override (showing a subset, reversing) stays a scale's job. Continuous domains (`domain: [0, 100]`) stay on the scale for now." \#1001 says the same, "A scale's local domain may narrow or reverse the schema's domain for one encoding." The engine adds harder cases, where the drawn domain is not any column's domain at all.

- **A stack adds its parts.** The drawn domain is the union of the intervals at the top of each sharing set (`measure-keyed-domains.md:287`, `keyedDomains.ts:133`). In the stacked bars below the value column runs from 3 to 9, and the y axis runs from 0 to 24.
- **A bar is a length from 0.** The same percent column draws 0 to 55 as bars and 41 to 55 as dots. The mark decides, not the type. The type system proposal says the same about a log axis (`proposal.md:233` on the type system branch). Its domain must be above 0, which is a fact of the type, and no mark on it may be a length from 0, which is a fact a stack or a bar makes.
- **Nice ticks depend on the view.** "A keyed domain is niced if and only if some chart draws an axis for that key" (`measure-keyed-domains.md:297`, `recordDemand` at `keyedDomains.ts:165`). \#1301 asks to turn the rounding off.
- **Separate charts join by unit.** Since \#1129, "separate charts that plot the same column share a domain wherever they sit". Each chart types its own rows, so no one column type holds the joined domain. The keyed domain table makes it.
- **A filter splits the two today.** A split leaf and a filter's result keep the column's domain over the whole data (`underlying-space.md:2781`), so bins after a filter keep their empty cells. A continuous axis after the same filter shows only the rows that are left, because the keyed table reads the marks.

```js
// Today. The value column runs from 3 to 9. The y domain is
// 0 to 24, around the tallest stack, which no column holds.
chart(sales, {
  w: 300,
  h: 220,
  color: Color.palette("tableau10"),
})
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    stack({ by: "key", dir: "y" })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

![Stacked bars on a y axis from 0 to 24](img/dt-stacked-domain.png)

_Render. The value column runs from 3 to 9, and the axis from 0 to 24._

```js
// Today. Bars: the y domain is 0 to 55, because a bar is a
// length from 0.
chart(approval, { w: 260, h: 160 })
  .flow(spread({ by: "month", dir: "x", spacing: 6 }))
  .mark(rect({ h: "pct" }));
```

![Bars on an axis from 0 to 55](img/dt-percent-bars.png)

_Render. Bars, 0 to 55._

```js
// Today. Dots: the same column, and the y domain is 41 to 55.
chart(approval, { w: 260, h: 160 })
  .flow(scatter({ by: "month", x: "month", y: "pct" }))
  .mark(circle({ r: 4 }));
```

![Dots on an axis from 41 to 55](img/dt-percent-dots.png)

_Render. Dots, the same column, 41 to 55._

```js
// Proposed in the type system, not built: Domain.continuous.
// A percent runs from 0 to 100, whatever the data covers.
const Percent = Unit({ domain: Domain.continuous(0, 100) });
chart(approval, { w: 260, h: 160, schema: { pct: Percent } })
  .flow(spread({ by: "month", dir: "x", spacing: 6 }))
  .mark(rect({ h: "pct" }));
```

![Bars on an axis from 0 to 100](img/sketch-percent-declared.png)

_Sketch. A declared domain, 0 to 100. Not built._

So the type can give a domain in full only where nothing the marks compute is added to it. That holds for a list of keys, because a spread's slots are exactly the levels. It does not hold for a continuous position, where stacks, bars, nice ticks and joins across charts all change the drawn domain.

### Three parts of a domain

The evidence supports a rule in three parts.

- **The type** gives what values are possible and what shares. That is the unit, a declared domain, and an order.
- **The data in a scope** gives the extent when the type declares none. That is the union of what the marks under the scope need.
- **The view** gives the fit and any override. That is a size or a palette, a zoom, nice ticks, a panel's own extent, or dense groups.

Then `scales: { rain: "independent" }` is a statement about the second and third parts only. It never changes the unit or what shares an axis. It says that this subtree's extent is the data under it.

| Column                                   | A fact about the type                                                                                                            | A fact about the data in a scope                                                                            | A choice about the picture                                                            |
| ---------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------- |
| An ordinal key, e.g., `key` a to d       | The levels and their order, e.g., a to d, or Lake A to Lake F in river order.                                                    | Which levels occur under a subtree, e.g., West has only b and c.                                            | Every level with gaps, the default, or only those present, `dropEmpty()`.             |
| A continuous measure, e.g., `rain` in mm | The unit, its zero, and bounds when declared, e.g., a percent runs from 0 to 100.                                                | The extent the marks need, e.g., 0 to 24 for the stacked groups, or 0 to 8 under Station C.                 | Shared or a panel's own extent (`scales`), nice ticks (\#1301), a zoom, and the size. |
| A time column                            | The instant unit, the zone, and a cycle for a part such as the month of the year (`HasCycle`).                                   | The instants that occur, e.g., a station that started in 2019 (\#1056).                                     | Which rows of levels the axis draws (`levels`), nicing to a cell, shared or not.      |
| A color                                  | For a key, its levels, so a level's place in the list picks its color. For a measure, its unit and its midpoint (`HasMidpoint`). | The values that occur in the scope. Today that is the values seen in the whole render, in first-seen order. | The palette, which is the fit, and one legend or one per scope.                       |

Every example on the page fits the three parts.

- The rain panels, the lakes and the zoomed inset are the view part. Each states a scope's own extent with `scales`.
- The row of lakes where Lake B is 20 times larger is the view part too. Every lake counts fish in one unit, so the type shares them, and a scale for each lake is a choice about the picture.
- The grouped bars in "Empty keys" are the type part for gaps and the view part for dense groups.
- The range examples (a) to (f) are the view part, the fit.

A `scales` entry on a key still has one job, and it is the same job it has for a continuous unit. It makes a subtree's levels the data under it, for every channel that reads the key. The case is a pie per region of that region's own top products, where each pie colors its own products from the start of the palette and draws its own legend.

```js
// Where a scales entry on a key still has a job: a pie per
// region of that region's own top products, each with its own
// legend from the start of the palette. Position and color
// both narrow, so the unit rule needs no fork.
chart(top5)
  .flow(spread({ by: "region", dir: "x", spacing: 40 }))
  .mark(
    chart({
      coord: Coord.clock(),
      scales: { product: "independent" },
    })
      .flow(stack({ by: "product", dir: "x" }))
      .mark(rect({ w: "sales", fill: "product" }))
  );
```

### The continuous examples under the type rule

The type rule does not remove `scales` for a continuous unit. Station C's short axis is not a fact about rain. It is the extent of the rows under one panel, which is the view part. A declared domain on rain, e.g., 0 to 120, says what rain can be and is the extent every panel shows by default. `scales: { rain: "independent" }` still means something with it. It says that this panel's extent is the data under it, as `dropEmpty()` says for a list of keys.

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

![Three bar panels, each with its own y axis](img/sketch-bars-independent.png)

_Sketch. Each panel shows its own extent, and C runs to 10._

The lakes work the same way. A haul's count has a unit and a zero, and a size scale for each lake is the view part. The type can say that the counts run from 0 to 8, and only `scales: { r: "independent" }` can say that each lake fills its own circle.

## Ordinal scales, and the two halves of a scale

\#1056's question 4 asks this. "Ordinal spaces are created by each spread today. Does the rule apply only to continuous spaces, or to ordinal spaces too?" The answer is different for each half of the scale.

- **The fit already follows the rule.** An ordinal scale's fit is its band width, and the engine solves it as one σ per scope, the same σ it solves for a continuous axis. A sized node owns its band width as it owns a continuous fit. So dense groups with one bar width and dense groups with one group width (`w: 80` on the inner spread) differ only in the fit, and a size already says which one.
- **The domain comes from the type.** A list of keys is the levels on the key column's type, as decided in "Empty keys", and a `scales` entry makes a subtree's levels the data under it.

So one word need not cover both halves. The type and `scales` own the domain, and a stated size owns the fit, as ggplot2's `facet_grid` splits them into `scales` and `space`. The range examples below test the same split on colors and sizes.

## Does stating a range make a chart own the scale? <span class="new">Added 2026-12-04, after Josh's note</span>

The scale ranges sign-off (\#1324) made `color: Color.palette(...)` the range for every color mapping and `color: { Region: Color.palette(...) }` the range for one unit. It also signed off, in spirit, that "a nested chart that keys a unit owns an independent scale". That is rule (i) below. Josh was unsure when independence is needed and asked for cases. Size ranges are still open. The two rules are these.

- **Rule (i).** A range stated on a nested chart makes that chart own the scale, its domain and its fit, and draw its guide.
- **The fit-only rule**, which Josh chose. <span class="decided">Decided 2026-12-04</span> A range stated on a nested chart sets only how the scale is drawn below that chart, over the domain of the scope around it. Only `scales` gives a chart a domain of its own.

An earlier round also listed a rule (ii), where a range that differs from the owner's range is an error. It is dropped, because it turns (a) and (c) into errors that have a plain meaning.

<span class="new">Revised 2026-12-04, round 5</span> Josh chose to judge this after the domains and types work was in. It is in, and a key's levels now live on its column's type. So (a), (b) and (e) below are drawn again with the quarters declared, each with today's render first and then what each rule would draw. A new example, (f), uses a continuous color, because that is where the two rules still differ. "What the type decision settles" after (f) says what is left of the question.

Each example below is rain by quarter at three stations, where Station C has no Q1, unless it says otherwise. A picture captioned "Render" is a real render of today's API. A "stand-in" is a real render of a spec written by hand to draw what a rule would draw. Sketches are labeled.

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

The same code, read under rule (i).

![C in greys from the start of the palette, with its own legend](img/sketch-range-a-own.png)

_Sketch. C owns its color scale. Its Q2 is the first grey, and it has a legend of its own._

The same code, read as the fit only.

![C in greys by the shared quarters, with its own legend](img/sketch-range-a-half.png)

_Sketch. C's palette maps the shared list of quarters, so Q2 is the second grey in C as it is the second color in A._

Two palettes for one unit mean two legends whichever rule holds. The author most likely wants C to look different and still mean the same quarters, which is the third picture. Rule (i) draws something close, but a key's place in C's palette depends on which keys C has. So the answer differs by half. The author wants the fit to change and the domain to stay shared.

<span class="new">Revised 2026-12-04, round 5</span> The same panels with the quarters declared on the type. Every example from here on uses this `panel`.

```js
// Round 5. The same panels, with the quarters declared on the
// column's type in the form on main today. Station C still has
// no Q1 row.
const Quarter = Unit({
  domain: Domain.discrete(["Q1", "Q2", "Q3", "Q4"]),
});
const panel = (s, opts) =>
  chart(at(s), {
    w: 120,
    h: 140,
    schema: { quarter: Quarter },
    ...opts,
  })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "quarter" }));
```

```js
// (a) with the quarters declared. Panel C states a grey palette.
spread({ dir: "x", spacing: 40 }, [
  panel("A", { color: Color.palette("tableau10") }),
  panel("B", { color: Color.palette("tableau10") }),
  panel("C", {
    color: Color.palette(["#222", "#555", "#888", "#bbb"]),
  }),
]);
```

![C's grey palette is still ignored, and C has no Q1 slot](img/range2-other-palette-declared.png)

_Render of today, the story RangeOtherPaletteDeclared. Declaring the levels changes nothing. C's grey palette is still ignored with no warning, and C still has no slot for Q1, so its Q2 sits where A has Q1._

The same code, read under rule (i).

![C in greys from the start of the palette, with no Q1 slot](img/sketch-range-a-own.png)

_Sketch. C owns quarter, so its levels are the ones in its rows, as `scales` makes them for the pie per region. C drops its Q1 slot, and its Q2 takes the first grey._

The same code, read under the fit-only rule.

![C in greys by the declared quarters, with an empty Q1](img/sketch-range2-a-fit.png)

_Sketch. C keeps the declared list, so it has an empty Q1 slot, and its greys go by the list, so Q2 is the second grey._

Rule (i) gives C the levels in its rows, so C loses the Q1 slot that the type declared and the decided gaps would draw. The fit-only rule keeps the declared list for both position and color, and changes only the colors.

### (b) Every panel restates the same palette

```js
// (b) Every panel restates the same palette. C comes first.
spread({ dir: "x", spacing: 40 }, [
  panel("C", { color: Color.palette("tableau10") }),
  panel("A", { color: Color.palette("tableau10") }),
  panel("B", { color: Color.palette("tableau10") }),
]);
```

![Q1 and Q2 share a color, and the legend lists both](img/range-same-palette.png)

_Render of today. Each chart assigns colors by its own list of keys, into one shared map. C gives Q2 the first color, then A gives Q1 the first color too, so Q1 and Q2 are both blue in one legend. This is a bug today._

The same code, read under rule (i).

![C's Q2 is blue and A's Q1 is blue, with two legends](img/sketch-range-b-own.png)

_Sketch. Each panel owns its list of keys, so C's Q2 has the color of A's Q1, and there are two legends._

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

![One color per quarter in every panel](img/range-stated-once.png)

_Render of the palette stated once. Each quarter has one color in every panel. The fit-only rule draws these colors for the restated spec._

The palette stated once draws what the author means. An author who repeats a palette, e.g., in a helper that makes each panel, means one palette. Rule (i) silently splits the domain, so a color means different quarters in different panels. Under the fit-only rule, restating the fit changes nothing, so both halves stay shared.

<span class="new">Revised 2026-12-04, round 5</span> The same with the quarters declared.

```js
// (b) with the quarters declared. Every panel restates the same
// palette, and C comes first.
spread({ dir: "x", spacing: 40 }, [
  panel("C", { color: Color.palette("tableau10") }),
  panel("A", { color: Color.palette("tableau10") }),
  panel("B", { color: Color.palette("tableau10") }),
]);
```

![Q1 and Q2 are still both blue, and the legend lists Q2, Q3, Q4, Q1](img/range2-same-palette-declared.png)

_Render of today, the story RangeSamePaletteDeclared. Declaring the levels does not fix the bug on main. Q1 and Q2 are still both blue, C still has no Q1 slot, and the legend lists Q2, Q3, Q4, Q1. Main gives a key the color at its place among the keys a chart has seen, sorted by the levels (`_node.ts:1438`), not its place in the levels. C has seen only Q2 to Q4, so its Q2 takes the first color, and then A's Q1 takes the first color too._

The same code, read under rule (i).

![C's Q2 is blue and A's Q1 is blue, with two legends](img/sketch-range-b-own.png)

_Sketch. Each panel owns quarter, so each colors the levels in its own rows. C's Q2 has the color of A's Q1, C has no Q1 slot, and there are two legends. This is today's bug made the rule._

The same code, read under the fit-only rule.

```js
// A stand-in for the fit-only picture, drawn today. One chart
// and one palette, with C's Q1 written as a row of 0, so C has
// the empty Q1 slot that the decided gaps would give it.
chart(
  [
    { station: "C", quarter: "Q1", rain: 0 },
    ...at("C"),
    ...at("A"),
    ...at("B"),
  ],
  {
    w: 440,
    h: 140,
    color: Color.palette("tableau10"),
    schema: { quarter: Quarter },
  }
)
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(
    chart()
      .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
      .mark(rect({ h: "rain", fill: "quarter" }))
  );
```

![One color per quarter in every panel, and C has an empty Q1](img/range2-declared-filled.png)

_Render of a stand-in, the story RangeDeclaredFilled. Every quarter has one color in every panel, and C has an empty Q1 slot._

The decided type rule already fixes this bug under the fit-only rule. A level gets the color at its place in the declared list, so Q2 is orange in every panel whichever chart is drawn first. Rule (i) brings the bug back as the intended behavior. With inferred levels, each panel here types its own rows, so the fix needs the levels declared, as the [Empty keys](https://claude.ai/artifact/XzhYspy4xH7kT5PznDxtnm) page explains for panels that are separate charts.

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

![Two rows of three dot panels. Top: the inset's dots are tiny. Bottom: the inset's dots are as large as the others.](img/sketch-range-c.png)

_Sketch. The top row keeps the shared counts and gives the inset smaller dots. The bottom row is rule (i), where 8 in the inset is as large as 40 in Lake A. Neither row can be rendered today, because the size family is open._

A small inset that asks for small dots most likely wants smaller dots for the same counts, the top row. The bottom row is what `scales: { count: "independent" }` should draw, and the author should say so. So again the fit changes and the domain stays shared.

<span class="new">Revised 2026-12-04, round 5</span> The type decision does not touch this example. A count has no list of levels, and a declared domain for a count, e.g., 0 to 100, is not built. So the two rows still differ, and this is still a real choice. Rule (i) draws the bottom row, and the fit-only rule draws the top row.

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

The same code, read under rule (i).

![C is 60 px tall with an axis from 0 to 8](img/sketch-range-d-own.png)

_Sketch. C owns its domain too, 0 to 8._

A size is the range of a position scale, and today it is already half of rule (i). A node with a size of its own solves its own σ, so it owns the fit, and its domain stays the shared one. This is the "fit only" rule, built and in use, and it is what makes small multiples of different sizes line up on their values. Full rule (i) would make every sized panel own its domain too, which no one would want from a size.

<span class="new">Revised 2026-12-04, round 5</span> The type decision does not touch this example either. Rain has no declared domain, so C's axis runs over the extent of all the rows. Rule (i) draws C from 0 to 8, and the fit-only rule, which is what main does, draws C from 0 to 100.

### (e) A default at the top, overridden in one panel

```js
// (e) Today. The story RangeOverride renders this.
chart(rain, {
  w: 440,
  h: 140,
  color: Color.palette("tableau10"),
})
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

![C's grey palette is ignored, and C has no Q1 slot](img/range-override.png)

_Render of today. C's greys are ignored, as in (a), because the first palette to color a key wins._

The same code, read as the fit only.

![C in greys by the shared quarters](img/sketch-range-a-half.png)

_Sketch. The override draws the same picture as (a) under the fit-only rule._

<span class="new">Revised 2026-12-04, round 5</span> The same with the quarters declared at the top.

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

![C's greys are still ignored, and C has no Q1 slot](img/range2-override-declared.png)

_Render of today, the story RangeOverrideDeclared. Nothing changes. C's greys are still ignored with no warning, and C has no Q1 slot. Here the colors agree across panels, because the top chart colors every quarter first, over all the rows._

The same code, read under rule (i).

![C in greys from the start of the palette, with no Q1 slot](img/sketch-range-a-own.png)

_Sketch. The same picture as (a) under rule (i). C drops its Q1 slot, and its Q2 takes the first grey._

The same code, read under the fit-only rule.

![C in greys by the declared quarters, with an empty Q1](img/sketch-range2-a-fit.png)

_Sketch. The same picture as (a) under the fit-only rule. C keeps an empty Q1, and Q2 is the second grey._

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

This is a theme. In Typst, a `set` rule that restates the value in effect changes nothing, and one that differs applies to its block only. CSS custom properties work the same way for a subtree. Neither has a domain, so both only ever restate a fit. Read as a theme, a palette on a nested chart is a fit for its subtree, which is the third picture of (a) and the restated case of (b) together. Rule (i) is not how either system treats a restated value.

### (f) A continuous color <span class="new">Added 2026-12-04, round 5</span>

Each bar is now filled by its rain, a number, through a gradient. Rain has no declared domain, so its extent, the lowest and the highest value, comes from the data. A and B run from 40 to 95, and C runs from 2 to 7. The question is whether a panel that states its own gradient also gets its own extent.

```js
// (f) A continuous color. Each bar is filled by its rain, a
// number. The gradient is stated once, at the top.
const blues = Color.gradient(["#deebf7", "#08519c"]);
chart(rain, { w: 440, h: 140, color: blues })
  .flow(spread({ by: "station", dir: "x", spacing: 40 }))
  .mark(
    chart()
      .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
      .mark(rect({ h: "rain", fill: "rain" }))
  );
```

![One blue gradient over 2 to 95. C's bars are nearly white.](img/range2-gradient-once.png)

_Render of today, the story GradientStatedOnce. One gradient over 2 to 95, so C's bars are nearly white. Both rules draw this, because no nested chart states a range._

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

![C's grey gradient is ignored, and C is drawn in pale blue](img/range2-gradient-override.png)

_Render of today, the story GradientOverride. C's grey gradient is ignored with no warning, and the picture is the same as the gradient stated once. The first chart to resolve a gradient sets it for the whole render (`_node.ts:1397`)._

The same code, read under rule (i).

![C's bars in greys from nearly white to nearly black](img/range2-gradient-override-own.png)

_Render of a stand-in, the story GradientOverrideOwn. C's greys run over C's own extent, 2 to 7, so Q4 is nearly black and Q3 nearly white. The story computes each color with the engine's gradient function and gives it to the bar as a fixed fill, so no legend is drawn. Rule (i) would also draw a legend for C from 2 to 7._

The same code, read under the fit-only rule.

![C's bars in greys, all nearly white](img/range2-gradient-override-fit.png)

_Render of a stand-in, the story GradientOverrideFit. C's greys run over the shared extent, 2 to 95, so all of C's bars are nearly white. C's legend would run from 2 to 95._

Here the two rules draw two pictures that an author could each want. Rule (i) shows how C's quarters differ from each other, and a grey in C no longer means the same rain as a blue in A. The fit-only rule keeps one meaning for every color, so C reads as dry, and C's own differences are hard to see. Under the fit-only rule, an author who wants rule (i)'s picture writes it in `scales`.

```js
// Under the fit-only rule, C takes its own extent only when it
// says so (proposed). The keys of scales are units, and rain is
// both the height and the fill here, so this frees C's y too.
chart(d, {
  color: greys,
  scales: { rain: "independent" },
});
```

Rain is both the height and the fill in this example, and the keys of `scales` are units, so this also gives C its own y axis, 0 to 8. The fit-only rule has no way to write rule (i)'s exact picture, C's own color extent over the shared y axis. Rule (i) writes it, if it owns only the color scale. A list of keys can narrow on one channel with `dropEmpty()` on its split, and a continuous color has no split to put such a choice on.

```js
// (f) Every panel restates the same gradient, and C comes first.
const panelG = (s) =>
  chart(at(s), { w: 120, h: 140, color: blues })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "rain" }));
spread({ dir: "x", spacing: 40 }, [panelG("C"), panelG("A"), panelG("B")]);
```

![A's and B's bars are all the darkest blue, and the legend runs from 2 to 7](img/range2-gradient-restated.png)

_Render of today, the story GradientRestated. This is a bug. C is drawn first, so C's own extent, 2 to 7, becomes the gradient for the whole render. Every bar in A and B is above 7 and draws the darkest blue, and the one legend runs from 2 to 7. Filed as an issue, \#1422 (A color gradient's extent is set by the first chart drawn)._

The same code, read under rule (i).

![Each panel runs from pale to dark blue over its own extent](img/range2-gradient-restated-own.png)

_Render of a stand-in, the story GradientRestatedOwn. Each panel's gradient runs over its own extent, so C's Q4 at 7 mm is as dark as B's Q1 at 95 mm. Rule (i) would also draw three legends._

The same code, read under the fit-only rule.

![One blue gradient over 2 to 95. C's bars are nearly white.](img/range2-gradient-once.png)

_Render of today, the gradient stated once. Restating the same gradient changes nothing, so the fit-only rule draws this._

The restated gradient is the same case as (b). An author who repeats a gradient in a helper means one gradient, and rule (i) silently gives every panel a different meaning for each blue.

### What the type decision settles <span class="new">Added 2026-12-04, round 5</span>

For a key with declared levels, the list of values is on the type, so a palette has no list of its own to take. Under the fit-only rule, a palette maps the declared list in order. Rule (i) can differ from that in only one way. It can make the palette narrow the list to the levels in the chart's rows, which is the job of `dropEmpty()` on a split and of `scales`. In (a), (b) and (e) that drops C's declared Q1 slot and moves C's colors, and in (b) it makes today's bug the rule. If rule (i) narrowed only the color and kept the Q1 slot, C's Q2 would still take the first color. If rule (i) kept the declared list instead, it would draw the same picture as the fit-only rule. So for a declared key, rule (i) either undoes the declaration or draws nothing different.

The same holds for inferred levels in one chart, because the split hands each panel the column's type over all the rows. Only separate charts, each given its own rows, still differ, and the [Empty keys](https://claude.ai/artifact/XzhYspy4xH7kT5PznDxtnm) page covers that case.

These were still a real choice before the decision below.

- A continuous color, (f).
- A size range, (c).
- A position range, (d). Main already does the fit only here, and no one has asked for a sized panel to own its domain.

A declared continuous domain would not settle these. If rain were declared from 0 to 120, that would be the shared extent, and rule (i) would still give C the extent of its own rows, as `scales` does in "The continuous examples under the type rule".

So the question was smaller. When a nested chart states a range for a continuous scale, e.g., a color gradient or a size range, does the chart draw that range over the extent shared with the charts around it, or over the extent of its own rows? <span class="decided">Decided 2026-12-04</span> Josh chose the shared extent. A chart gets the extent of its own rows only from `scales`.

This has a known limit, which is the cost in (f). With `scales` keyed by unit, a chart cannot take its own extent for the color of a unit and keep the shared extent for its position. The color and the height of one unit cannot be split apart yet.

### What the examples say

- (a) A different palette for a declared key. The fit changes and the declared list stays. Rule (i) drops C's Q1.
- (b) The same palette restated. The fit-only rule keeps both halves shared. Rule (i) makes today's bug the rule.
- (c) A size range on an inset. Still a real choice. The fit-only rule draws smaller dots for the same counts.
- (d) A panel's own height. Main already does the fit only.
- (e) A theme override. The same as (a), as in Typst and CSS.
- (f) A continuous color. A real choice for an override, and the fit-only rule for a restated gradient.

Rule (i) is never the picture an author most likely wants for a key, and for a continuous scale it is one of two reasonable pictures. The rule the examples point to is the fit-only rule, and it is the decided rule. Ownership follows the half. A stated range restates the fit for the chart's subtree and never splits the domain, and the domain splits only in `scales`. This narrows the in-spirit sign-off. Keying a unit in `color` sets how that unit is drawn below the chart, and owning the unit's values is written in `scales`. It is the same split as size and `scales` in "Ordinal scales, and the two halves of a scale".

```js
// The decided rule. A stated palette or size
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
- <span class="decided">Decided 2026-12-04</span> A key's levels are on its column's type, so grouped bars with missing keys leave gaps, and the gaps come from the type, not from `scales`. The [Empty keys](https://claude.ai/artifact/XzhYspy4xH7kT5PznDxtnm) page has the rest.
- The type gives what is possible and what shares, the data in a scope gives the extent, and the view gives the fit and any override. `scales` is about the last two, so it keeps its job for continuous units and needs no kind for keys.
- Ownership follows the half. `scales` owns the domain. A stated size or range owns only the fit, for the chart's subtree. Today's sized nodes already work this way for position. <span class="decided">Decided 2026-12-04</span> For a continuous scale, e.g., a gradient or a size range, a stated range draws over the shared extent.

**The runner-up is D.** <span class="decided">Decided 2026-12-04</span> It waits for a real example. It would become the pick if real gallery examples need a scale grouped by a key that is not a subtree, such as the grouped bars with a scale per city above. If it comes, `per` is a value of the same `scales` option on the top chart, and A's form stays as the subtree case. B is sugar for A and is not needed. C is rejected, because a unit already names what shares, and the case only C reaches, two renders on one page, is better served by declaring the domain on the column's type.

## Related issues

- **\#1056.** Is the chart the only root of a continuous space? It splits the owner of a scale from the node that draws its axis. This proposal is its answer for scales, and "Ordinal scales, and the two halves of a scale" answers its question 4.
- **\#954.** Under middle alignment, each row got a scale of its own as a side effect, and the fix waits for this choice.
- **\#581.** Renaming the deleted `sharedScale` option to `scaleRoot`. Still open, and it closes with this.
- **\#1129.** Deleted `sharedScale`, keyed domains by unit, and left open which opt-out to name.
- **\#1114.** A size never splits a domain, and every sized node solves.
- **\#1122.** A unit from a key column, which covers some cases that look like scopes.
- **\#1147.** Categorical levels are part of the schema, so every group keeps every level. This is the decided gaps default. <span class="new">Added 2026-12-04, round 3</span>
- **\#997 and \#1001.** The column's type gives a scale's default domain, and a scale may still narrow or reverse it for one encoding. <span class="new">Added 2026-12-04, round 3</span>
- **\#1301.** Turning nice ticks off, or setting a domain by hand, which are the view part of a domain. <span class="new">Added 2026-12-04, round 3</span>
- **\#972 and \#967.** Area circles and fitting a pack to its bounds, where the size scale question came up.
- **\#1324 and \#1322.** Ranges for color and size scales, and legends. A size legend does not exist yet.
- **\#1396.** Themes, where the same "nearest ancestor wins" shape is proposed for styling.
- **\#616.** `.layer()` and `resolve`, which treat a nested chart as a unit.
- **\#1422.** A color gradient's extent is set by the first chart drawn. This is the bug in (f). <span class="new">Added 2026-12-04</span>

## Decisions

Nothing is open. These are decided.

- <span class="decided">Decided 2026-12-04</span> The keys of `scales` are units, and D's `per` waits for a real example.
- <span class="decided">Decided 2026-12-04</span> A chart that states a range for a continuous scale, e.g., a color gradient or a size range, draws it over the extent shared with the charts around it. Only `scales` splits who shares values. For a key, a palette maps the declared or inferred list of levels in order and never changes it.
- <span class="decided">Decided 2026-12-04</span> Grouped bars with missing keys leave gaps by default. A key's list of levels lives on its column's type, and dense groups are written `by: field("key").dropEmpty()` on the split. The open questions about empty keys are on the [Empty keys](https://claude.ai/artifact/XzhYspy4xH7kT5PznDxtnm) page.

One limit is known. With `scales` keyed by unit, a chart cannot take its own color extent for a unit and keep the shared position extent for the same unit, so the color and the height of one unit cannot be split apart yet. Example (f) shows it.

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
// Decided. The key's levels are on its column's type, so every
// group's split lists a to d, and a missing key leaves a gap.
const Key = Unit({
  domain: Domain.discrete(["a", "b", "c", "d"]),
});
chart(sales, { w: 420, h: 220, schema: { key: Key } })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));

// Dense groups: the split drops the levels its rows lack.
spread({
  by: field("key").dropEmpty(),
  dir: "x",
  spacing: 0,
});
```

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

```js
// The decided rule. A stated palette or size
// sets the fit for the chart's subtree, over the domain of
// the scope around it. Owning the domain is written in scales.
chart(at("C"), {
  color: Color.palette(["#222", "#555", "#888", "#bbb"]),
}); // fit only
chart(at("C"), { scales: { quarter: "independent" } }); // domain and fit
```
