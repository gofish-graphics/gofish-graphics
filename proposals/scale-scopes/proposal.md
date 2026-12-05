# Scale scopes

This proposal came out of [Layouts in User Space](https://claude.ai/artifact/JDLfHPePJ1GkP6GuVjXDHg), where a nested pack showed that the engine has no way to say which parts of a visualization share a scale.

## Summary

- Every part of a visualization shares one scale per unit by default, for position, size and color alike, because the same size should mean the same amount everywhere.
- A nested `chart` starts a scope of its own for the units it names, e.g., `chart({ scales: { rain: "independent" } })`. It solves those scales from its own data and draws their axes and legends.
- This replaces the stand-in `scales: "independent"` on `pack`, `spread` and `createOperator`, and the `frame({ coord: Coord.linear() })` workaround on main.
- <span class="new">Added 2026-12-04, after Josh's note</span> A scale has two halves, and each half has its own owner. `scales` owns the domain. A stated size or range owns the fit. The grouped bar chart with missing keys needs this split, and today's engine already works this way for the fit.
- <span class="decided">Decided 2026-12-04</span> Grouped bars with missing keys leave gaps by default, a slot for every key. Today each spread keeps only its own keys.
- <span class="decided">Decided 2026-12-04</span> The gaps come from one rule that binned keys already follow. A key's list of levels is on its column's type, declared or inferred where the data is typed, and every split lists them all. Dense groups are a choice on the split, `by: field("key").dropEmpty()`, so there is no "key scale" and no fork for a column read by position and color.
- <span class="new">Added 2026-12-04, round 4</span> The gaps are sugar, and `spread` does not change. A level with no rows still gets a group, and the group calls the author's mark with no rows. That draws nothing and has the size the mark has with no data, so a bar that fills its slot leaves a slot, a 20 px bar leaves 20 px, and a bar whose width comes from the data leaves no room. Main already does exactly this for an empty bin. An author who wants another size writes the mark as a function of its rows.
- <span class="new">Added 2026-12-04, round 3</span> Types cannot give every domain. The type gives what values are possible and what shares, the data in a scope gives the extent when the type declares none, and the view gives the fit and any override. `scales` speaks only to the last two, so it stays for continuous units.
- <span class="decided">Decided 2026-12-04</span> The keys of `scales` are units, and the split by a data key waits for a real example.

The runner-up is a scale split by a data key, written once at the top, e.g., `scales: { rain: { per: "station" } }`. It is the only approach here that handles a scope that is not a subtree. The recommendation says what would make it the pick. Nothing here is built. A picture captioned "Render" is a real render of today's API or of the prototype branch, and every other picture is a hand-made sketch, labeled as one.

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

<span class="new">Added 2026-12-04, round 3</span> He decided that grouped bars with missing keys leave gaps by default.

> this sounds good b/c it increases internal consistency

> for Q3 I think it would be great if that behavior falls out naturally rather than special-casing

On "scales owns the domain, here the list of keys", he wrote this.

> hmm... if we're going to start talking about domains we also have to consider the type system which intersects with domains a bit (although I think there was some evidence that types can't completely drive domains)

On the fork for a column read by position and by color, he wrote this.

> does it make sense to have key scale? would it be more natural to specify the key's domain elsewhere? (eg in the type idk)

On whether a stated palette or size sets only the fit, he wrote this.

> I need to see code and output examples first to judge this

He also asked that this round look at the type system proposal. "Domains and types" answers the first two notes, "Ordinal scales" shows the one rule that makes the gaps, and every example in "Does stating a range make a chart own the scale?" now has its code directly above its picture.

<span class="new">Added 2026-12-04, round 4</span> He decided that a key's list of levels lives on its column's type, and that dense groups are written `by: field("key").dropEmpty()` on the split. On the question of which design should remove the wall for panels that each work out their own levels, he wrote this.

> I don't know what "typed apart" means. I don't think we should change how spread's layout works. Is it possible to desugar into the full spread by adding blank marks for empty keys?

On `spread({ by: field("key").dropEmpty(), dir: "x", spacing: 0 })`, he wrote this.

> this seems pretty good\! how does this approach generalize to unevenly sized marks instead of equally sized as we have here? dropEmpty seems fine but I'm not sure what size the empty things should be and if that's a default we should be able to override or what

"Empty keys are blank marks" answers both notes. "The wall" in "Ordinal scales" now says in plain words which panels still cannot get gaps.

<span class="new">Added 2026-12-04, round 5</span> After seeing examples (a), (b) and (d), he chose to judge the range rule once the domains and types work was in. "Does stating a range make a chart own the scale?" now draws (a), (b) and (e) again with the quarters declared, adds a continuous color as (f), and says which part of the question is left.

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

| Case                                                                                                                                                                       | A, a chart                                                                                                                                   | B, on the split    | C, values                                           | D, a key                   |
| -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------- | ------------------ | --------------------------------------------------- | -------------------------- |
| The grid above                                                                                                                                                             | Yes, by nesting city first. The picture is the same.                                                                                         | Yes, the same way. | Yes.                                                | Yes, as drawn.             |
| Grouped bars, with a group per year, a bar per city inside, and a scale per city                                                                                           | No. The cities are not a subtree.                                                                                                            | No.                | Yes.                                                | Yes, with two y axes.      |
| Grouped bars where some groups lack keys, each group with only its own keys, and one color per key everywhere <span class="new">Added 2026-12-04, after Josh's note</span> | Yes, with no scope. `field("key").dropEmpty()` on the split, as in "Domains and types". <span class="new">Revised 2026-12-04, round 3</span> | Yes, the same way. | Yes, the same way, or a band scale value per group. | Yes, the same way.         |
| Panels 1 and 3 share, panel 2 is an inset                                                                                                                                  | Yes, panel 2 owns its scale.                                                                                                                 | No.                | Yes.                                                | No key sets panel 2 apart. |
| Two renders on one page share a scale                                                                                                                                      | No. Render them as one graphic, or declare the domain.                                                                                       | No.                | Yes.                                                | No.                        |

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

<span class="new">Revised 2026-12-04, round 3</span> The code below assumes the rule "Domains and types" proposes, that a key's list of levels is on its column's type, so every group lists every level. Without it, picture 1 needs the filled rows under every approach. With it, the four approaches write the same code for all three pictures, because dense groups are a choice on the split and not a scale scope.

| Picture                             | A, a chart                                          | B, on the split  | C, values                                                                      | D, a key         |
| ----------------------------------- | --------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------ | ---------------- |
| 1, shared keys                      | Nothing written.                                    | Nothing written. | One band scale value for every group.                                          | Nothing written. |
| 2a, keys per group, one bar width   | `by: field("key").dropEmpty()` on the inner spread. | The same.        | The same, or a band scale value made per group. Color is untouched either way. | The same.        |
| 2b, keys per group, one group width | The same, plus `w: 80` on the inner spread.         | The same.        | The same.                                                                      | The same.        |

```js
// Picture 1, under every approach. Nothing written: the key's
// levels are on its type, so every group has a slot for each.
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
// Picture 2a, under every approach. The inner split drops
// the levels its rows lack. No scales entry, so the fill
// keeps one color per key.
chart(sales, { w: 420, h: 220 })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({
      by: field("key").dropEmpty(),
      dir: "x",
      spacing: 0,
    })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

![Picture 2a](img/gb-today.png)

_Picture 2a. The render is today's default, which draws this picture. `dropEmpty()` is proposed and not built._

```js
// Picture 2b, under every approach. The keys as in 2a, and a
// size on the group, so it fits its own band width.
spread({
  by: field("key").dropEmpty(),
  dir: "x",
  spacing: 0,
  w: 80,
});
```

![Picture 2b](img/gb-fixed-group-width.png)

_Picture 2b. The render uses today's `w: 80`._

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

Round 2 found that A, B and D fail on picture 2a when it is written as `scales: { key: "independent" }`, because the position and the fill both read the unit "key", and freeing it frees both. Only C, which names a scale and not a unit, drew 2a as asked. Round 3 moves the dense list of keys out of `scales` and onto the split, so no approach has that failure. "A fork for unit keys" keeps the record.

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

## Domains and types <span class="new">Added 2026-12-04, round 3</span>

A domain is the data half of a scale, and GoFish already puts some domains on column types. So the key's domain may belong on the key's type and not in `scales`. This section asks which part of a domain the type can give, which part it cannot, and what that does to the grouped bars. It builds on the [type system proposal](https://claude.ai/artifact/AofV4dWnFyeZiFunfxKjKs), which is not signed off.

### What the type system already says

- A key is a unit with a domain, and this form is on main. `apps/docs/docs/internals/design/api-design.md:135` states the rule "A unit is a domain plus traits", and `Unit({ domain: Domain.discrete(levels) })` declares one.
- The type system proposal, section "A domain set outside the unit", says that "the intention is that this domain replaces scale domains", and that it is "unclear yet if that fully covers typical chart semantics". It suggests, unsigned, a narrowed unit, `USD.domain(Domain.continuous(0, 5000))`, which is still USD and so shares an axis with any USD column. `Domain.continuous` is not built.
- Units decide what shares an axis. Units compare by normal form, with conversion on a shared axis (decided 2026-11-22), and a narrowed domain does not make a new unit.
- Choice 11 of the proposal's archive (`proposal-archive-2026-11-23.md:1265`) reads "Declared levels keep empty groups, as cells do. A declared level is part of the domain whether or not a row has it. Alternative: drop the levels with no rows." That is the gaps default for a declared key. It was unsigned there, and it is decided here.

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

Every example on the page fits the three parts, with one exception, which is the wall in "Ordinal scales" below.

- The rain panels, the lakes and the zoomed inset are the view part. Each states a scope's own extent with `scales`.
- The row of lakes where Lake B is 20 times larger is the view part too. Every lake counts fish in one unit, so the type shares them, and a scale for each lake is a choice about the picture.
- The grouped bars are the type part for gaps and the view part for dense groups.
- The range examples (a) to (e) are the view part, the fit.

### The grouped bars with the key's domain on its type

Today the type already drives the key list in one case. A binned key's cells come from the column's type, empty ones included (`binEntries`, `datumProjection.ts:571`), so a grouped bar chart over a binned key draws gaps with nothing written. Declared levels do not do the same. They only reorder the keys a group has (`datumProjection.ts:758`). That is the gap between the type system's choice 11 and the engine.

![Render of today. Every group has every cell, and the missing keys leave gaps.](img/dt-binned-key-gaps.png)

![Render of today. Declared levels reorder each group's keys and add no slot.](img/gb-declared-levels.png)

#### T1. The type declares the levels

The key is a unit with a domain. Every group's split lists every declared level, so a missing key leaves a gap, as a cell does. The fill colors each level by its place in the list, so a key has one color everywhere with no scope at all. This is what Fork 2 of round 2 asked for, made the default.

```js
// T1. The key is a unit with a domain, the form on main today.
// Every group's split lists every level, so a missing key
// leaves a gap. The fill colors each level by its place in the
// list, so b has one color everywhere. No scales entry.
const Key = Unit({
  domain: Domain.discrete(["a", "b", "c", "d"]),
});
chart(sales, { w: 420, h: 220, schema: { key: Key } })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

```js
// T1 in the type system proposal's form. The names typed,
// keys and values are not signed off.
const typedSales = typed(sales, {
  keys: { group: {}, key: Key },
  values: { value: {} },
});
chart(typedSales, { w: 420, h: 220 })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

![Grouped bars with gaps](img/gb-filled-rows.png)

_The picture T1 draws. The render is today's spec with the missing rows filled in with 0, which draws the same bars._

Dense groups are then not a question of scale scopes. They are a choice on the split, which drops the levels its own rows lack. The name follows `dropNulls()`, the one domain operation on a `by` today that removes keys, and it would work the same on a binned key, e.g., a histogram without its empty bins. Precedent names the same choice, as listed here.

- ggplot2 has `drop` on discrete scales and on `facet_wrap`, and R has `droplevels()` (from memory).
- pandas has `observed` on a group-by of a categorical (from memory).
- Vega-Lite and Plot take an explicit `domain` list on the scale instead (from memory).

```js
// T1, dense groups. The split drops the levels its own rows
// lack. Only this spread's list narrows. fill still reads the
// column's type, so b keeps one color everywhere.
chart(sales, { w: 420, h: 220, schema: { key: Key } })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({
      by: field("key").dropEmpty(),
      dir: "x",
      spacing: 0,
    })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

```python
chart(sales, w=420, h=220, schema={"key": Key}).flow(
    spread(by="group", dir="x", spacing=24),
    spread(by=field("key").drop_empty(), dir="x", spacing=0),
).mark(rect(h="value", fill="key"))
```

![Grouped bars with no gaps](img/gb-today.png)

_The picture `dropEmpty()` draws, picture 2a. The render is today's default, which draws the same bars. b is orange in every group._

```js
// T1, dense groups of one width. The same, plus a size on the
// inner spread, which owns its fit as a sized node does today.
spread({
  by: field("key").dropEmpty(),
  dir: "x",
  spacing: 0,
  w: 80,
});
```

![Grouped bars, one width each](img/gb-fixed-group-width.png)

_Picture 2b. Render with today's `w: 80`._

So T1 needs no "key scale" for the grouped bars. The case that decides it is picture 2a. The position must narrow and the color must not, and both read one unit. `dropEmpty()` narrows at the one place that reads the key as slots, so `scales` never has to choose a channel.

A `scales` entry on an ordinal unit still has one job, and it is the same job it has for a continuous one. It makes a subtree's levels the data under it, for every channel that reads it. The case is a pie per region of that region's own top products, where each pie colors its own products from the start of the palette and draws its own legend. That needs no new kind of entry and no fork.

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

#### T2. No declared levels

A plain text column gets its levels where the data is typed, every value in first-seen order, as a number column gets its domain there today (`columnDomains`, `schema.ts:991`). Then T2 is T1 with inferred levels, and \#1147 proposes exactly this. The plain spec draws gaps, and dense groups are written with the same `dropEmpty()`.

```js
// T2. No declared levels. The key's levels are inferred where
// the data is typed, every value in first-seen order, as a
// number column's domain is inferred today. The plain spec
// draws gaps, and dense groups are the same dropEmpty().
chart(sales, { w: 420, h: 220 })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

![Grouped bars with gaps](img/gb-filled-rows.png)

_The picture T2 draws. The render fills in the missing rows with 0._

One consequence follows from the type rule and is not a special case. A filter keeps the column's type, so a level it removes keeps its slot, as an empty bin does after a filter today.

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

#### T3. The round 2 forks

Round 2 kept the key's list in `scales` and so needed a way to free the position and not the color.

```js
// Fork 1. A unit has a position scale and a color scale,
// and the option can name one of them under the unit.
chart({ scales: { key: { position: "independent" } } })
  .flow(spread({ by: "key", dir: "x", spacing: 0 }))
  .mark(rect({ h: "value", fill: "key" }));
```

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

T1 makes both forks unnecessary. Fork 1 frees the position, which T1 does with `dropEmpty()` on the split. Fork 2 colors a level by its place in the declared list, which T1 does by default, with one legend instead of one per group. The recommendation is T1 with T2, and no fork.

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

## Ordinal scales, and the two halves of a scale <span class="new">Revised 2026-12-04, round 4</span>

\#1056's question 4 asks this. "Ordinal spaces are created by each spread today. Does the rule apply only to continuous spaces, or to ordinal spaces too?" The grouped bars answer it half by half.

- **The fit already follows the rule.** An ordinal scale's fit is its band width, and the engine solves it as one σ per scope, the same σ it solves for a continuous axis. A sized node owns its band width as it owns a continuous fit. So pictures 2a and 2b differ only in the fit, and a size already says which one.
- **The domain does not.** A continuous domain is shared by unit across the render. A list of keys is made by each spread from its own rows and never shared. So today the defaults are opposite for the two kinds.

<span class="decided">Decided 2026-12-04</span> Grouped bars with missing keys leave gaps by default, a slot for every key. Josh's reason was that "it increases internal consistency", and he asked that it "falls out naturally rather than special-casing".

### The one rule that makes the gaps

**A split's groups are its key's domain, and a key's domain is on its column's type, declared or inferred where the data is typed.** This is the "Domains are types" rule of the underlying space essay (`underlying-space.md:2796`), and a binned key follows it today. Every group of a binned key computes the same cells from the column's type, empty ones included, so the gaps in the binned render above are not special code. A plain key breaks the rule today in these places.

1.  **No inferred levels.** `applySchema` infers a domain only for a column whose values are all numbers (`columnDomains`, `schema.ts:991` to `:1010`). A text column gets `HasLevels` only when the schema declares a domain (`schema.ts:483`).
2.  **The split lists only the keys its rows have.** A plain key groups its rows (`Map.groupBy`, `datumProjection.ts:757`), and declared levels only reorder those keys (`orderByLevels`, `schema.ts:1097`). A binned key lists every cell (`binEntries`, `datumProjection.ts:571`).
3.  **A palette counts only the keys seen.** A key's color is its place among the values seen in the render, ordered by the levels (`_node.ts:1430` to `:1446`), not its place in the levels. So a level no row has moves every later color.
4.  **The keyed domain table skips lists of keys.** It adds only continuous spaces (`keyedDomains.ts:135`, and `:173` for nice ticks). The design note gives the reason, "An ordinal axis's measure is the grouping field. It is a title, not a unit" (`measure-keyed-domains.md:266`).
5.  **A spread's ordinal space is over its children's keys** (`constraints/distribute.ts:598`).

Changing 1 to 3 is the whole change for one chart. Every group of one chart carries the same column type, so every group lists the same levels and makes an empty group for a missing one, as a bin does. Point 5 needs no change, because the children now include the empty groups. Point 4 needs none for one chart either, because the groups already agree before any union. An empty group calls the author's mark with no rows, as an empty cell does today. "Empty keys are blank marks" below shows what that draws and what size it has.

Two cases look like special cases and are not.

- A function `by` has no column, so its key is typed at the split over the rows the split sees, and each group lists its own keys. That is the type rule applied where the key is defined. A `derive` at the top types it over all the rows and gives gaps.
- A raw number used as a key has an interval as its domain, not levels, so the split groups by the values present, as today. The type system proposal makes this a lint that suggests a bin or `Domain.discrete`, and both give gaps.

### The wall: panels that each work out their own levels

<span class="new">Revised 2026-12-04, round 4</span> The gaps need the full list of levels at the split. A split makes one group for every level it knows, and "Empty keys are blank marks" below says what an empty group draws. The split knows the full list in two cases.

- The levels are declared on the column's type.
- One chart is given all the rows. Its column types are worked out over all of them, and a split hands each group its rows with those types, so a nested chart under the split still knows every level.

One case is left. The levels are not declared, and the panels are separate `chart(...)` calls, each given its own rows, so each works out its own list of levels. The range examples are this case, where each panel is `chart(at(s))` and `at` is a plain JavaScript filter. Station C has no Q1 row, so C's list is Q2 to Q4 and A's is Q1 to Q4.

```js
// Rain by quarter at three stations. Station C has no Q1.
const panel = (s, opts) =>
  chart(at(s), { w: 120, h: 140, ...opts })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "quarter" }));
```

```js
// (b) Every panel restates the same palette. C comes first.
spread({ dir: "x", spacing: 40 }, [
  panel("C", { color: Color.palette("tableau10") }),
  panel("A", { color: Color.palette("tableau10") }),
  panel("B", { color: Color.palette("tableau10") }),
]);
```

![Three rain panels. C has three bars, Q2 to Q4, where A and B have four](img/range-same-palette.png)

_Render of today, the story RangeSamePalette. This is what the author sees in this case. C has three slots and A and B have four, so C's Q2 sits where the others have Q1. The colors are off too, because C is drawn first, its Q2 takes the first color, and Q1 and Q2 both draw blue._

The answer for this case is a declared shortcut with no engine change. Declare the levels, or pass all the rows to one chart. Both draw C with an empty Q1 under the proposed rule.

```js
// The wall, fix 1. Declare the levels. Each panel is its own
// chart with its own rows, and every panel's split lists the
// declared levels, so C gets an empty Q1.
const Quarter = Unit({
  domain: Domain.discrete(["Q1", "Q2", "Q3", "Q4"]),
});
const panel = (s) =>
  chart(at(s), { schema: { quarter: Quarter } })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "quarter" }));
spread({ dir: "x", spacing: 40 }, [panel("A"), panel("B"), panel("C")]);
```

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

A lint could tell the author. All the charts in one render are built before layout, so the engine could compare the lists of levels that separate charts work out for the same column and warn when they differ, e.g., "Panels list different levels of quarter. C has no Q1. Declare the levels, or chart all the rows together." It is not built. It cannot see panels drawn by separate renders.

Two designs were considered and are no longer proposed.

- Joining the panels' column types before any of them splits. It would need every panel's rows typed before the tree is built, and an order for joining two lists in first-seen order, and the shortcut above gives the same picture with no engine change.
- Placing each child of a `spread` at its key's place in a shared list of keys, as a band scale does. Josh's reason rules it out: "I don't think we should change how spread's layout works."

### The two halves

One word need not cover both halves. The type and `scales` own the domain, and a stated size owns the fit, as ggplot2 splits them into `scales` and `space`. Picture 2a is a narrower list of keys alone, and 2b is that list plus a size. The range examples below test the same split on colors and sizes.

## Empty keys are blank marks <span class="new">Added 2026-12-04, round 4</span>

Josh asked whether the gaps default can be sugar for the full spread, with a blank mark for each empty key, and with no change to how `spread` lays out its children. It can. A split over a key whose levels are on its type makes one group for every level. A level with no rows still gets a child, and the child draws nothing. Then `spread` lays out the full list as it does today. What is left is what that child is and what size it has.

### The desugaring written by hand

Everything in this section can be written in today's API. The data is the grouped bars from "Grouped bars where some groups lack keys", where South has no c and West has only b and c. A placeholder row fills in each missing key, and a small function draws a chosen child for a group with no real rows. Every picture below is a real render of a story in `ScaleScopes.stories.tsx`, with its code directly above it.

```js
// The gaps default written by hand in today's API. Every group
// gets a row for every key, and a missing key's row is a
// placeholder. orEmpty calls the mark with a group's real rows,
// and calls `empty` for a group with none. The story file
// ScaleScopes.stories.tsx has this code.
const full = GROUPS.flatMap((group) =>
  KEYS.map(
    (key) =>
      sales.find((r) => r.group === group && r.key === key) ?? {
        group,
        key,
        value: 0,
        empty: true,
      }
  )
);
const orEmpty =
  (mark, empty) =>
  (rows, ...rest) => {
    const real = rows.filter((r) => !r.empty);
    return (real.length ? mark : empty)(real, ...rest);
  };
```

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

The three candidates for the empty child are these.

- **E1.** `blank()` with no size. Its `w` and `h` default to 0. This differs from `rect()`, where a missing `w` fills the slot.
- **E2.** The author's mark called with no rows. A channel read from a column has no rows to read, so a size from the data is 0 and a size in pixels or from the slot stays as written.
- **E3.** `blank()` given a size, here `w: 20`, or `h: 20` when the split is along y.

### What main puts in an empty bin

A binned key already keeps its empty cells on main, so it is the precedent inside GoFish. An empty cell is a group with no rows (`binEntries`, `datumProjection.ts:571`), and the split calls the author's mark with that empty list. So main's rule is E2. There is no blank and no second mechanism. The empty cell gets whatever size the mark has with no data.

```js
// (vii) Main today, with no placeholder rows. The key is the
// same column as a number, 0 to 3, binned, so every group has
// every cell. Each picture below uses one of these marks.
chart(salesN, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({
      by: field("k").bin(Binning.step(1)),
      dir: "x",
      spacing: 0,
    })
  )
  .mark(rect({ h: "value", fill: "key" }));
// The others: rect({ w: 20, h: "value", fill: "key" }),
// rect({ w: "n", h: "value", fill: "key" }),
// text({ text: "label", fill: "key" }),
// circle({ r: "value", fill: "key" }), and the stack
// stack({ by: field("k").bin(Binning.step(1)), dir: "y" }).
```

![Six charts over a binned key, each with empty cells](img/ek-binned.png)

_Render of main, the story EmptyBinned. Each chart is one mark over the binned key, with no placeholder rows._

Here is what main draws in an empty cell, and its size, mark by mark.

- A bar that fills its slot draws a bar of height 0 in a full slot, so the key leaves a gap of one bar width.
- A bar with `w: 20` draws a bar of height 0 and keeps its 20 px, so the key leaves a 20 px gap.
- A bar with `w: "n"` has no width datum, so its width is 0 and the key leaves no room.
- `text({ text: "label" })` draws the word "label" in black. This is the bad case. A string names a column only when the first row has that column (`firstRowValue`, `channels.ts:409`), so with no rows the string is the literal text. The fill is the literal string "key" for the same reason. It is not a valid color, and it does not show on the bars only because their height is 0.
- `circle({ r: "value" })` draws a circle of radius 0, so the slot is 0 wide and the spacing on both sides of it stays.
- In a stack, the bar of height 0 adds nothing, as it should.

So main's rule answers the size question already, and it has one bad case, the string that turns into literal text. The cases below test the three candidates against it.

### Each candidate on each case

#### (i) Bars that fill their slot

```js
// (i) Bars that fill their slot, the equal case.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(orEmpty(rect({ h: "value", fill: "key" }), EMPTY));
```

![E1 has no gaps; E2 and E3 have gaps](img/ek-fill.png)

_Render, the story EmptyFill._

An author most likely wants a gap of one bar width. E2 gives it with nothing written. E1 gives no gap at all, because its slot is 0 wide, so it draws picture 2a. E3 gives a 20 px gap next to bars that are about 22 px, and the author cannot know the bar width ahead of time, because the engine solves it from the room.

#### (ii) Bars with a pixel width

```js
// (ii) Bars with a pixel width.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(orEmpty(rect({ w: 20, h: "value", fill: "key" }), EMPTY));
```

![E1 has no gaps; E2 and E3 leave 20 px gaps](img/ek-pixel-width.png)

_Render, the story EmptyPixelWidth._

An author most likely wants a 20 px gap. E2 gives it, because the mark keeps its own `w: 20` with no rows. E3 gives it only because the author wrote 20 twice. E1 gives no gap.

#### (iii) Bars with a width from the data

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

![E1 and E2 leave no room; E3 leaves 20 px](img/ek-data-width.png)

_Render, the story EmptyDataWidth._

An author most likely wants no room, because a key with no rows has no share. E1 and E2 both give it. E3 leaves 20 px that stand for nothing in the data.

#### (iv) Marks of different sizes: text and circles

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

![E2 draws the word label in black for each missing key](img/ek-text.png)

_Render, the story EmptyText._

```js
// (iv) E2 again, with the columns named by field(...). A string
// names a column only when the first row has it, so with no
// rows "label" is the literal text "label". field("label") with
// no rows has no value, so nothing is drawn.
const label = text({
  text: field("label"),
  fill: field("key"),
});
chart(full, { w: 560, h: 40, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 4 })
  )
  .mark(orEmpty(label, label));
```

![With field accessors, nothing is drawn for a missing key](img/ek-text-field.png)

_Render, the story EmptyTextField._

```js
// (iv) Circles with a radius from the data.
chart(full, { w: 420, h: 60, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 2 })
  )
  .mark(orEmpty(circle({ r: "value", fill: "key" }), EMPTY));
```

![E1 and E2 leave no room; E3 leaves 20 px](img/ek-circles.png)

_Render, the story EmptyCircles._

Labels and circles have no common slot width, because each one's size comes from its own content or data. An author most likely wants nothing drawn and no extra room. E1 gives that. E2 gives it for circles, and for text only once the string bug is fixed. With `field("label")` it already gives it. E3 adds 20 px that match no sibling. In all three, the empty child still has the spacing on both sides, so a missing key shows as two spacings with nothing between them.

#### (v) A spread with spacing

```js
// (v) The inner spread has spacing 8.
chart(full, { w: 420, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 8 })
  )
  .mark(orEmpty(rect({ h: "value", fill: "key" }), EMPTY));
```

![E1 leaves two spacings around nothing; E2 leaves one slot](img/ek-spacing.png)

_Render, the story EmptySpacing._

An empty child takes the spacing on both sides, whatever its size, because `spread` is unchanged. With E1 the missing key shows as two spacings, 16 px, with nothing between them, which is narrower than a bar and reads as a mistake. With E2 the missing key's slot is one bar plus its spacing, so every key keeps its place. An author most likely wants E2.

#### (vi) The same along y, and inside a stack

```js
// (vi) The same in dir: "y". E3 is blank({ h: 20 }).
chart(full, { w: 300, h: 260, color })
  .flow(
    spread({ by: "group", dir: "y", spacing: 16 }),
    spread({ by: "key", dir: "y", spacing: 0 })
  )
  .mark(orEmpty(rect({ w: "value", fill: "key" }), EMPTY));
```

![Along y, E1 has no gaps; E2 and E3 have gaps](img/ek-dir-y.png)

_Render, the story EmptyDirY._

```js
// (vi) Inside a stack. E3 is blank({ h: 20 }).
chart(full, { w: 300, h: 120, color })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    stack({ by: "key", dir: "y" })
  )
  .mark(orEmpty(rect({ h: "value", fill: "key" }), EMPTY));
```

![In a stack, E1 and E3 throw, and E2 draws the stacked bars](img/ek-stack.png)

_Render, the story EmptyStack. E1 and E3 throw, and the error is printed in place of the chart._

Along y the result is (i) turned on its side. In a stack an author wants the empty child to add nothing. E2 does, because a bar of height 0 adds 0. E1 and E3 throw. A stack adds data amounts, and a blank with a size in pixels has no data amount to add, even when that size is 0.

### The cases side by side

Case

What an author most likely wants

E1, `blank()`

E2, the mark over no rows

E3, `blank({ w: 20 })`

(i) bars fill the slot

A gap of one bar width

No gap

Yes

A 20 px gap, near but not equal

(ii) `w: 20`

A 20 px gap

No gap

Yes

Yes, written twice

(iii) `w: "n"`

No room

Yes

Yes

20 px for nothing

(iv) text

Nothing drawn, no room

Yes

Draws "label" with a string channel, a bug. Yes with `field(...)`.

20 px for nothing

(iv) circles

Nothing drawn, no room

Yes

Yes

20 px for nothing

(v) spacing

One slot, every key in place

Two spacings around nothing

Yes

Near, as in (i)

(vi) along y

As (i)

No gap

Yes

Near, as in (i)

(vi) stack

Adds nothing

Throws

Yes

Throws

(vii) main, binned

Main draws E2 in every case above, with the same bug.

### The rule and the override

**An empty level's child is the author's mark called with no rows.** That is the whole rule. It is the rule main already follows for an empty bin, so the gaps default for a plain key adds no second mechanism. The child's size is whatever the mark's own options give it with no data, and an author reads that off the mark. A size from the slot stays the slot, a size in pixels stays in pixels, and a size from the data is 0. The default is sugar for code an author can write, which the code below shows, and so an author can also write something else.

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

Two other rules were sketched, and neither is recommended.

- **A blank that takes the slot size its siblings share, and no size when siblings have their own.** The author would have to know how the engine sizes the siblings to predict the gap, and siblings can mix kinds, e.g., some with a size from the data and some without. The author would have to work out the gap case by case, and Josh has rejected rules like that (\#1126). It also has no spelling an author could write.
- **A fixed blank, E3.** The author must know the slot width, which the engine solves from the room, and the blank throws in a stack.

The recommended rule has these failure cases.

- A string channel turns into literal text with no rows, so `text({ text: "label" })` draws "label" in every empty slot. The fix is in the channel, not in the rule. A string should name a column when the rows' column type has that column, not when the first row has it. An empty group would then carry the column types, as a split leaf over a distribution already does (`copyColumnTypes` in `distEntries`). Until then, `field("label")` works.
- A mark with a constant part draws it in every empty slot, e.g., `text({ text: "n/a" })` or a bar with a stroke. That is what the author wrote, and the override below changes it.
- A mark function that reads `rows[0]` throws on an empty group. It throws on an empty bin today too.
- A mark whose size comes from its own data, such as a circle, leaves two spacings around nothing.

The override needs no new option. `dropEmpty()`, which is decided, removes the empty slot. The mark is already a function of its group's rows, so an author who wants another size or a placeholder mark writes the mark as a function and checks for no rows.

```js
// Override 1. Remove the empty slot (decided).
spread({
  by: field("key").dropEmpty(),
  dir: "x",
  spacing: 0,
});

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

```python
# Override 1. Remove the empty slot (decided).
spread(by=field("key").drop_empty(), dir="x", spacing=0)

# Override 2. Give the empty slot its own size or its own mark.
chart(sales, schema={"key": Key}).flow(
    spread(by="group", dir="x", spacing=24),
    spread(by="key", dir="x", spacing=0),
).mark(
    lambda rows: (
        blank(w=20)
        if len(rows) == 0
        else rect(w=20, h="value", fill="key")(rows)
    )
)
```

## A fork for unit keys <span class="new">Revised 2026-12-04, round 3</span>

Round 2 found that the decided rule fails on picture 2a when the dense list is written in `scales`. The column "key" is read by the inner position and by the fill. `scales: { key: "independent" }` names the unit, so it frees both, and each group colors its own keys from the start of the palette. Round 2 offered two forks to fix it, a kind under the unit (Fork 1) and a palette by declared level (Fork 2).

Round 3 removes the need for either. The dense list is `field("key").dropEmpty()` on the split, which narrows only the split, and a palette colors a level by its place in the type's list by default. "T3" in "Domains and types" shows both forks beside T1. The keys of `scales` stay units with no nested kind.

## Does stating a range make a chart own the scale? <span class="new">Added 2026-12-04, after Josh's note</span>

The scale ranges sign-off (\#1324) made `color: Color.palette(...)` the range for every color mapping and `color: { Region: Color.palette(...) }` the range for one unit. It also signed off, in spirit, that "a nested chart that keys a unit owns an independent scale". That is rule (i) below. Josh was unsure when independence is needed and asked for cases. Size ranges are still open. The two rules are these.

- **Rule (i).** A range stated on a nested chart makes that chart own the scale, its domain and its fit, and draw its guide.
- **The fit-only rule**, which this page recommends. A range stated on a nested chart sets only how the scale is drawn below that chart, over the domain of the scope around it. Only `scales` gives a chart a domain of its own.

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

The decided type rule already fixes this bug under the fit-only rule. Change 3 in "The one rule that makes the gaps" gives a level the color at its place in the declared list, so Q2 is orange in every panel whichever chart is drawn first. Rule (i) brings the bug back as the intended behavior. With inferred levels, each panel here types its own rows, so the fix needs the declared shortcut from "The wall".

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

Rain is both the height and the fill in this example, and the keys of `scales` are units, so this also gives C its own y axis, 0 to 8. The fit-only rule has no way to write rule (i)'s exact picture, C's own color extent over the shared y axis. Rule (i) writes it, if it owns only the color scale. Round 2 met the same case on the grouped bars, one unit read by two channels where only one should change. There a `dropEmpty()` on the split answered it, and a continuous color has no split to put it on.

```js
// (f) Every panel restates the same gradient, and C comes first.
const panelG = (s) =>
  chart(at(s), { w: 120, h: 140, color: blues })
    .flow(spread({ by: "quarter", dir: "x", spacing: 2 }))
    .mark(rect({ h: "rain", fill: "rain" }));
spread({ dir: "x", spacing: 40 }, [panelG("C"), panelG("A"), panelG("B")]);
```

![A's and B's bars are all the darkest blue, and the legend runs from 2 to 7](img/range2-gradient-restated.png)

_Render of today, the story GradientRestated. This is a bug. C is drawn first, so C's own extent, 2 to 7, becomes the gradient for the whole render. Every bar in A and B is above 7 and draws the darkest blue, and the one legend runs from 2 to 7._

The same code, read under rule (i).

![Each panel runs from pale to dark blue over its own extent](img/range2-gradient-restated-own.png)

_Render of a stand-in, the story GradientRestatedOwn. Each panel's gradient runs over its own extent, so C's Q4 at 7 mm is as dark as B's Q1 at 95 mm. Rule (i) would also draw three legends._

The same code, read under the fit-only rule.

![One blue gradient over 2 to 95. C's bars are nearly white.](img/range2-gradient-once.png)

_Render of today, the gradient stated once. Restating the same gradient changes nothing, so the fit-only rule draws this._

The restated gradient is the same case as (b). An author who repeats a gradient in a helper means one gradient, and rule (i) silently gives every panel a different meaning for each blue.

### What the type decision settles <span class="new">Added 2026-12-04, round 5</span>

For a key with declared levels, the list of values is on the type, so a palette has no list of its own to take. Under the fit-only rule, a palette maps the declared list in order. Rule (i) can differ from that in only one way. It can make the palette narrow the list to the levels in the chart's rows, which is the job of `dropEmpty()` on a split and of `scales`. In (a), (b) and (e) that drops C's declared Q1 slot and moves C's colors, and in (b) it makes today's bug the rule. If rule (i) narrowed only the color and kept the Q1 slot, C's Q2 would still take the first color. If rule (i) kept the declared list instead, it would draw the same picture as the fit-only rule. So for a declared key, rule (i) either undoes the declaration or draws nothing different.

The same holds for inferred levels in one chart, because the split hands each panel the column's type over all the rows. Only separate charts, each given its own rows, still differ, and that is "The wall" with its declared shortcut.

These are still a real choice.

- A continuous color, (f).
- A size range, (c).
- A position range, (d). Main already does the fit only here, and no one has asked for a sized panel to own its domain.

A declared continuous domain would not settle these. If rain were declared from 0 to 120, that would be the shared extent, and rule (i) would still give C the extent of its own rows, as `scales` does in "The continuous examples under the type rule".

So the question is smaller. It is now this. When a nested chart states a range for a continuous scale, e.g., a color gradient or a size range, does the chart draw that range over the extent shared with the charts around it, or over the extent of its own rows? The fit-only rule says the shared extent, and a chart gets the extent of its own rows only from `scales`. The cost is the one in (f). With `scales` keyed by unit, a chart cannot take its own extent for the color of a unit and keep the shared extent for its position.

### What the examples say

- (a) A different palette for a declared key. The fit changes and the declared list stays. Rule (i) drops C's Q1.
- (b) The same palette restated. The fit-only rule keeps both halves shared. Rule (i) makes today's bug the rule.
- (c) A size range on an inset. Still a real choice. The fit-only rule draws smaller dots for the same counts.
- (d) A panel's own height. Main already does the fit only.
- (e) A theme override. The same as (a), as in Typst and CSS.
- (f) A continuous color. A real choice for an override, and the fit-only rule for a restated gradient.

Rule (i) is never the picture an author most likely wants for a key, and for a continuous scale it is one of two reasonable pictures. The rule the examples point to is the fit-only rule. Ownership follows the half. A stated range restates the fit for the chart's subtree and never splits the domain, and the domain splits only in `scales`. This narrows the in-spirit sign-off. Keying a unit in `color` sets how that unit is drawn below the chart, and owning the unit's values is written in `scales`. It is the same split as size and `scales` on the grouped bars.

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
- <span class="decided">Decided 2026-12-04</span> The plain grouped bar chart draws gaps for missing keys, as Plot, Vega-Lite and Plotly do. <span class="decided">Decided 2026-12-04</span> The gaps come from the type, not from `scales`. A key's levels are on its column's type, declared or inferred where the data is typed, and every split lists them all, as a binned key does today (\#1147). Dense groups are `by: field("key").dropEmpty()`.
- <span class="new">Added 2026-12-04, round 4</span> An empty level's child is the author's mark called with no rows, as for an empty bin on main. `spread` does not change. The override is the mark written as a function of its rows. The string channel that turns into literal text with no rows is a bug to fix with it.
- <span class="new">Revised 2026-12-04, round 4</span> Panels that are separate `chart(...)` calls, each given its own rows, each work out their own list of levels. They line up only when the levels are declared or all the rows go to one chart. This is a declared shortcut with no engine change, and a lint could warn when the lists differ.
- <span class="new">Added 2026-12-04, round 3</span> The type gives what is possible and what shares, the data in a scope gives the extent, and the view gives the fit and any override. `scales` is about the last two, so it keeps its job for continuous units and needs no kind for keys.
- <span class="new">Added 2026-12-04, after Josh's note</span> Ownership follows the half. `scales` owns the domain. A stated size or range owns only the fit, for the chart's subtree. Today's sized nodes already work this way for position. <span class="new">Revised 2026-12-04, round 5</span> For a key the type decision settles this, and the open part is a continuous scale, e.g., a gradient or a size range.

**The runner-up is D.** <span class="decided">Decided 2026-12-04</span> It waits for a real example. It would become the pick if real gallery examples need a scale grouped by a key that is not a subtree, such as the grouped bars with a scale per city above. If it comes, `per` is a value of the same `scales` option on the top chart, and A's form stays as the subtree case. B is sugar for A and is not needed. C is rejected, because a unit already names what shares, and the case only C reaches, two renders on one page, is better served by declaring the domain on the column's type.

<span class="new">Revised 2026-12-04, round 3</span> Round 2 found the grouped bars with missing keys to be a second case only C reached, one column whose position is per group and whose color is shared. Under the type rule every approach draws it with `dropEmpty()` on the split, so C stays rejected and no fork is needed.

## Related issues

- **\#1056.** Is the chart the only root of a continuous space? It splits the owner of a scale from the node that draws its axis. This proposal is its answer for scales, and "Ordinal scales, and the two halves of a scale" answers its question 4.
- **\#954.** Under middle alignment, each row got a scale of its own as a side effect, and the fix waits for this choice.
- **\#581.** Renaming the deleted `sharedScale` option to `scaleRoot`. Still open, and it closes with this.
- **\#1129.** Deleted `sharedScale`, keyed domains by unit, and left open which opt-out to name.
- **\#1114.** A size never splits a domain, and every sized node solves.
- **\#1122.** A unit from a key column, which covers some cases that look like scopes.
- **\#1147.** Categorical levels are part of the schema, so every group keeps every level. This is T2, and the decided gaps default. <span class="new">Added 2026-12-04, round 3</span>
- **\#997 and \#1001.** The column's type gives a scale's default domain, and a scale may still narrow or reverse it for one encoding. <span class="new">Added 2026-12-04, round 3</span>
- **\#1301.** Turning nice ticks off, or setting a domain by hand, which are the view part of a domain. <span class="new">Added 2026-12-04, round 3</span>
- **\#972 and \#967.** Area circles and fitting a pack to its bounds, where the size scale question came up.
- **\#1324 and \#1322.** Ranges for color and size scales, and legends. A size legend does not exist yet.
- **\#1396.** Themes, where the same "nearest ancestor wins" shape is proposed for styling.
- **\#616.** `.layer()` and `resolve`, which treat a nested chart as a unit.

## Decisions

<span class="decided">Decided 2026-12-04</span> The keys of `scales` are units, and D's `per` waits for a real example.

<span class="decided">Decided 2026-12-04</span> Grouped bars with missing keys leave gaps by default, a slot for every key.

<span class="decided">Decided 2026-12-04</span> A key's list of levels lives on its column's type (T1 and T2 in "Domains and types"), and dense groups are written `by: field("key").dropEmpty()` on the split. There is no "key scale", and round 2's two forks go away.

<span class="new">Revised 2026-12-04, round 4</span> These are open.

1.  <span class="new">Revised 2026-12-04, round 5</span> When a nested chart states a range for a continuous scale, e.g., a color gradient or a size range, does it draw that range over the extent shared with the charts around it, or over the extent of its own rows? The page recommends the shared extent, so a stated range sets only how the scale is drawn below that chart, and only `scales` gives a chart its own extent, as a size already does for position on main. For a key, the decision that levels live on the type has settled the rest. A palette maps the declared or inferred list in order and never changes it, because rule (i) there either drops declared levels or draws the same picture. Examples (c), (d) and (f) are the evidence that is left. The cost is that a chart cannot take its own color extent for a unit and keep the shared position extent for the same unit.
2.  Should an empty level's child be the author's mark called with no rows, as "Empty keys are blank marks" recommends? It is what main does for an empty bin. A bar that fills its slot leaves a slot, a 20 px bar leaves 20 px, a size from the data leaves no room, and in a stack it adds nothing. The override is the mark written as a function of its rows, and `dropEmpty()` removes the slot. The alternative is a blank sized from its siblings, which an author would have to work out case by case. The string channel that turns into literal text with no rows would be fixed in the same change.
3.  For panels that are separate `chart(...)` calls, each given its own rows and so each with its own list of levels, is the declared shortcut enough? The author declares the levels or passes all the rows to one chart, with no engine change. The open part is whether to build the lint that warns when such panels list different levels of one column.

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
// T1. The key is a unit with a domain, the form on main today.
// Every group's split lists every level, so a missing key
// leaves a gap. The fill colors each level by its place in the
// list, so b has one color everywhere. No scales entry.
const Key = Unit({
  domain: Domain.discrete(["a", "b", "c", "d"]),
});
chart(sales, { w: 420, h: 220, schema: { key: Key } })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({ by: "key", dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "value", fill: "key" }));
```

```js
// T1, dense groups. The split drops the levels its own rows
// lack. Only this spread's list narrows. fill still reads the
// column's type, so b keeps one color everywhere.
chart(sales, { w: 420, h: 220, schema: { key: Key } })
  .flow(
    spread({ by: "group", dir: "x", spacing: 24 }),
    spread({
      by: field("key").dropEmpty(),
      dir: "x",
      spacing: 0,
    })
  )
  .mark(rect({ h: "value", fill: "key" }));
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
// The rule this page recommends. A stated palette or size
// sets the fit for the chart's subtree, over the domain of
// the scope around it. Owning the domain is written in scales.
chart(at("C"), {
  color: Color.palette(["#222", "#555", "#888", "#bbb"]),
}); // fit only
chart(at("C"), { scales: { quarter: "independent" } }); // domain and fit
```

```js
// Override 1. Remove the empty slot (decided).
spread({
  by: field("key").dropEmpty(),
  dir: "x",
  spacing: 0,
});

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
