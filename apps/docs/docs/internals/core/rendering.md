---
title: Rendering
section: Layout & Rendering
order: 70
group: Rendering
status: stable
covers:
  - packages/gofish-graphics/src/ast/gofish.tsx
  - packages/gofish-graphics/src/ast/choice/choice.ts
  - packages/gofish-graphics/src/ast/choice/chosenLabel.ts
  - packages/gofish-graphics/src/ast/choice/cost.ts
  - packages/gofish-graphics/src/ast/choice/finishedCost.ts
  - packages/gofish-graphics/src/ast/choice/firstFit.ts
  - packages/gofish-graphics/src/ast/choice/line.ts
  - packages/gofish-graphics/src/ast/choice/score.ts
  - packages/gofish-graphics/src/ast/choice/settle.ts
  - packages/gofish-graphics/src/ast/choice/solver.ts
  - packages/gofish-graphics/src/ast/choice/wrap.ts
  - packages/gofish-graphics/src/ast/displayList/lower.ts
  - packages/gofish-graphics/src/ast/displayList/paintSVG.tsx
  - packages/gofish-graphics/src/ast/displayList/toDisplayList.ts
  - packages/gofish-graphics/src/ast/displayList/lowerHelpers.ts
  - packages/gofish-ir/src/display-list/schema.ts
  - packages/gofish-ir/src/display-list/render.ts
  - packages/gofish-ir/src/display-list/composite.ts
  - packages/gofish-ir/src/display-list/pattern.ts
  - packages/gofish-ir/src/display-list/defs.ts
  - packages/gofish-graphics/src/ast/paint.ts
  - packages/gofish-graphics/src/ast/patternUnits.ts
---

# Rendering

Once [layout](/internals/layout/passes) has solved every node's box, the chart still
has to become pixels. GoFish does this in **two passes**:

1. **Lower** — walk the laid-out, baked scenegraph and emit a flat **display list**:
   an ordered array of positioned primitives (rects, ellipses, paths, text, …) in
   final, absolute, y-down pixels. This is the _render IR_ (intermediate
   representation) — geometry and resolved style, with every transform already
   folded in.
2. **Paint** — hand the display list to a single backend that turns each primitive
   into output. Today there are two backends, both consuming the _same_ list:
   `paintSVG` (live SolidJS JSX) and `displayListToSVG` (a pure markup string, in
   the `gofish-ir` package).

There is no per-shape SVG emission anywhere in between. A shape does not know what a
`<rect>` element looks like; it knows only how to describe _itself_ as a display-list
item. That separation — every primitive lowers to a backend-agnostic IR, one backend
paints — is the whole architecture of this pass.

> **History.** GoFish used to render in a single pass: each node had a `render()`
> method that emitted SVG JSX directly (`INTERNAL_render` walked the tree, the root
> wrapped everything in a `<g transform="scale(1,-1) …">` to flip the y-axis), and
> there was no IR. That path has been **deleted**. `render`/`INTERNAL_render`/
> `_render`/`_renderLabel` are gone; the extension point each shape implements is now
> `lower`, and there is no y-flip at all: layout is already in y-down pixels (see
> `toPixel`, below). The case for the IR is
> [A Core IR and a Display List](/internals/design/core-ir).

## The coordinate fold: `toPixel`

Layout produces a tree of boxes in **final y-down pixels**: SVG-native, top-left
origin. There is no mirror anywhere between layout and paint. The lower pass maps
each box's coordinates to canvas pixels through `toPixel`, installed on the render
session (`RenderSession.toPixel` in `_node.ts`) before the baked entries lower.
Layout already placed the graphic on the canvas, chrome included (the render's
`w`/`h` is the whole graphic, #493), so the map is the identity:

```ts
// displayList/lower.ts: the root's map, unless a caller passes one
export const lowerToDisplayList = (root, toPixel: ToPixel = (p) => p) => …
```

So a continuous y axis growing upward is not something paint does. Layout places it
that way. Every node's y axis has a **direction**, `yDirection(node)` in
`ast/axisDirection.ts` (resolved once per node into `GoFishNode.yFrame`): `+1` when its order runs with the pixels (an ordinal y, so the
first item is at the top) and `-1` when it runs against them (a continuous y, which
grows upward from its origin). A node with no y axis takes its parent's direction,
and the canvas is `+1`. x is always `+1`. The direction is
read off the node's own resolved underlying space and is local: an ordinal spread
inside a bar chart reads top-down inside. Operators reason in their node's axis order
and the one reflection `pixel = direction · order` is applied where geometry crosses
a node boundary (see [Layout & Render Passes](/internals/layout/passes#axis-direction)).
A `coord` declares its own handedness: its transform is math-handed, so its interior
has direction `-1`, and the coord (a pixel box, `+1`) reflects y where the interior
meets the canvas (see
[Flattening the Scenegraph](/internals/layout/coord-flattening)).

**Root placement.** The canvas is a frame `[0, final]` on each axis, and the root's
axis order starts at the frame's start edge: the top for a y that reads top-down, the
bottom for a continuous y. A given dimension is a fixed slot, and the root's box
sits at its top-left (#1032): the root's axis order starts at the start edge of the
root's own frame, which is the slot when the root scope solves σ against it, or the
root's own box when it has a size of its own (a chart's literal `w`/`h`). In that
frame the root is seated by `seatInScope` (a free root's baseline at the
scope's `originPx`, `descent·σ` from the start edge, #773; a pinned root's at 0, its
map carrying `originPx`; and in a scope with no data 0, its box at the start edge). A shrink-to-fit dimension
pins the root's start edge to the frame's start, which already includes any descent,
so adding it would count it twice (#574). See
[Underlying Space](/internals/core/underlying-space).

**Chrome is ordinary content.** Axes, axis titles, the legend column (its
length entries, swatches or colorbar) are elaborated as ordinary y-down shapes, in rings around the node that
owns them: the root, for titles and the legend, and a chart or layer that
owns a scale (`scales`), for that scale's axis and, for a color scale, its
own legend beside itself. Their seating constraints run in
the ring's axis order like any other constraint, and the sides are chosen with the
same `axisDirection` (a title follows its axis line; the legend tops out with the
content: the `end` of a y that grows upward, the `start` of one that reads top-down).
Nothing inside them is mirrored, so legend rows read top to bottom with no `reverse`
and the y title is simply rotated `-90°`.

> **Caveat (count-as-magnitude).** A unit visualization that encodes a quantity as a
> _count of ordinal units_ (a unit column chart: `spread`-ing one dot per row) has no
> continuous y, so its spread reads top-down. Such stories are authored for that
> directly (a `reverse` spread, bottom-aligned stacks). The planned fix models a unit
> count as a `stack` with an `inset`, at which point the direction rule grows it upward
> for free.

> **Historical note.** Before #143 the world was y-up everywhere (a global
> `scale(1,-1)`). #143 made free space y-down behind a root switch, and #629 made the
> mirror per subtree: each draw entry carried a `FlipScope` band it was mirrored
> about at paint, with chrome compensations around it. #681 replaced all of that with
> the axis direction above, resolved at layout.

`toPixel` is a translate, so a straight path stays straight: a shape with a curved
path maps each of its control points through `toPixel` and re-serializes
(`pathToPixelSVG` in `lowerHelpers.ts`), with no resampling. `toPixel` never
resamples. A coordinate transform does: a closed ring of layout points (a
`polygon`, a `region`, or a `rect` that bends on both axes) is lowered by `ringItem`
(`lowerHelpers.ts`), which draws the ring straight under a linear coordinate space
and, under any other, maps it through the space with adaptive resampling
(`transformPath(..., { resample: true })`), so a straight edge in data space draws as
the curve the space makes of it. Only then does it go through `toPixel`. Where the
ring covers a whole cycle of a coordinate, `ringItem` draws it without the edges at the
cycle's two ends (see [Coordinate flattening](/internals/layout/coord-flattening)).
A rectangle's corner radii follow SVG's rule, in one helper (`cornerRadii` in
`lowerHelpers.ts`) that `rect` and `enclose`'s box both use: one of `rx` and `ry`
given is both, and neither is the shape's own default (0 for `rect`, 2 for the box).

A text, an image or a label is not bent by a coordinate transform. It is placed:
its box's center goes through the transform, and every point it draws moves by
that same shift (`placedShift` in `lowerHelpers.ts`), so it keeps its size and
stays upright, as a rect with no embedded axis does. A `layer({ box: true })` is
placed the same way, and its parts are drawn inside it in pixels. The point that
goes through the transform is the one its position names: its start on an axis
where it has `x` or `y`, and its center on an axis where it has neither, so a
box at `y` is placed by its bottom center. A label also reads the page
direction an axis of the space takes at a point (`pageDirection`), the image of a
short step along it, so its pixel gap goes the way "out" goes on the page, and it
clears what its mark drew there (see [Labels](/internals/frontend/labels)).

## The lower pass

The driver is `lowerToDisplayList(root)` (`displayList/lower.ts`):

```ts
export const lowerToDisplayList = (root) =>
  bake(root).flatMap((d) => d.node.INTERNAL_lower(undefined, d.transform));
```

`bake(root)` ([Flattening the Scenegraph](/internals/layout/coord-flattening))
flattens the resolved tree into a globally z-ordered list of `{ node, transform }`
entries, each carrying its absolute composed transform. Each entry then lowers itself
via `INTERNAL_lower`, which:

- looks up the node's `_lower` method (its per-primitive lowering — the extension
  point), and the session `toPixel`;
- calls `_lower({ intrinsicDims, transform, renderData, coordinateTransform, toPixel },
children, node)`, which returns that node's `DisplayItem[]` fragment;
- records that fragment on the render session (`drawn`, which the driver resets each
  lowering), so a node that lowers later can read what an earlier one drew: a label
  under a coordinate transform is placed against its mark's drawing.

`.label(...)` contributes nothing special here. It used to lower a raw `TextItem`
alongside the labeled mark's own fragment (`lowerLabelItems`); a label is now
**elaborated** into a real `Text` node + constraints before layout even runs
(`src/ast/labels/elaborate.tsx`, the same technique `elaborateChrome` uses for tick
labels), so by the time `bake`/`INTERNAL_lower` see the tree, a label is just an
ordinary sibling shape with its own `_lower` fragment.
A tooltip's box is lowered the same way, after the labels
(`src/ast/tooltip/tooltip.ts`): by the time the tree is lowered, it is an
`enclose` of texts on the render root, painted last, with a circle on the
point of a line's focused row.

The display list is the **concatenation of every node's fragment**. A node with no
`_lower` draws only its children, which `bake` lowers directly, so it reaches
`INTERNAL_lower` only when it has none: then it draws nothing (an operator over a
group with no rows, such as an empty cell's `pack` or `tile`). A node with
children and no `_lower` throws: the migration is complete, so every shipping shape
and every bake boundary supplies one.

A shape's `_lower` switches on the per-axis **`embedded`** flag to decide
point (0 embedded axes — drawn at pixel size at the transformed center) /
line (1 — the embedded axis sweeps through the transform into an arc) /
area (2 — both axes sweep: a rect's corners into a wedge, an ellipse's
outline into a bent oval). That flag is authored before layout by
the `resolveEmbedding` pass (wired into the pipeline in `gofish.tsx`; see
[Layout & Render Passes](/internals/layout/passes) and
[Underlying Space](/internals/core/underlying-space)): a value-sized dim embeds
only when it is the same quantity as the position it sits at, so a size of a
foreign quantity (a scatter bubble's area) stays a flat point even under a coord.

### Boundaries re-walk their own subtree

`INTERNAL_lower` does **not** pre-recurse children the way the old `INTERNAL_render`
did. A node that reaches `INTERNAL_lower` is either a **leaf** (a bare shape) or a
**bake boundary** — `coord`, `box`, `connect`, `arrow`, `enclose`, and the
Porter-Duff compositors/mask. A boundary carries its own absolute transform and must
re-walk its subtree so its descendants land in absolute coordinates _before_
`toPixel`. Pre-recursed, parent-relative child items would be mispositioned. This is
the same boundary-recursive structure the bake itself has: each boundary flattens
within its own scope, emits its warped primitives, and is treated as a unit by its
parent.

How the re-walk lands descendants in absolute coordinates splits by boundary kind
(#39 stage 6d):

- A **pure translate-only container** (`box`/`frame`, `offset`, `enclose`) flattens
  its subtree with `bakeChildren` (`bake.ts`) — the same z-ordered flatten the root
  bake uses, seeded at the container's own absolute translate — and lowers each
  returned entry at its baked absolute transform (`INTERNAL_lower(coord, d.transform)`).
  There is no per-container `toPixel` closure: the translate is baked into each
  descendant's coordinates, not composed onto the session map. A non-identity `scale`
  is the one part a flat list can't fold, so it stays a `group` wrapper around the
  flattened items.
- A **space remapper** (`coord`) genuinely warps its content, so it keeps a
  `contentToPixel` map: it bakes its children the way the root does
  (`bakeChildren`), stopping at each bake boundary under it, and maps each
  entry through its coordinate transform then its own translate. A `coord` is the
  archetype: it lowers its whole subtree into resolved `path`/`rect`/`ellipse` items
  whose coordinates are already warped (a petal becomes a `path`, a polar bar a warped
  `path`), so the backend never sees the polar mapping — just absolute pixel paths.
- A **self-drawer** (`connect`, `arrow`) reads its own baked absolute translate
  (`displayTranslate`) to place the geometry it draws from its children's anchors.

Whatever its kind, a boundary that paints its children in turn (`coord`, `box`,
`enclose`, `offset`, `arrow`) takes their order from `orderChildrenForPaint`, the same
rule the bake uses, so a z constraint that parts inside a boundary takes effect there.
A compositor lowers each of its operands as a subtree (`lowerSubtree`, over
`bakeSubtree` in `bake.ts`, the one-child walk `bakeChildren` runs per child), so an
operand that only places its children, a `pack` or a `tile`, lowers its leaves.
It paints one result from its operands, so it has no
order to take: it calls `assertNoPaintOrder`, which throws if a z constraint parts at
it (see [How a layer orders its children](/internals/layout/coord-flattening#how-a-layer-orders-its-children)).

## The display list IR

The IR type lives in `gofish-ir` (`packages/gofish-ir/src/display-list/schema.ts`) so
it can travel across the Python↔JS boundary and be consumed without a GoFish runtime.
A `DisplayListDocument` is:

```ts
{
  irVersion: 0,
  ir: "gofish-display-list",
  viewport: { w, h },   // the size this list was solved at
  items: DisplayItem[],
}
```

The item kinds are `rect`, `ellipse`, `path`, `text`, `image`, `group` and
`composite`. The first five are leaf primitives in absolute pixels with resolved
`style` (fill/stroke/opacity/…, already mapped through the color scales; a
label's halo sets `paintOrder: "stroke"` and `strokeLinejoin: "round"`, which
both backends write as SVG attributes; a tooltip's box and marker set
`pointerEvents: "none"`, written as `pointer-events`, so it is no pointer
target). Any item may carry a `title`, a mark's `.tooltip()` text, which a
static drawing writes as the item's SVG `<title>` child (a composite's, as the
first child of its group), made in the SVG namespace, since a browser shows
no HTML `<title>` inside an svg; a live chart, which draws its tooltip as
marks, writes none. The last two carry structure the
flat-absolute fold cannot express on its own:

- **`group`** — an affine transform group, for the rare `box`/`frame` `scale` a flat
  list can't fold away, and the group a node with an `effect` option draws its whole
  drawing in (`drawEffect.ts`). Its `filter` is an SVG filter,
  `{ region, primitives }`: a chain of filter primitives (`feGaussianBlur`,
  `feTurbulence`, ...) as `{ tag, attrs, children }`, and the region they run over,
  in page pixels. Every `Effect` member lowers to one: a list of effects is one
  chain, each effect reading the result of the one before it (the first reads
  `SourceGraphic`) and naming its own results after its place in the list, so no
  two share a name. `Effect.grayscale` is an `feColorMatrix` with the Filter Effects spec's matrix, not
  CSS `grayscale()`, which WebKit ignores on SVG (#1330). The region is the node's
  box on the page (`pageBoxOf` in `_node.ts`: `intrinsicDims` placed by its
  transform, bounded through its space's coordinate transform, then `toPixel`;
  `INTERNAL_lower` computes it at most once, on first read, and hands the same
  box to the node's `lower` as `pageBox`) grown by the outlines drawn past it (the
  most `strokeOverhang` of the node and the nodes under it, `outlineReach`), a
  declared slack of 4 pixels for other ink past the box (antialiasing, a glyph's
  overhang, a miter tip; a shortcut until the region is the drawn bounds, #1437),
  and the
  pixels its effects reach past it (`NodeFilter.pad`: a shadow's offset and blur, a
  wobble's amount), in `userSpaceOnUse`, so a flat line
  keeps a region and a whole figure's region follows its own box (`filterOver`,
  `GoFishNode.filtered`). Both backends collect the distinct SVG filters of a render
  (`documentDefs` in `defs.ts`, one walk with `walkItems` in `schema.ts` that
  gathers the pattern defs too, allocating nothing per item) and write one
  `<filter>` def each, with
  `filterAttributes` and `filterMarkup` (the Solid backend sets the markup as the
  def's `innerHTML`, which keeps the primitives out of its templates).
  Each id is the render's own, so two visualizations on one page do not share one:
  the Solid backend draws it from a page-wide counter (`paintDocument` in
  `paintSVG.tsx`) and passes the render's defs down the painting, so a live
  attribute evaluated later still reads its own render's ids; the string backend
  (`displayListToSVG`) puts a hash of the document in front of every id, so the
  same document is always written the same. It passes its defs and its id
  counter down the writing, and hashes the document only when it names a first
  def, so a document with none is never hashed. Both number composites,
  filters and patterns in one count. Both backends take the group's `filter` attribute from
  `filterAttribute` (`filter.ts`): `url(#id)` of the def. The
  filter runs after layout, so an effect never moves a box. An effect covers
  the drawing of the node it is set on. A chart's labels are drawn in a
  tier of their own inside the chart, so the effect of a mark, or of a layer
  inside the chart, does not filter them, and a layer around a whole chart
  filters everything in it, labels included.
  A `chart`'s `effect` covers the chart with its chrome: the axes pass moves
  it onto the outermost chrome ring (`wrapPreservingIdentity`'s
  `carryEffect`, in `axes/elaborate.tsx`), and the label tier, which sits
  inside the chart, is filtered with it. A tooltip is an overlay over the
  render root and is never filtered. A
  filtered node is a bake boundary (`GoFishNode.isBakeBoundary()`): a filtered `layer`
  lowers its own subtree, so the filter sees it as one picture, and a filtered
  node with no lowering of its own (a `spread` a `createMark` returns) lowers its
  children where it put them. A lent drawing (`INTERNAL_lendDrawing`, the copy a
  `time.transition()` moves) is filtered the same way.
- **`composite`** — a region composite (#1267): one of the five set operations
  over its `operands`, named by its `operator`, the public operator's name
  (`union`, `intersect`, `subtract`, `exclude` or `atop`).
  Each operand is `{ paint, shape? }`, from one lowering of the child: `shape`
  is what it covers, and `paint` is what it draws, the same items without the
  ones hidden nodes drew (empty for a hidden child). `shape` is omitted when it
  equals `paint`. Its region is its alpha as drawn: alpha is shape, and
  `.hidden()` drops the paint but keeps the shape. Under a compositor (a node
  of a type in `COMPOSITE_TYPES`, `bake.ts`), a hidden node lowers as it would
  draw (`GoFishNode.visibility()` is `"shape"`), and its items are recorded in
  a side table (`displayList/shapeOnly.ts`) that `paintOf` reads. `paintOf`
  returns the operand's items themselves when none was recorded, and copies
  them only from the first that was. A blank never paints (`_neverPaints`),
  which is its own: its label shows unless the blank is `.hidden()`. The walk up stops at the nearest compositor, so a
  hidden composite still gives its region to a composite that reads it.
  Elsewhere a hidden node draws nothing, and the bake stops at it, so its
  subtree makes no draw entries at all. A `fill` sub-list is the result's own
  paint, a box in the composite's `fill`, drawn through the result's region
  instead of the operands' paint: then every operand gives shape only, so its
  `paint` is empty and its items are its `shape`. Items are in absolute pixels,
  like every other item.

  `compositeLayers(operator, n, filled)` (`composite.ts`) is the one layer plan
  both SVG backends draw: each layer draws an operand's paint (or the fill),
  under a list of masks, each the alpha of some operands' shapes or its inverse,
  and says whether it blends. `union` draws each operand over the last;
  `intersect` draws each operand masked by every other's alpha; `subtract`
  draws the first masked by every other's inverse; `exclude` draws each of its
  two masked by the other's inverse; `atop` draws the first, then each later
  one masked by the first's alpha. With a fill, `union` and `intersect` draw
  the fill through the operands' alpha instead. Only `union`, `intersect` and
  `atop` blend, by the item's
  `blendMode` as CSS `mix-blend-mode`, in an `isolate`d group so a blend mixes
  the layers only.

  The SVG backends draw it with plain SVG masks, not an `<feImage>` filter
  graph: `<feImage>` referencing live SVG content has three independent browser
  pathologies (Chrome's GPU raster path clips it at fractional page zoom, issue
  #795; WebKit misaligns its content bbox; WebKit can rasterize before a
  data-URI `<image>` inside it decodes and never invalidate). Both write out
  one `compositePlan(item, uid)` (`composite.ts`), ids and all: the defs, each
  group of items written once; the masks, each distinct one once; and the
  layers, each a `<use>` of a def in its masks and blend. The plan drops a
  layer that would draw an operand with no paint, and writes a def only where
  a layer or a mask uses it, so a hidden operand's shape is written only for
  the masks that read it. A Canvas/WebGPU backend would map the plan to its
  own blend state instead.

  The composite is the hit target: its group carries its `data-gf-id`, as every
  item does, and the defs are painted with no ids, since a pointer over a
  `<use>` targets the `<use>`. A painted result carries its node's `datum`, so
  the pointer reads it; the runtime takes boxes from the operands' paint, which
  a painted result's operands have none of.

  A painted `intersect` of two operands that both trace their outlines in opaque
  paint, one of them convex, lowers to one exact `path` instead
  (`coversItsOutline`, `exactResult` in `porterDuff.tsx`).

A `composite` may carry `style.opacity` (`intersect`'s `opacity` with no
paint), which both SVG backends put on the composite's outer group, so the
composited result fades as a whole.

Each item also carries optional **provenance** — `datum` (the source row(s) the
primitive was elaborated from, the hit-testing / accessibility target) and `role`
(`"node"` for a data-bearing mark, `"overlay"` for chrome such as a label, axis, or
glyph detail). `role` is a **projection of `datum`-presence**: a `lower` body
derives it via `roleFor(node.datum)` (`lowerHelpers.ts`) — `"node"` exactly when the
item carries a datum (even an empty one, a group a filter emptied), `"overlay"`
otherwise (a mark resolved at a root has no rows, `NO_ROWS`, so it has no datum) —
so the two fields can never disagree
and a host can split data from chrome on `role` alone. (Generated chrome carries no
datum, so axes/legends/value-labels classify as `"overlay"` automatically; before
this projection they were hard-coded `"node"` and mis-classified as data.) What is
_gone_ versus the frontend IR or the live tree: no operators,
no constraints, no underlying-space tags, no channels — the solve consumed all of
them. What survives is geometry + resolved style + provenance.

A display list is **viewport-baked**: layout is size-dependent, so the list is valid
only at its `{ w, h }`. A resize requires re-running the spec and re-emitting — it is
a per-frame artifact, not a cached document.

## The paint pass

A backend is a function from one `DisplayItem` to one unit of output. The two that
ship today are structurally identical — a `switch` on `item.kind` — and a cross-check
test keeps them in lockstep, since they must agree pixel-for-pixel:

- **`paintSVG`** (`displayList/paintSVG.tsx`) emits **SolidJS JSX**. This is the live
  path: it keeps SolidJS reactivity and can interleave a user's `defs: JSX.Element[]`.
- **`displayListToSVG`** (`gofish-ir/src/display-list/render.ts`) emits a **pure SVG
  string** with no DOM and no GoFish-runtime dependency. It is usable headlessly and
  is the worked example of how a foreign host (or a future Canvas/WebGPU backend)
  consumes the format — a Canvas backend would walk the same `items` issuing
  `fillRect`/`arc`/`Path2D` calls instead of emitting tags.

Because items are already in final absolute pixels, painting is verbatim: a `rect`
item becomes `<rect x y width height …/>`, an `ellipse` becomes `<ellipse cx cy …/>`,
and so on. The only painter-side cleverness is reconstructing the `composite`
mask-and-blend-mode graphs and assigning their deterministic def ids.

### Pattern paints

A style's `fill` or `stroke` is a `Paint`: a color string, or a `PatternPaint`
(`display-list/schema.ts`). A `PatternPaint` carries its tile size `w` × `h`, an
`angle` (counterclockwise on the screen), an `origin` in page pixels, an
optional `background`, and its `unit`: the display items of one copy of the
picture, in the tile's own pixels. A patterned bar is still one `rect` item; only
its paint differs.

Both painters turn each distinct `PatternPaint` into one `<pattern>` def with
`patternUnits="userSpaceOnUse"` and write `url(#…)` on the shape
(`display-list/pattern.ts`: `patternAttributes`, `patternContent`, and
`paintAttribute` for the `fill` or `stroke` value, keyed by `patternKey` so
equal paints share one def, gathered with the filters by `documentDefs`). The
unit's items are painted inside the def by the same item painter, so a unit can
hold any primitive.

The paint is built before lowering. A node takes its `fill` and `stroke` as
its `paints`, and the patterns among them are its `patterns`. The color pass,
which runs once per render before `layout()`, binds the data paints of each
pattern's unit in the scope of the node the pattern paints, and returns every
pattern the tree paints with and every color scale it made (`PaintsFound`).
`layout()` runs `layoutPatterns` (`ast/patternUnits.ts`) once, right after
`fitColorDomains`, so a pattern drawn in a gradient has its domain. It builds
each pattern a scale maps a value to (a palette of patterns), from the values
the scale maps, with no rows, into that scale's `patterns` map, kept apart from
its `color` map. Then each gathered pattern has its unit laid out by `layout()`
itself in a session of its own (the unit's nodes hold their bindings from the
color pass), and lowered with
`lowerToDisplayList`. Every mark lays out its own unit; marks whose tiles come
out equal share one def through `patternKey`. So the legend of each scope,
whose pattern swatches are sized from the tiles and filled with the built
patterns anchored to each swatch's box, and every lowering find them built.
`tileOf` (`ast/paint.ts`) cuts the tile from the
unit's ink (`inkOf`, a `BoundingBox` from `util/bbox.ts`), half of each stroke
included by the rule a mark's outline follows (`outlinePaint`), plus the
pattern's spacing, and shifts it so the ink starts on a whole pixel. Text in a
unit is an error until the display list measures text (#1437), and so is a unit
whose ink is not finite, because a position or size in it is not a finite
number. A shape's `lower` then calls `resolvePaint` with the box it draws on
the page: the `pageBox` its `lower` is given, or, for a shape drawn in by an
`inset`, that box through `toPageBox`. It returns the color, or the tile with
its origin (a palette's pattern through the `patterns` map of the scale the
value is bound to): `[0, 0]`
for `anchor: "page"`, the corner of the box the shape draws for
`anchor: "box"`. Under a coordinate transform that corner is the corner of the
box's bounds on the page, so for a wedge or a band it is the corner of the
bounding box of the whole shape, not a corner of the warped shape. Since
`origin` and `angle` are page pixels, a coordinate transform bends the shape and
leaves the pattern straight. A tween does not interpolate a pattern, as it does not
interpolate a color: the moving mark wears the paint of the keyframe nearest
the playhead (`sampleRun` in `graphicalOperators/tween.tsx`).

## How the live `render()` wires it together

The orchestrator `render()` in `gofish.tsx` is now small. `layout()` has already
fitted the graphic, chrome included, to the render's size and placed it on the
canvas, so `render()` reserves no margins: it lowers the tree through the identity
`toPixel` and paints the list into an `<svg>` of the layout's size:

```ts
const paintBaked = () => paintDocument(lowerToDisplayList(child)); // identity toPixel
return (
  <svg width={…} height={…} xmlns="http://www.w3.org/2000/svg">
    <Show when={defs}><defs>{defs}</defs></Show>
    {paintBaked()}
  </svg>
);
```

The SVG-export terminals (`toSVG`/`toSVGElement`/`save`) run the same lower→paint
pipeline against a throwaway container and serialize the result.

The real `paintBaked` brackets each half with the perf instrumentation
(`src/ast/perf.ts`): it times `lowerToDisplayList(child)`
under the `lower` label, records the emitted `items.length` as the `displayItems`
count, then times `paintDocument(items, interactive)` under `paint`.
Like the layout-pass hooks, this is zero-cost when instrumentation is off and
dead-code-eliminated from the published build — see
[Measuring the passes](/internals/layout/passes#measuring-the-passes).

### The interaction hooks in paint

The [reactive layer](/internals/frontend/reactivity) threads an optional
`InteractionRuntime` through `render()`. When it is present (a chart read a
signal during resolve), three things change; when it is absent — the common case
— paint is **byte-identical** to a non-interactive build.

- **`data-gf-id`.** `paintSVG` takes an optional `PaintContext` whose _only_ job
  is to emit each item's `id` as a `data-gf-id` attribute for pointer hit-testing.
  It is stamped only when a runtime is active, so the static path never emits it.
- **Live slots.** A `live()` channel bakes a datum-bound thunk into a
  `WeakMap` side table keyed by the display item (`liveSlots.ts`) at lower time —
  outside the item, so the display list stays pure serializable data. In paint,
  `paintSVG` looks the item up and, if a slot exists, _calls the thunk in JSX
  attribute position_ (`fill={live.fill()}`), so Solid tracks the signal reads and
  patches only that attribute — no re-lower, no re-layout. A `"text"` slot
  overrides text content while the box keeps its measured size, and a slot named
  after one of the item's own geometry fields (`x`, `y`, `w`, `h`, `cx`, `cy`,
  `rx`, `ry`, `d`, a group's `transform`) overrides that field, which is how a
  mark moves without being laid out again — see [Reactivity](/internals/frontend/reactivity). What the
  item carries statically is what serialization and hit-testing see.
- **Frame publication.** Before painting, `render()` publishes the lowered
  `items`, the root `posScales` (data → layout pixels, read off the placed root
  in its axis direction), and `toPixel` to the runtime as an
  `InteractionFrame`, so hit-testing and data↔px conversions see the current
  frame. `gofish()` stashes the chart's state on the container
  (`__gofishState`: the current Solid root's dispose and the runtime). There
  is one state object per chart, not per paint. A re-render of the same chart
  (the interaction scheduler re-renders into the same container on every spec
  change, with the same runtime) disposes the previous reactive root and swaps
  the new one into that same object. When a different chart takes the
  container over, the old chart is torn down entirely: its root and its
  runtime, which detaches its listeners and drops it from every input it read.
- **The `View` handle.** `gofish()` returns a `View` for the chart it mounted:
  `{ container, warnings, diagnostics, unmount() }`. `warnings` reads the chart state's
  latest layout warnings, which each layout replaces (see
  [Layout warnings](/internals/layout/passes#layout-warnings)); the state
  also keeps the warnings it has printed, so a re-render prints none twice.
  `diagnostics` reads the latest layout's notes from the checks that read the
  data's merges (`RenderSession.diagnostics`, see [Underlying
  Space](/internals/core/underlying-space)), which are never printed. Every public `render` returns one, synchronously
  for a node and as a `Promise<View>` wherever a resolve comes first (a chart
  builder, a mark or combinator surface, a component thunk; `gofish()` reifies
  a function child, thunk or mark, through `resolveMarkResult`, which calls it
  with `NO_ROWS`). The thunk resolves into a root registry of its own, built
  with the render's registrar (`new LayerContext(undefined, registrar)`), so
  the inputs it reads register with this chart and no other (see
  [Reactivity](/internals/frontend/reactivity)). That same build is the root's
  `rebuild`, so a rebuild resolves with the same registrar. `unmount()` runs
  the full teardown, `disposeChart(container)`, but only while the container's
  state is still the object the view was made with. That identity check is
  what makes `unmount()` idempotent (the first call clears the state) and
  keeps an old view from tearing down a newer chart in the same container,
  while staying valid across the chart's own re-renders. A re-render that was
  still resolving when its chart was unmounted checks `runtime.isDisposed()`
  and does not mount. `disposeChart` stays internal. Besides `unmount`, its
  one caller is the story harness, which renders stories that hand back only
  their DOM, so before each story it walks the page and disposes every chart
  it finds, then removes what the previous story left. It finds charts by
  their `__gofishState` rather than through a registry in the engine, because
  in the prod bench the stories run the `dist-bench` bundle while the harness
  imports engine source, and the two share no module state. An input the
  chart read, such as a looping `timer()`, is not owned by the chart, but it
  only ticks while something reads it (see the timer section of
  [Reactivity](/internals/frontend/reactivity)), so a timer whose last reader
  was the unmounted chart stops.

The mechanism is: `data-gf-id` is the hit-test hook; the side table + JSX
attribute calls are the paint reactivity; the runtime carries neither — it owns
scheduling, event dispatch, and hit-testing only.

## Choices

Every render path reaches layout through `runLayout`, and a spec without
choices is laid out once (`layoutOnce`). A choice is a `firstFit([a, b, c])`
value or a `bestFit([a, b, c])` value (`choice/choice.ts`), a place between two parts of a
`wrap`, or the category row nearest the plot on an axis
whose `label.angle` is `"auto"`. A spec with choices stands for the ordered
list of straightline specs, the specs with each choice replaced by one of its
alternatives. One
value is one choice wherever it appears, and with several choices
the one written later gives way first: `[a, b]` then `[x, y]` is tried as ax,
ay, bx, by.

**Decisions.** Each call to `firstFit` or `bestFit` is one decision, and the
`Straightline` files it under a key (`Straightline.take`). The key of a value in
the spec is the value; `by` adds the group of the mark's rows; and a choice that
a function of the rows returned has a new key for each call. The solver knows a
decision across builds by an id made of its place: how many decisions were met
before it in the same alternative of the same choice. So a decision keeps its
identity when a rebuild calls the function again and gets a new value.

**The engine.** `search(start, run, reading)` runs one straightline
spec at a time, from the one the tree in hand was built as, as a `Straightline`: the alternatives taken by the choices met so
far, in the order they were met. A build or a layout meets a choice and asks
the `Straightline` for its alternative (`pick`), the first one unless the
current spec names another. After a run, the search advances the last choice met
that has alternatives left and forgets every choice met after it, so a choice
met only under one alternative of another is tried only there. A run whose
`Straightline` met no choice is the only one, and it is not scored. At most
`MAX_TRIES` (64) specs are laid out for the decisions of one solve, and none of
them twice: past that the render warns and draws the best of all that were laid
out, the earlier on a tie. The limit is a count and not a time, so a spec draws
the same on every machine.

**Solves beside each other.** A chart or a layer that states `minimize` is a solve
of its own. It is settled inside each layout of the solve around it
(`settleSolve`), which compares its alternatives with what is in them settled. Solves
that are not inside each other do not see each other, so they are settled at the same
time (`together`): each asks for a layout with its own answers, and the layout is made
once all of them have asked. One layout is then a try of each. However many there are,
they take as many layouts as the one that needs the most, which is at most 64, plus one
with all of their picks. So the work of a render grows with the size of the graphic, and
not with its square.

Two solves do see each other when the choices of one change the room of the other, e.g.,
a title that takes the room the rows of a caption leave it. A layout shows this, since the
second one's room is not what it was. It then leaves the others, and is settled after
them, given their picks. Solves like that are settled one after another, each within its
own limit. What was settled in a solve stands in the next layout of the solve around it as
long as its room and its cost are the same.

A `firstFit` checks the whole graphic, so a solve with one in it is not settled by itself:
its decisions are listed with those of the whole render, under one limit.

Choices are met in the order they are written in: a chart builder reads its
options before its flow and its mark (`resolveNodes`), and a combinator builds
its children in order (`resolveEach`). The exception is the first build of a
spec, which builds children at the same time, so that a slow one (a Python
`derive`) does not hold up the others. It takes the first alternative of every
choice, so its result is the first spec's whatever the order. But the picks it
records may be in another order, so when the first spec does not pass and it met
several choices, the same spec is run again, built in the written order,
and the search goes on from there. That is one more layout, and the same spec
draws the same whatever finishes first.

A second exception is what the render makes late, the charts of `domain(...)`
and the legends (see [Legends](/internals/frontend/legends#late-nodes-guides-follow-the-axis-rule)).
A choice in the mark of one is met during the layout, after every choice of the
build, so it gives way before them wherever it is written. Such a part is
made again on each try's own tree, and nothing of it is carried over.

**Where a choice is replaced.** A choice is replaced where its value is read,
by `straightline(value, line)`, which copies a plain value with each choice in
it replaced: a mark position (`resolveMarkResult`), a chart's options
(`ChartBuilder.options`), the render options (`runLayout`), and the nearest
category row of an `"auto"` axis (`autoRowSetting`). The build-time places
read the `Straightline` from the build's
`LayerContext.straightline`, which each child context inherits, and the
layout-time places from `RenderSession.straightline`. A root context made
inside a user call (a mark the code of a component calls directly) takes the
one of that call, which `withStraightline` scopes as
`withRegistrar` scopes the registrar (see
[Reactivity](/internals/frontend/reactivity#the-registrar-scope)). A choice met with
neither throws: it is outside a render.

**The check.** `runLayout` lays out each straightline spec on a fresh tree,
which comes from the root's `rebuild` (set by the surface that built it: the
builder terminals and the `gofish()` component thunk), together with the
render options that spec renders with, since a chart's own options fill in the
render's. The render's interaction runtime, which the render terminal adds to
the options after the first resolve, is carried into every try.
`scoreLayout` (`choice/finishedCost.ts`) scores the finished layout by two terms
of a cost, `FITS` (`choice/cost.ts`): `Cost.overflow()`, the pixels drawn past the
size, and `Cost.overlap()`, the area labels cover each other by. They are read off
the layout's warnings and the box of every painted label (axis labels and the text
of `.label()`, `collectLabelBoxes` in `choice/score.ts`; a label node's box is
centered on the middle of its extent, as it is lowered). Two labels that ask for
space between them are each widened by half of it, so labels that are too close
have an area too. A layout passes when both are 0. The same two terms are the first
of the default `minimize`, so what fits is said once. The first spec that passes is
drawn; when none does, the one with the least score, the earlier on a tie. When the spec has no `firstFit` the
author wrote, the pixels past the size are not counted: its only choice is an
`"auto"` angle, and hiding the labels would otherwise win whenever the graphic
draws past its size for a reason of its own. Each try is a full build
and layout, with no work shared between tries. A node built before the render
has no `rebuild`, and a rebuild may meet a node laid out before (`await
chart(...).resolve()`, put in a spec), which layout cannot write again. The build, or the layout that makes the legends, stops there (`BuiltOnce`, in `resolveMarkResult`), before
it writes on the node, so the tree laid out before stays whole and can still be
drawn. A ref is a value and not a part: a later build places a copy of it. When
a node was built once, no other spec can be laid out. If the spec has a `firstFit`
the author wrote, `runLayout` throws. If its only choice is an `"auto"` axis
(`Straightline.authored` is false), it warns and draws the layout in hand, so
a responsive chart does not fail when it gets narrow. A combinator is a mark, so its
children are built with the spec that holds it, and none of them is such a node.

**What is checked in every alternative.** An error in one alternative should
not wait for the size that draws it. A choice where no option takes one is an
error at the call (`rejectChoices`, which reads the option's type in the
descriptor table), and `label.hidden` on a continuous axis is an error when any
alternative of the render's `axes` has it (`checkHiddenLabels`), as it is with no
choice.

**What is not a choice.** A numeric axis draws fewer ticks when its labels
would overlap, but that needs no second layout: every step's ticks are laid
out, and `thinTicks` (`axes/thinTicks.ts`), run right after the layout, stops
all but one step's from painting. So a chart with no choice is built and laid
out once, and the check reads only the ticks that paint. See
[Tick steps](/internals/frontend/axes#tick-steps).

**The cost of a `bestFit`.** A `firstFit` stops at the first alternative that
passes the check. A `bestFit` compares them all, by a cost: the list of terms in
`minimize`, each
a charge for the rows and the boxes of a layout (`choice/cost.ts`). The meaning
of a cost is the one read off a finished layout (`finishedCharge`,
`choice/finishedCost.ts`). Two charges are compared term by term. After the
terms come two numbers that break a tie: how many alternatives past the first
were taken, and, for wraps, how many parts are left after each break, so the
first rows are the full ones. A chart or a layer that states `minimize` is the root
of a solve (`Straightline.solving`): its decisions are settled by its own terms. The
solve around it cannot change them, but its cost counts all that is drawn there, rows
and boxes alike (`seenIn`). So a solve inside another with the same terms, in a room
that does not depend on the choices, picks what the outer one would. All that a solve
draws is one more row, in the room of the solve, unless it is the rows of a wrap or a
spread (`isRows`): those say themselves how far they are past that room, and a pixel is
charged once. A solve is known across builds by its place, as a
decision is.

A term is charged for a box with its scale (`scaleOf`) and its room. `Cost.shrink()`
charges `-log(scale)`, so scales are compared by ratio and a pixel of type is not
weighed against a pixel of a bar. A scale counts once, and only if it says how large
something is:

- One that x and y share (`tiedUnit`) says how large all that is in a part it sizes is.
  It counts, and no scale inside the part is one more.
- Any other does not count where all it sizes are boxes whose content finds a scale of
  its own on that axis, i.e., type as large as fits or another scope that is solved.
  How high such a box is says nothing of how large what it holds is.
- One that nothing is sized or placed in does not count, e.g., that of a row of boxes of
  a fixed size, whose data has a scale inside each box.
- The rest count, e.g., the scale of bars, or of dots that data places.

What states the size, an `fr` or data, is not asked. The scale of the parts of a wrap
that grow (`claimInScale`) always counts, tied or not, and no scale in them is one
more. By the second rule it would not count where each part is as high as it is in
pixels and holds type as large as fits. The size of the type is then no line in the
scale the rows are broken for, and the solver could not describe the wrap. The
own size of a chart is its plot's, so its axes are added to both sides of the
comparison, and the size of the render already has them in it (`plotGivenTo`).

**Settling many choices together.** Trying every straightline spec doubles the
work with each place a row can break. So `settle` (`choice/settle.ts`) goes
first. It lays the spec out a few times, until each alternative of each decision
was built once, a wrap once with every gap and once with every new row. From
those trees it describes every layout the choices can give, as parts in rows
(`Part`, `choice/solver.ts`), with sizes that are lines in the scale
(`choice/line.ts`). The line of a part of a wrap is its claim (`resolveExtent`), so
`fr(2)` and `datum(2)` are described alike. The solver has one scale. A part that
grows on both axes is described so where the two are one scale (`inOneMeasure`), as an
`aspectRatio` makes them. Any other such part is described at the size it was laid out
at, together with what the cost sees in it, which is charged by the same function as in
a finished layout (`chargeSeen`). So is a solve inside this one. `solve` keeps, for each
part, only the layouts no other
beats, and finds the picks and the scale together. The solver only picks. The
picked spec is then built and laid out like any other, so nothing the solver
says is ever drawn.

The pick is taken when its finished layout costs what the solver said. When it
does not, or when a part has no description, the straightline specs are laid out one
by one, as above, with the same cost and the limit of the solve. Parts with none are a
coordinate transform, a chart in a flow, and labels wrapped on both axes.
The layouts a description is made from are tries of the solve too, two or three for
one with a wrap. The solver does not know where labels cover each other. A pick whose
labels do is wrong if every label has the room it needs. If one does not, no other
breaks would keep it clear, and the pick stands. A term made of
functions the solver cannot read, e.g., one that reads a field the description
does not have, is settled the same way.

**How the search grows.** The work is the number of starts times the layouts kept
for each. A start is a part of the description, the box it is in, and where the open
row ends. Two starts, or two layouts from one start, are kept apart only by what
something later reads (`Reads`): the right edge only in a box that something goes
next to, the loose gaps of the row only if a term counts them. What came before a
start is not in it. So for n parts in rows of about L parts, a start is told by
the part its row began with, and there are about n × L of them, with one or two
layouts each. That is the count of Knuth and Plass's algorithm. For rows inside rows
with whole-number widths, a part has at most as many starts, and a start as many
layouts, as the room has positions, as in the pretty printer PrettyExpressive.
Widths that are not whole numbers have no such limit there: the more parts, the more
places a row can end. `solve` gives up at `MAX_STEPS` starts, and the specs are then
laid out one by one.

A scale, and a limit on the height, would each keep more layouts apart. The terms
are compared in order, so they are settled one at a time instead:

- **The scale** (`atLargest`). Where nothing in a layout gets smaller as the scale
  grows and its room stays the same, the terms before `Cost.shrink()` can only charge
  more at a larger scale. So a scale is either small enough for the least they can
  be, or too large, and the search closes in on the largest. At each scale tried
  every length is a number of pixels. A layout found on the way has a largest scale
  of its own, known exactly, so few scales are tried and the last digits are right.
  Where a room grows with the scale, as it does for a label inside a bar, layouts are
  kept on ranges of scales (`atOnce`). So they are where a choice has other scales in
  it, since those count as much as the one searched for. The logarithm in
  `Cost.shrink()` is no line in the scale and needs not be one: the charge is taken when
  a box is done, and its scale is a number by then. The scales
  inside a chart are not known then, but most are a multiple of the chart's, e.g., of an
  `fr` as long as a bar, and each is charged as that multiple.
- **The height** (`inHeight`). A limit only adds to a cost, so the best layout with
  no limit is the best with one if it is within it. If it is not, every pixel of the
  height is charged for. A layout that reaches the limit is then charged the limit too
  much, and a lower one more than that. So if the best of these reaches the limit, it
  is the best. What is left is a height that some layout fits in and the best one does
  not. Only there are layouts kept apart by how high they are. One that is
  already past the limit by itself is dropped when some layout is not.

**Wraps.** A wrap (`choice/wrap.ts`) has no layout of its own. A spread, a text
or an axis's labels with a `wrap` says how many parts it has and how to put them
in rows, and each place between two parts is a decision with two alternatives, a
gap or a new row. `applyWraps` asks for the decisions on the built tree, after
the fonts are resolved and before layout, and the node becomes rows of the
ordinary operators. The charts and legends the layout makes late are walked when
they are made. An axis's label wraps before it is in the tree, so it is part of the
solve that the node with the axis is in. A wrap inside an alternative of a choice is
filed under the choice and the alternative, so each copy of one choice breaks its own
rows.

**Type as large as fits.** A font size of `fr` is found by trying sizes, since type
is not measured in proportion to its size: a system font sets large type tighter
than small, and a font's height is a whole number of pixels. `largestSize`
(`shapes/text.tsx`) measures at most 20 sizes and gives the largest that fits, to
within a thousandth. The layout asks it about the rows it draws, and the solver about
the best rows at each size, so both read the same measurements. The size at which the
best rows can grow no more is the largest over every way to break, as long as text gets
wider with its size. The other layouts a pick is compared with are each described at the
size of their own rows.

After the choice, `warnUnlabeledRows` warns about the hidden category rows of
the chosen layout (see
[Axes](/internals/frontend/axes#automatic-label-angle-label-angle-auto)).

## `toDisplayList`: stopping at the IR

Outside consumers that are not SVG — a Canvas/WebGPU backend, or a foreign host such
as Semiotic — want the IR, not markup. `toDisplayList(node, { w, h })`
(`displayList/toDisplayList.ts`) is the terminal that stops at the display list: it
runs the full layout + bake at the given viewport, computes the viewport and
`toPixel` exactly as `render()` does, and returns the `DisplayListDocument` without
painting. It is exposed on the chart builder and on any node as
`.toDisplayList({ w, h })` — the post-layout, positioned-output analogue of
[`toJSON`](/internals/frontend/serialization-api), which serializes the _pre-layout_
spec. See the [export API](/js/api/core/export) for the user-facing surface.

## Where this is going

Two backends (SVG live + SVG string) exist; the IR is the default and _only_ render
path. The remaining work is additive — a Canvas backend and a WebGPU backend
(`displayList.map(paintCanvas)`), and the Semiotic adapter that maps `DisplayItem →`
scene-node/overlay by `role`. None of those touch the lower pass; they are new
painters over the same list.
