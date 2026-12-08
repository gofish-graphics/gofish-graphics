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
---

# GoFish Color Scales

## API

```ts
// Palette — discrete colors, cycles by index or maps by key
chart(data, { color: Color.palette("tableau10") });
chart(data, { color: Color.palette(["#e41a1c", "#377eb8", "#4daf4a"]) });
chart(data, { color: Color.palette({ Salmon: "#e15759" }) }); // unmapped → "#ccc"

// Gradient — continuous, interpolates in CIE Lab (D65) via culori
chart(data, { color: Color.gradient("blues") });
chart(data, { color: Color.gradient(["#f7fbff", "#6b0808"]) });
```

Combined with marks:

```ts
chart(seafood, { color: Color.palette("tableau10") })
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
- A gradient becomes a single **continuous color scale** — `createGradientScale(config, [min, max])` returns a reusable `(value) => string` (stops parsed once, `t = (value - min) / (max - min)` clamped to `[0, 1]`, each lookup computed afresh so a value's color never depends on earlier lookups; a `NaN` value gives `#cccccc`). This one `scaleFn` is the source of truth for the encoding: both the mark fills (`resolveColorChannel`) and the [colorbar legend](/internals/frontend/legends) read it, so a value and its swatch on the bar always agree. `min`/`max` span the full subtree domain.

### Named scheme registry (`colorSchemes.ts`)

| Name        | Type     |
| ----------- | -------- |
| `tableau10` | palette  |
| `viridis`   | gradient |
| `blues`     | gradient |
| `reds`      | gradient |

### Two-pass color resolution (`_node.ts` `resolveColorScale()`)

1. `collectColorValues()` walks subtree, collects unique fill values in encounter order. When every value was read from a column whose levels the chart's `schema` declares (`HasLevels`, from `Domain.discrete`, carried on the value as `DatumValueImpl.fieldType`), and those columns' levels are the same list, compared by value, the palette branch lists them in the levels' order instead, so the legend follows the declared order even when the first row lacks a level (see [Column types](/internals/core/underlying-space#column-types-the-chart-schema)). TODO(#984): a diverging palette driven by `HasMidpoint`.
2. Dispatch on `_tag`:
   - `"gradient"` → compute numeric min/max, build one continuous scale via `createGradientScale(config, [min, max])` and store it (with the domain) on `scaleContext.unit` as a `ContinuousColorScale`. First writer wins: the root resolves the full-subtree domain, and deeper re-entries are skipped (a `resolved` flag) so they can't shrink it. No per-value color map is enumerated for gradients.
   - `"palette"` → assign `assignPaletteColor(config, key, index)` per value into the `color` map (`CategoricalScale`)
3. Falls back to `color6` cycling when no `colorConfig` is set

A color value may be a pattern (`Pattern.lines({ color: "sex" })`, see
[Rendering: Pattern paints](/internals/core/rendering#pattern-paints)).
A node takes its `fill` and `stroke` as its `paints`, and one walk reads them
all: `forEachColorSeed()` hands the scale one paint of the node's own, its
first that is data (the fill before the stroke; a data stroke beside a data
fill is drawn as its value says), and each pattern's background when that is
data, and
`forEachColorChild()` hands the walk each child and the unit of each of the
node's `patterns`, so the unit's own colors join the scale like any mark's. A
node with no pattern allocates nothing for this. The same walk gathers the
patterns and the applied `colorConfig`s into `PaintsFound` for
`layoutPatterns`. Under a node that resolved its subtree with the scale's own
config, the walk only gathers (`covered`). A palette may also hold patterns
(`Color.palette([Pattern.lines, Pattern.dots])`): `assignPaletteColor` returns
the pattern as the key's paint, and the `color` map holds it (`PalettePaint`).
A node's `color`, the one color that stands for it for a `ref` and for a
connector's default paint, is not read from its paints: each mark declares
it, as a color and never a pattern (`colorOf` in `paint.ts`). A shape
declares its data fill, else its stroke (`shapeColor`); a text its fill; a
tween its data fill. A mark whose declared paint is a pattern has no color,
so a line over it falls back to black. A tooltip's swatch does not read it:
it takes the drawn item's stroke (`interaction/tooltipFocus.ts`).
The pattern built from it lives in the scale's own `patterns` map, which
`layoutPatterns` fills from the palette's entries, right after the walk, and
`resolvePaint` reads. Its unit is built with no rows, so a field
name inside a palette pattern does not read a field; that needs a scale per
field (#1324).

The scale also records which data fields it maps, not only which values: every
branch reads the field off each colored node's color value (`getValueField`)
into `unit.fields` (a set, since one scale can be shared by several layers).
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
| `src/ast/marks/chart.ts`  | `ChartOptions.color?: ColorConfig`; passes `colorConfig` to render                                                                 |
| `src/lib.ts`              | Exports `palette`, `gradient`, `assignGradientColor`, `ColorConfig`, `PaletteScale`, `GradientScale`                               |

---

## Deferred

- **Named sub-scales** (`named({ groupA: Color.gradient(...), groupB: Color.gradient(...) })`) — apply different scales to different data groups; requires `colorGroup: keyof T` on marks and per-group domain resolution
- **`schemeColors(name): string[]`** — expose raw colors from a named scheme so users can subset or extend (e.g. `Color.palette(schemeColors("tableau10").slice(0, 5))`)
- **Diverging scales** with `mid` domain pinning (3-stop gradient with pinned midpoint)
- **Redundant encoding** (`fill` + position driven by the same field)
- **Make HSL values data-driven in `fill`** — currently only hex/rgb literals pass through; HSL strings should also be recognized and passed through without scale lookup
- **Nested/hierarchical schemes** per discrete group
- **Multiple color scales** per layered chart
- **`x`/`y` scale params** on `chart()` — `type: "log" | "band"`, explicit `domain: [min, max]` for cross-chart comparisons (currently always linear, always inferred)
