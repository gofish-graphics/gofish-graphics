---
title: Color Scale Resolution
section: Layout & Rendering
order: 62
group: Scale Resolution
status: draft
covers:
  - packages/gofish-graphics/src/ast/colorSchemes.ts
  - packages/gofish-graphics/src/ast/_node.ts
  - packages/gofish-graphics/src/color.ts
  - packages/gofish-graphics/src/colorModes.ts
  - packages/gofish-graphics/src/ast/roles.ts
  - packages/gofish-graphics/src/ast/theme.ts
  - packages/gofish-graphics/src/ast/font.ts
  - packages/gofish-graphics/src/families/font.ts
---

# GoFish Color Scales

## API

```ts
// Palette — discrete colors, cycles by index or maps by key
chart(data, { scales: { discrete: { color: Color.palette("tableau10") } } });
chart(data, {
  scales: {
    discrete: { color: Color.palette(["#e41a1c", "#377eb8", "#4daf4a"]) },
  },
});
chart(data, {
  scales: { discrete: { color: Color.palette({ Salmon: "#e15759" }) } },
}); // unmapped → "#ccc"

// Gradient — continuous, interpolates in CIE Lab (D65) via culori
chart(data, { scales: { continuous: { color: Color.gradient("blues") } } });
chart(data, {
  scales: { continuous: { color: Color.gradient(["#f7fbff", "#6b0808"]) } },
});
```

Combined with marks:

```ts
chart(seafood, { scales: { discrete: { color: Color.palette("tableau10") } } })
  .flow(
    spread("lake", { dir: "x" }),
    spread("species", { dir: "x", spacing: 0 })
  )
  .mark(rect({ h: "count", fill: "species" }));
```

---

## Types

```ts
type PaletteScale = {
  _tag: "palette";
  values: string | string[] | Record<string, string>;
};
type GradientScale = { _tag: "gradient"; stops: string | string[] };
type ColorConfig = PaletteScale | GradientScale;

Color.palette(values); // constructor
Color.gradient(stops); // constructor
```

`_tag` is the explicit user intent — scale behavior is determined by `_tag`, not inferred from data type.

---

## How It Works

### Palette

- `string` → named scheme, cycle by index
- `string[]` → cycle by index
- `Record<string, string>` → direct key lookup; unmapped values fall back to `"#ccc"` automatically

### Gradient

- `string` → named scheme stops, interpolate in CIE Lab (D65 white point, CSS Color 4 conversions) via culori
- `string[]` → use as stops, interpolate in CIE Lab (D65 white point, CSS Color 4 conversions) via culori
- A gradient becomes a single **continuous color scale** — `createGradientScale(config, [min, max])` returns a reusable `(value) => string` (stops parsed once, `t = (value - min) / (max - min)` clamped to `[0, 1]`, each lookup computed afresh so a value's color never depends on earlier lookups; a `NaN` value gives `#cccccc`). This one `scaleFn` is the source of truth for the encoding: both the mark fills (`resolveColorChannel`) and the [ramp legend](/internals/frontend/legends)'s samples read it, so a value and its color on the ramp always agree. `min`/`max` span every value of the scale in its scope, wherever the statement is (see below), the keyed domains of its unit there (see [One domain per field](#one-domain-per-field)), and, where every column of it declares both ends (`Domain.continuous({ min, max })`, `HasEnds`) and no `scales` entry states the domain, those ends (`domainRule`, the rule an axis reads too). `collectColorValues` collects the hull of the ends as it collects the midpoints.
- A gradient over a field whose unit diverges from a value (`Unit({ traits: [Trait.diverging(0)] })` in its `typed` entry, `HasMidpoint` with no `HasLevels`) puts its middle stop at the midpoint: `createGradientScale(config, [min, max], midpoint)`, `t = 0.5 + (value - midpoint) / (2 · reach)`, where `reach` is the larger of the domain's distances from the midpoint. Both sides change at one rate per unit of data, so the farther side reaches its end stop and the nearer one stops short. The domain is not widened, so the colorbar shows the domain only. The midpoint is a fact about the field, so it is stated on the type and not on the gradient: `Color.gradient(stops)` takes nothing else. `collectColorValues` collects the midpoint of each value's column (`ColorValues.midpoints`, `undefined` for a column with none), and `fitColorDomains` gives the gradients of a domain a midpoint only when every column of it states the same one; columns that state none, or different ones, give none.

### Named scheme registry (`colorSchemes.ts`)

| Name        | Type     |
| ----------- | -------- |
| `tableau10` | palette  |
| `viridis`   | gradient |
| `blues`     | gradient |
| `reds`      | gradient |

### Color resolution (`_node.ts` `resolveColorScale()`)

A color scale is a domain and a range, found apart. The domain is owned by a
scope (below); the range is found from the mark.

1. **Domains.** One breadth-first walk makes, on every scope, one `ColorDomain` per unit its values come from, and records on each node that holds data paints the domain of each paint (`_paintDomains`). The same walk records on each node the `scales` records around it that state a color, nearest first (`_colorStatements`); a node that states none shares its parent's list.
2. **Values.** `collectColorValues()` walks the render root once, in pre-order, and collects each domain's unique values in encounter order, skipping a value that is a literal CSS color (`isLiteralColor`: a string that starts with `#`, `rgb` or `hsl` and parses as a color, so `"#1"` is a category; a named color is a category too, since a column of categories may hold such words). Such a value is drawn as itself under every range: it takes no slot and no legend entry, and the scale that misses it draws it as it is (`resolveColorChannel`). The domain records that one reached it (`literalColors`), and a field's own entry that states a color for a field of nothing but literal colors is an error (`checkLiteralColorField`). It collects the columns they come from, their declared levels, and the midpoints their columns of numbers diverge from. The pass reads each paint once, however many charts state a color, so its work grows with the figure.
3. **Ranges.** Each paint takes the range `rangeAround(statements, domain)` gives: the nearest statement that names its unit, else the nearest kind key for its values. The outermost statement is the light theme (`OUTERMOST_STATEMENTS`, `ast/theme.ts`), which states both kind keys, `discrete` and `continuous`, so the theme's palette and gradient are the defaults and every domain finds a range. `drawnScale(domain, range)` makes one `ColorUnit` per domain and range, keyed by the range's value (`rangeKey`, its JSON with each function or class instance compared by identity), so equal ranges stated apart are one scale. The lookup is cached per list of statements and domain.
   - `"gradient"` → the scale keeps the gradient (`colorConfig`) and no per-value map. Its domain and `scaleFn` are fit later, by `fitColorDomains` (see [One domain per field](#one-domain-per-field)), once per domain, so every gradient drawn over one domain spans one interval: sibling charts that each state one gradient share one extent, whatever their order (#1422), and two gradients stated on two groups of one field span the same values. A gradient maps numbers: over a domain with no number, `rangeAround` passes it over and looks further out.
   - `"palette"` → `assignPaletteColor(config, key, index)` per value of the domain into the `color` map (`CategoricalScale`). The index is the value's place in the domain, so a value has one slot in every palette of its domain, whatever order the marks under each statement list it in. When every value was read from a column whose levels its `typed` entry declares (`HasLevels`, from `Domain.discrete`, carried on the value as `DatumValueImpl.fieldType`), and those columns' levels are the same list, compared by value, the values are placed in the levels' order instead, so the legend follows the declared order even when the first row lacks a level (see [Column types](/internals/core/underlying-space#column-types-typed-data)). TODO(#996): a default diverging palette for a column with `HasMidpoint`, neutral at the midpoint.

A color scale belongs to a scope and to a unit. The scope is the chart that
owns the values' scale: the nearest chart around the node that holds them
whose `scales` names their unit, or is `"independent"`
(which owns every color, one read through a function included, `colorOwner`), else the render root
(`GoFishNode.colorScopeOf`, `scaleScopes.ts`). Within a scope, the values of each unit have a scale of
their own (`colorKey`). The unit is the one the column's type declares, by
its name, or, for a unit of levels, by its levels, which compare by value as
the legend's order does (#1197); a column with no declared unit is its own
unit (#1114). So a domain never mixes units, two charts that state different
gradients on different columns each map their own column over its own
extent, and two columns of one unit of levels share one scale and one
legend entry. The pass makes every domain
before it reads any value.

Every paint a node has takes part: a node lists its paints (`paints`: a
shape's fill and stroke), and the pass binds each data-valued one, on the
node that holds it, to the scale of its unit in that node's scope
(`GoFishNode.colorScaleOf`). The nodes of a pattern's unit hold their
paints in the scope of the node the pattern paints. Shapes read their paint
with `resolvePaint(fill, node, pageBox)` (`paint.ts`), which reads that
binding. The binding is per node, so one paint object held by nodes in two
scopes (one `datum("x")` in two charts that each own their colors) is drawn
by each scope's own scale. A value borrowed from another node is drawn with
the node it is borrowed from: a connector borrows the color value of the
first mark it connects (its `color`), and draws in that mark's color even
when the mark is inside a chart that owns its color scale and the connector
is not. A node made after the pass (a chrome ring) changes nothing.

A fill and a stroke follow one rule: every data paint takes a scale. A
function's values are data like a column's, so a stroke
`d => d.rain > 50 ? "black" : "white"` maps `"black"` and `"white"` to
palette colors and lists them in the legend. (A value that is already a
hex, `rgb` or `hsl` color is drawn as it is under every range.)
A literal color is given as a constant (`stroke: "black"`), which no scale reads. A function reads no
column, so its values have a scale of their own in the scope, apart from a
column's even when they are the same categories: `fill: "station"` beside
`stroke: d => d.station` lists each station twice. Reading both from the
column (`stroke: "station"`) gives them one scale.

A statement is a `color` in a chart's or a layer's `scales`. It gives the
range of the values under the node that states it, and nothing else: the
domain stays the one around it (#1324, "every part a definition leaves out is
inherited"). A paint takes the `color` of the nearest entry its values answer
to (a key that names their unit, `colorNames`: a declared unit's name, or
a plain column's, `scales: { species: { color: P } }`, matched through the names the pass
records on the domain, `ColorDomain.names`), else the color of the nearest
kind key for its values: `continuous` (a gradient) for a domain with a numeric
value, `discrete` (a palette) for any other. A unit's own entry comes before
every kind key, however near the kind key. `discrete` never colors numbers: a
domain of numbers with no color of its own takes the nearest `continuous`
gradient, which the outermost theme always states. A column of numbers that wants a
palette names itself (`scales: { cyl: { color: Color.palette(...) } }`). So a
nested chart that states another palette for a shared column draws its own
marks in it over the shared domain, and two charts that state different
ranges on one column each draw their own marks in their own range.

A scope's legend draws one entry per scale drawn over a domain it owns: one
per range its values are drawn in, in first-seen order. A range no mark is
drawn in has no entry, and a range restated equal by value is the same
entry. The render root's legend sits beside the whole graphic and a nested
owner's beside that chart, unless its `legend` or the render's turns color
off. A nested chart that states only a range draws no legend of its own: its
entry is in the legend of the chart that owns the domain. Two units colored
in one scope each take the palette from its start, so
their colors can repeat; where the legends go and how scales of several
columns share colors is left to the legends step (#1322).

A paint may be a pattern (`Pattern.lines({ color: "sex" })`, see
[Rendering: Pattern paints](/internals/core/rendering#pattern-paints)), and a
pattern goes through the same binding as a color. A node's `patterns` are the
patterns among its `paints`. A pattern's unit, built over the node's rows, and
its background are part of that node's drawing, so their data paints are the
node's own (`dataPaints`): the pass binds them in the scope of the node the
pattern paints, as it binds the node's fill. So `Pattern.lines({ color: "sex" })`
under a chart that owns `sex` draws its lines in that chart's `sex` scale. A
node with no pattern allocates nothing for this.

A palette may also hold patterns (`Color.palette([Pattern.lines, Pattern.dots])`):
`assignPaletteColor` returns the pattern as the key's paint, and the scale's
`color` map holds it (`PalettePaint`). A palette of patterns is a range like a
palette of colors, so it is keyed and scoped the same way: a chart that owns
`sex` restarts the palette over its own values, and sibling charts that state
one palette of patterns on a shared scale give one key one pattern. The pass
returns every scale it made and every pattern the tree paints with
(`PaintsFound`). Once the gradients are fit (`fitColorDomains`), `layoutPatterns` builds, for each scale, the
patterns its `color` map maps a value to, with no rows, into that scale's own
`patterns` map, which `resolvePaint` reads, and the legend of the scope that
owns the scale draws them as swatches. A palette pattern's unit has no rows,
so a field name inside it does not read a field; that needs ranges keyed by
unit (#1324).

A node's `color`, the one color that stands for it for a `ref` and for a
connector's default paint, is not read from its paints: each mark declares
it, as a color and never a pattern (`colorOf` in `paint.ts`). A shape
declares its data fill, else its stroke (`shapeColor`); a text its fill; a
tween its data fill. A mark whose declared paint is a pattern has no color,
so a line over it falls back to black. A tooltip's swatch does not read it:
it takes the drawn item's stroke (`interaction/tooltipFocus.ts`).

The scale also records which data fields it maps, not only which values: the
value walk reads the field off each colored node's color value
(`getValueField`) into its domain's `fields`, which each scale drawn over the
domain copies (a set, since one domain can be shared by several layers).
The field is the value's provenance, `DatumValueImpl.field`: `inferColor` sets
it when a color channel named a field (`fill: "product"`,
`fill: field("product")`), and `offset`/`lighten`/`darken` keep it. A function
accessor, a literal, or a hand-made `datum(...)` has none, so the scale knows
no field for it. It is not a quantity and plays no part in unit checking. A legend draws the
scale, so `layout()` reports the fields a rendered legend shows as
`LayoutData.legendFields` (empty when the legend is suppressed). No legend
title reads it yet; `label.angle: "auto"` uses it to decide whether a hidden
category row is still named somewhere (see
[Axes](/internals/frontend/axes#automatic-label-angle-label-angle-auto)).

### Values of a unit written by hand

A value of a unit written by hand (`fill: Tone("muted")`, schema.ts's
`unitValue`) is keyed by its unit (`colorKey` reads its type's `HasUnit`)
and answers to the unit's name (`colorNames` reads its type's `HasUnit`), so it is
drawn through the same scale as a column in the unit, found by the same
walk. `collectColorValues` adds the unit's declared levels to the domain
for it, in order, and never the value: the unit declares its values, so
there is nothing to collect, and a palette list gives each level its place
in the declaration. A domain that a value read from data reaches is marked
`fromData`; a scale drawn over one that none reaches is `declared`, and
`drawsLegend` (`gofish.tsx`) draws no legend for it.

### One domain per field

A unit has one domain in a scope, for position, size and color alike. A
gradient's domain is the union of the numbers it colors and the keyed domains
of its unit in its scope (`KeyedDomains.unitDomain`, matched by the unit's
names, `unitVarNames`). So a column that is both a bar's height and its fill
takes a gradient from 0, where the bars start, and a stacked column's domain
holds the stack's sum. A column that is only a fill keeps its values' extent.
A keyed domain holds drawn values, so `unitDomain` reads each back into the
field's values: it divides by the largest factor a mark of the unit draws a
value at in the scope (a circle of `r` is `2r` across, as `drawnTop` reads
it) and squares away an area channel's root (`rootDepth`). A circle whose
radius and fill read one column takes a gradient from 0 to its largest value.

The color pass runs before `layout()`, and the keyed domains are built inside
it, after the type walk. So the color pass only marks a scale as a gradient,
and `fitColorDomains` (`_node.ts`), called in `layout()` right after
`KeyedDomains.build` (`gofish.tsx`) and before any guide reads the scales, fits each gradient's domain and builds its `scaleFn`. It reads the
keyed-domain table and does not walk the marks again.

The domain statement of the unit's entry in the owning scope's `scales`
(`statedDomain`, `domainRule` in `scaleScopes.ts`) applies here as it does to
position: a stated pair is the domain, and a value past it takes the end
color, since `t` is clamped. `Domain.extent().nice()` rounds the domain
outward with d3's `nice` to 10 ticks; the default and `Domain.extent()` do
not round a gradient.

### Color ops and spectral mixing (`color.ts` `mix()`)

`lighten(t)` and `darken(t)` mix the resolved color `t` toward white or black
with spectral.js, a Kubelka–Munk (paint-like) mix. The theme palettes in
`color.ts` are built with the same mix. spectral.js parses only `#hex` and
comma-separated `rgb()`, and reads any other color as black or NaN. So every
mix goes through `mix`, the library's one public mixing function. It parses
both colors with culori and hands spectral.js `[r, g, b, a]` arrays. Any color
culori parses works: a named color, `hsl()`, `oklch()`, or `rgb(r g b / a)` as
`tailwindColors` writes it.

Alpha interpolates linearly in `t`, as in CSS `color-mix()`; `mix` computes it
itself rather than taking spectral.js's luminance-weighted alpha. The colors mix
premultiplied, also as in `color-mix()`: spectral.js mixes at the color weight
`t·αb / ((1 − t)·αa + t·αb)` rather than `t`, so a transparent color adds no
color of its own. When the alphas are equal (every opaque mix, including the
theme palettes) that weight is exactly `t`, and the result is spectral.js's own. The result is
`#rrggbb` when its alpha is 1 and `rgba(r, g, b, a)` otherwise. A color op mixes toward a white or
black with the color's own alpha, so it keeps the color's opacity. A color
culori cannot parse (e.g. `currentColor`) passes through a color op unchanged. A color with no
color ops returns at once, before any parsing, since every data-bound color goes through
`applyColorOps`.

### Roles and themes

`ast/roles.ts` declares two units with `Unit`: `Tone` (`ink`, `muted`,
`accent`, `background`) and `TextStyle` (`caption`, `label`, `dataLabel`,
`fieldTitle`, `body`, `legendTitle`, `subtitle`, `title`, ordered). The
default options of marks and guides are fixed values of them
(`DEFAULT_TONE`): a rect's fill is `Tone("accent")`, a text's
`Tone("ink")`, an axis's lines and text `Tone("muted")`. `ast/theme.ts`
writes `Theme.light` and `Theme.dark` as plain `scales` records with the
public API, and the pass reads `Theme.light` as the outermost statement of
every render (`OUTERMOST_STATEMENTS`), so a render with no `scales` draws
main's colors.

A role is a hand-written value of its unit, so the pass binds it like any
other: its domain is the unit's levels, its range is found by
`rangeAround`, and the scale is declared, so it draws no legend. A
palette entry that is itself a role (`Color.palette({ yes:
Tone("accent") })`) is resolved in the scale's scope before the scale is
made (`resolveRoleEntries`, `roleColor`), and a loop of roles is an error.

The chrome, the labels and the guides are made after the pass, so their
paints are bound later (`bindLatePaints`): a guide's when it is made, since a
pattern in it is laid out right after, and the rest before lowering, by
`lowerToDisplayList`. A role reads the statements of its node's parent,
its own `scales` first. A data paint takes the drawn scale of the nearest
scope around it that holds its column; with none it is an error, since a
guide paints only by a field a mark around it is colored by. A ring of
chrome is around the chart's node, not under it, so `wrapRing` gives the
ring its content's statements and color scopes (`INTERNAL_dress`): a theme
on a chart restyles its axes and legends. Guides drawn straight into the
display list (the polar axes in `coord.tsx`, an `axisSpan`'s line, a
label's color) read a role with `node.roleColor(value)`.

`checkScaleKeys` accepts the keys `tone` and `textStyle` under any chart,
since the guides elaborated after it read them.

A theme draws no page: a chart's or a layer's `background` draws one
(`backgroundRing` in `axes/elaborate.tsx`), and `Tone("background")`
there is read in the node's own statements.

### Fonts

A font is read through the same walk. A `scales` entry's `font` is a
`Font.styles` table or a `Font.modular` rule (`families/font.ts`), and
`GoFishNode.font(font, style, what)` resolves a text's font: a literal
`{ size, family, weight, style }` is filled in field by field from the
node's default text style (`DEFAULT_STYLE` in `roles.ts`: `body` for a
text, `caption` for tick and legend labels, `label` for axis titles,
`dataLabel` for `.label()`, `fieldTitle` for the title of a field's legend and
`legendTitle` for the title of a legend block); a `TextStyle` value or a field's value is read
through `fontRangesAround(statements, names)`, the font ranges stated for
its unit, nearest first. `fontThrough` in `ast/font.ts` walks them: a run of
`Font.styles` tables is merged outer to inner, entry by entry and field by
field, so a nested table states only what it changes, and an `em` size is
measured from the merged `base` size. A value missing from the table is
drawn in `base`. A `Font.modular` gives only a size (`max(min, size ·
ratio^step)`, where the step is the number or the level's index) and stops
the run for size; the other fields come from the ranges outside it.
`completeFont` errors if no size or family is found. A text's literal font
holding an `em` is an error, since it is stated in no table.

The themes state the text styles in `em` of a 12 px base, chosen so a render
with no `scales` draws main's sizes: 10 px tick and legend labels, 11 px
axis titles, 11 px data labels in `source-sans-pro`, 12 px text. The titles of
legends stand out by weight: `fieldTitle` is 11 px and `legendTitle` 14 px, both at 600. The polar
axes in `coord.tsx` take their sizes from the same styles but draw no
family, as before. A data label has a style of its own, `dataLabel`, since
its family differs from the axis title's.

A field's value read through a font range is collected by the scale pass
like a paint (`scaledValues()`), so `checkScaleKeys` accepts a `font` entry
for the unit a `text({ font: "depth" })` reads.

### Literal hex passthrough

Fill values that are pre-computed hex strings (e.g. from `derive`) pass through the color map directly — if the value is not found in the map, the value itself is used as the color.

`_node.ts` is also the shared home for node-level layout protocols such as
`Placeable.localAnchor()`. That anchor API is unrelated to color scale
resolution; it is consumed later by placement solving, after the color pass has
already recorded the subtree's color encodings in the render session.

---

## Files

| File                      | Role                                                                                                                               |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- |
| `src/ast/colorSchemes.ts` | Types, constructors, `assignPaletteColor`, `assignGradientColor`, `createGradientScale`, scheme registry                           |
| `src/ast/_node.ts`        | `collectColorValues`, `resolveColorScale` two-pass dispatch (categorical map vs continuous scaleFn)                                |
| `src/color.ts`            | `resolveColorChannel` — shared categorical/continuous lookup + color ops for mark fills; the public `mix` (see above)              |
| `src/colorModes.ts`       | Registers the culori color modes (`culori/fn`) and exports the parse/convert/hex helpers, `blend`, and `apcaContrast` (colorjs.io) |
| `src/ast/shapes/rect.tsx` | Resolves fill/stroke via `resolveColorChannel`                                                                                     |
| `src/ast/scaleScopes.ts`  | `Scales` (one record per unit, `{ domain?, color? }`, and the kind keys `discrete` and `continuous`); `checkScalesShape`           |
| `src/lib.ts`              | Exports `palette`, `gradient`, `assignGradientColor`, `ColorConfig`, `PaletteScale`, `GradientScale`                               |

---

## Deferred

- **Named sub-scales** (`named({ groupA: Color.gradient(...), groupB: Color.gradient(...) })`) — apply different scales to different data groups; requires `colorGroup: keyof T` on marks and per-group domain resolution
- **`schemeColors(name): string[]`** — expose raw colors from a named scheme so users can subset or extend (e.g. `Color.palette(schemeColors("tableau10").slice(0, 5))`)
- **Redundant encoding** (`fill` + position driven by the same field)
- **Make HSL values data-driven in `fill`** — currently only hex/rgb literals pass through; HSL strings should also be recognized and passed through without scale lookup
- **Nested/hierarchical schemes** per discrete group
- **Multiple color scales** per layered chart
- **`x`/`y` scale params** on `chart()` — `type: "log" | "band"` (an explicit `domain: [min, max]` is the `scales` entry's `domain`)
