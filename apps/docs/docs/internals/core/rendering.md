---
title: Rendering
section: Layout & Rendering
order: 70
group: Rendering
status: stable
covers:
  - packages/gofish-graphics/src/ast/gofish.tsx
  - packages/gofish-graphics/src/ast/choice/firstFit.ts
  - packages/gofish-graphics/src/ast/choice/score.ts
  - packages/gofish-graphics/src/ast/displayList/lower.ts
  - packages/gofish-graphics/src/ast/displayList/plainItems.ts
  - packages/gofish-graphics/src/ast/displayList/paintLayers.ts
  - packages/gofish-graphics/src/ast/displayList/paintSVG.ts
  - packages/gofish-graphics/src/ast/displayList/patchSVG.ts
  - packages/gofish-graphics/src/ast/keptFrame.ts
  - packages/gofish-graphics/src/ast/displayList/paintCanvas.ts
  - packages/gofish-graphics/src/ast/displayList/canvasInk.ts
  - packages/gofish-graphics/src/ast/displayList/toDisplayList.ts
  - packages/gofish-graphics/src/ast/displayList/lowerHelpers.ts
  - packages/gofish-ir/src/display-list/schema.ts
  - packages/gofish-ir/src/display-list/paintItem.ts
  - packages/gofish-ir/src/display-list/render.ts
  - packages/gofish-ir/src/display-list/attributes.ts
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
2. **Paint** — hand the display list to a backend that turns each primitive into
   output. There are two. The SVG writer in the `gofish-ir` package turns the
   list into markup, which `render()` puts in the page and `displayListToSVG`
   returns as a string. The canvas painter draws the marks that are too large
   for an element per row ([below](#layers-svg-and-canvas)).

There is no per-shape SVG emission anywhere in between. A shape does not know what a
`<rect>` element looks like; it knows only how to describe _itself_ as a display-list
item. That separation — every primitive lowers to a backend-agnostic IR, and a backend
paints it — is the whole architecture of this pass.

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
children, node)`, which returns that node's `PaintItem[]` fragment (see
  [Items held as numbers](#items-held-as-numbers));
- records that fragment on the render session (`drawn`, which the driver resets each
  lowering), so a node that lowers later can read what an earlier one drew: a label
  under a coordinate transform is placed against its mark's drawing.

The entries of a bake are lowered by `lowerEntries` (`lowerHelpers.ts`), at the root and
in a boundary alike. It keeps their order, with one rule for the nodes attached to one
mark that holds many rows, which are the nodes of its `.label()` calls: their items are
drawn row by row of the mark, as they would be with a node per row.

`.label(...)` contributes nothing special here. It used to lower a raw `TextItem`
alongside the labeled mark's own fragment (`lowerLabelItems`); a label is now
**elaborated** into a real `Text` node + constraints before layout even runs
(`src/ast/labels/elaborate.tsx`, the same technique `elaborateChrome` uses for tick
labels), so by the time `bake`/`INTERNAL_lower` see the tree, a label is just an
ordinary sibling shape with its own `_lower` fragment.
A tooltip's box is not in the tree at all. It is an `enclose` of texts, with a
circle on the point of a line's focused row, that is laid out and lowered as a
drawing of its own and painted after the chart's items (see [The kept
frame](#the-kept-frame)).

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
the writer writes as SVG attributes; a tooltip's box and marker set
`pointerEvents: "none"`, written as `pointer-events`, so it is no pointer
target). Any item may carry a `title`, a mark's `.tooltip()` text, which a
static drawing writes as the item's SVG `<title>` child (a composite's, as the
first child of its group); a live chart, which draws its tooltip as
marks, writes none. The last two carry structure the
flat-absolute fold cannot express on its own:

- **`group`** — an affine transform group, for the rare `box`/`frame` `scale` a flat
  list can't fold away, and the group a node with an `effect` option draws its whole
  drawing in (`drawEffect.ts`). A group writes its `style` as a primitive does
  (`styleOf` in `render.ts`), and a live channel in it is repainted as a
  primitive's is. Its `filter` is an SVG filter,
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
  `GoFishNode.filtered`). The writer collects the distinct SVG filters of a render
  (`documentDefs` in `defs.ts`, one walk with `walkItems` in `schema.ts` that
  gathers the pattern defs too, allocating nothing per item) and writes one
  `<filter>` def each (`filterDef`).
  Each id is the render's own, so two visualizations on one page do not share one:
  the writer takes the function that mints them. A live chart's reads a
  page-wide counter (`paintSVG.ts`), and keeps the render's defs, so a live
  attribute set later still reads its own render's ids; `displayListToSVG`'s
  puts a hash of the document in front of every id, so the same document is
  always written the same, and hashes the document only when it names a first
  def, so a document with none is never hashed. Both number composites,
  filters and patterns in one count. The group's `filter` attribute comes from
  `filterAttribute` (`filter.ts`): `url(#id)` of the def. The
  filter runs after layout, so an effect never moves a box. An effect covers
  the drawing of the node it is set on. A chart's labels are drawn in a
  tier of their own inside the chart, so the effect of a mark, or of a layer
  inside the chart, does not filter them, and a layer around a whole chart
  filters everything in it, labels included.
  A `chart`'s `effect` covers the chart with its chrome: the axes pass moves
  it onto the outermost chrome ring (`wrapPreservingIdentity`'s
  `carryEffect`, in `axes/elaborate.tsx`), and the label tier, which sits
  inside the chart, is filtered with it. A tooltip is drawn over the
  chart and is never filtered. A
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

  `compositeLayers(operator, n, filled)` (`composite.ts`) is the layer plan
  the writer draws: each layer draws an operand's paint (or the fill),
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

  The writer draws it with plain SVG masks, not an `<feImage>` filter
  graph: `<feImage>` referencing live SVG content has three independent browser
  pathologies (Chrome's GPU raster path clips it at fractional page zoom, issue
  #795; WebKit misaligns its content bbox; WebKit can rasterize before a
  data-URI `<image>` inside it decodes and never invalidate). It writes out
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
paint), which the writer puts on the composite's outer group, so the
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

### Items held as numbers

A mark of a million rows is a million items in a document, and a line through a
million points is one item with a very long string. A painter needs neither. So
lowering hands painters a `PaintItem` (`paintItem.ts`), which is a `DisplayItem` or
one of three items that keep their numbers in typed arrays:

- **`rows`**: the rects or the ellipses a mark draws, one per row, in paint order.
  It holds the four box numbers of each, the distinct styles with a code per row,
  and the row each is drawn for. A row's id, datum and title are worked out from
  the item and the row when something asks (`rowItem`).
- **`labels`**: the labels of a mark, or the texts of a `text` mark, in one font. It
  holds a point of each one's baseline (its start, or the middle or the end that
  `textAnchor` names), its text and its angle, and shares the rest with `rows`: the styles with a
  code per label (a halo is part of a style), the row each is drawn for, and the id
  and datum of a row. A label that is hidden or empty is not in it.
- **`polyline`**: a path that is one unbroken run of straight segments, as its
  points. Its path data is written from them (`polylineData`).

A mark that holds many rows
([one node for many rows](/internals/frontend/mark-factory#one-node-for-many-rows))
lowers to one `rows` item at any number of rows (`GoFishNode.lowerTogether`), when
its shape draws a row as a plain rect or ellipse. The shape says so with a `RowShape`
(`_node.ts`): the box it draws a row in, which its own `lower` calls too, and the
style of each row. A row that needs an item of its own gets one, as before: a shape
its coordinate space bends into a path, a pattern paint, a live channel, an animation.
The labels of such a mark are one `labels` item in the same way
([one label node for many rows](/internals/frontend/labels#one-label-node-for-many-rows)),
and so are the rows of a `text` mark. Both say how with `lowerRows`.
A line and an area lower through `pathItem` (`lowerHelpers.ts`), and `drawnPath`
(`path.ts`) finds in one walk whether the path is a straight run.

These items exist only in the list a painter is handed. A group's children, a
composite's operands and a pattern's unit are `DisplayItem[]`, and so is a document,
which is JSON. Whatever needs plain items there, or changes items one by one, takes
them through `plainItems` (`displayList/plainItems.ts`), which writes out what the three
kinds stand for. The types keep the two apart, so a reader that has not thought of the
new kinds does not compile.

## The paint pass

One function decides how an item is written as SVG: the **SVG writer**, `paintItems`
(`gofish-ir/src/display-list/render.ts`), a `switch` on `item.kind` from display items
to SVG markup, with no DOM and no GoFish-runtime dependency. It writes a `rows`
or a `labels` item one element at a time, in the
markup its plain items would have. It has two callers:

- **`paintSVG`** (`displayList/paintSVG.ts`) is the live path. The browser parses the
  markup in one go, which is about three times as fast as making an element per item
  (100,000 circles), and each live channel then gets a Solid effect of its own
  ([below](#the-interaction-hooks-in-paint)). The data of a very long path is the
  exception: the writer's `apart` option leaves it out, and it is set on its element
  after the markup is parsed, which the browser does about eight times as fast (a line
  through a million points).
- **`displayListToSVG`** wraps the markup in an `<svg>`, as a standalone document. It is
  usable headlessly and is the worked example of how a foreign host consumes the
  format.

A chart's text, image URLs, titles and colors can come from anyone's data, and a parser
reads what is written, so the writer is a security boundary: every value goes through
`attr` or `esc` (`markup.ts`), the ones typed as numbers too, since an unvalidated
document can hold a string there. A blend mode goes into a CSS declaration, where
escaping does not help, so anything but one CSS word is left out.

Because items are already in final absolute pixels, painting is verbatim: a `rect`
item becomes `<rect x y width height …/>`, an `ellipse` becomes `<ellipse cx cy …/>`,
and so on. `attributes.ts` is the table of which field is written as which attribute.
The only painter-side cleverness is reconstructing the `composite`
mask-and-blend-mode graphs and assigning their deterministic def ids.

### Layers: SVG and canvas

An element per row is what a browser is slowest at. So `paintLayers`
(`displayList/paintLayers.ts`) puts an item that draws 5,000 rows or more, or as many
labels, on a `<canvas>`, and everything else stays SVG. A line or a ribbon counts by the rows it is
drawn through, not by the segments of its path: a smooth band through a hundred rows can
have thousands. It walks the items in
paint order and splits them into runs that go on a canvas and runs that are SVG. Each
run is a layer, and the layers are stacked in one element of the chart's size, so an
annotation after the dots is an `<svg>` over their canvas. The lowest layer is always an
`<svg>`: it holds the user's `defs`, and its screen transform maps a pointer into the
chart. A chart with nothing on a canvas is one `<svg>` and no more.

The `renderer` option of a render overrides the choice. `"svg"` draws everything as SVG,
and the export terminals always do. `"canvas"` draws every item that carries data, and
every `labels` item, on one when a canvas can draw it, whatever its size.

**The picture is the same.** `canvasDrawing` (`displayList/canvasInk.ts`) turns an item
into pens and outlines, and returns nothing for an item a canvas cannot draw the same
way, which then stays SVG:

- a text that is an item of its own (a row of a `text` mark that has a node for each
  row, as in a `spread`), an image, a group (a `scale`, an `effect`) and a composite;
- a pattern paint, a blend mode or a `paint-order` other than `stroke`;
- a color or a font that only the element can read (`currentColor`, `var(...)`), or that
  a canvas does not read at all;
- a faded path or label with a fill and a stroke, or a faded box whose stroke is
  see-through.
  SVG's `opacity` fades the fill and the stroke as one picture, and a canvas has no such
  group. For a box with an opaque stroke, the fill is drawn up to the stroke's inner
  edge, which is the same picture.

What is under an item with a blend mode stays SVG too. In Firefox, as in the SVG 2 spec,
an item is mixed only with what is under it in its own `<svg>`, so over a canvas it would
cover the marks. Chromium and WebKit mix it with the layers under the `<svg>` as well.

An item with a live channel also stays SVG, since its element's attributes change, and so
does an item with a `<title>` in a chart that has no runtime. Where there is no canvas
to draw on, as in a headless DOM, everything is SVG.

**The canvas** (`displayList/paintCanvas.ts`) has as many pixels as the screen has for its
size, up to a limit that every browser can draw. A change of the screen's resolution
(browser zoom, another monitor) draws it again, until the chart is disposed. SVG's
defaults hold: a black fill, a miter limit of 4.

**Labels on a canvas** are drawn as Chromium draws a `<text>`: with the font's kerning,
which a canvas leaves out by default, each run of white space as one space, the halo
under the glyphs, and turned about the start of the baseline. Chromium rounds the
place of a `<text>` down to a 64th of a pixel, so a glyph can fall a quarter of a pixel
apart in the two pictures. Otherwise the pixels are equal. WebKit is as close. Firefox
strokes a text a little otherwise on a canvas, so the edge of a halo is up to 0.4 pixels
off there, and a fill is the same.

The browser draws a `<text>` again when its font loads. A canvas with labels is out of
date then, and `paintLayers` puts a new one in its place. It waits for
`document.fonts.ready` each time a load starts, since WebKit does not send the
`loadingdone` event. The pointer's lookup is made
anew with it, since the texts have other widths in the new font.

A canvas knows only the font of the item. A `<text>` also inherits from the CSS of the
page, such as a `letter-spacing`, or a `font-weight` when the item has none. The layout,
which measures texts on a canvas, does not know of that either. A text on a canvas
cannot be selected, and the browser's page search and a screen reader do not find it.

A pointer over a canvas is matched by position, from the same pens and outlines. See
[Reactivity](/internals/frontend/reactivity).

### Pattern paints

A style's `fill` or `stroke` is a `Paint`: a color string, or a `PatternPaint`
(`display-list/schema.ts`). A `PatternPaint` carries its tile size `w` × `h`, an
`angle` (counterclockwise on the screen), an `origin` in page pixels, an
optional `background`, and its `unit`: the display items of one copy of the
picture, in the tile's own pixels. A patterned bar is still one `rect` item; only
its paint differs.

The writer turns each distinct `PatternPaint` into one `<pattern>` def with
`patternUnits="userSpaceOnUse"` and writes `url(#…)` on the shape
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
`toPixel` and paints the list at the layout's size, with the user's
`defs`, which are JSX, ahead of what it painted:

```ts
const items = lowerToDisplayList(child); // identity toPixel
return paintLayers(items, {
  size: [width, height],
  interactive,
  renderer,
  defs,
});
```

A re-run of a live chart gives the list to what is painted already:
`painted.show(items, [width, height])`.

The SVG-export terminals (`toSVG`/`toSVGElement`/`save`) run the same lower→paint
pipeline against a throwaway container and serialize the result. A host that saves the
chart already in the page, as the notebook widget does, reads it with
`Serialize.paintedSVG(container)`: the same items as one `<svg>`, whichever layers the
page draws them on.

The real `render()` brackets each half with the perf instrumentation
(`src/ast/perf.ts`): it times `lowerToDisplayList(child)`
under the `lower` label, records the emitted `items.length` as the `displayItems`
count, then times `paintLayers` under `paint`.
Like the layout-pass hooks, this is zero-cost when instrumentation is off and
dead-code-eliminated from the published build — see
[Measuring the passes](/internals/layout/passes#measuring-the-passes).

### The interaction hooks in paint

The [reactive layer](/internals/frontend/reactivity) threads an optional
`InteractionRuntime` through `render()`. When it is present (a chart read a
signal during resolve), these things change; when it is absent — the common case
— paint is **byte-identical** to a non-interactive build.

- **`data-gf-id`.** The writer's `interactive` option writes each item's `id` as a
  `data-gf-id` attribute for pointer hit-testing. It is set only when a runtime is
  active, so the static path never writes it.
- **Live slots.** A `live()` channel bakes a datum-bound thunk into a
  `WeakMap` side table keyed by the display item (`liveSlots.ts`) at lower time —
  outside the item, so the display list stays pure serializable data. In paint,
  `paintSVG` looks each item up as it is written (the writer's `slot` option) and
  tags the element of one that has slots (or a very long path), finds the tagged elements once the markup
  is parsed, takes the tags off, and _calls each thunk in a render effect of its
  own_, so Solid tracks the signal reads and patches only that attribute — no
  re-lower, no re-layout. The effect runs first before the `<svg>` is in the page. A `"text"` slot
  overrides text content while the box keeps its measured size, and a slot named
  after one of the item's own geometry fields (`x`, `y`, `w`, `h`, `cx`, `cy`,
  `rx`, `ry`, `d`) overrides that field, which is how a
  mark moves without being laid out again — see [Reactivity](/internals/frontend/reactivity). What the
  item carries statically is what serialization and hit-testing see.
- **Frame publication.** Before painting, `render()` publishes the lowered
  `items`, the root `posScales` (data → layout pixels, read off the placed root
  in its axis direction), and `toPixel` to the runtime as an
  `InteractionFrame`, so hit-testing and data↔px conversions see the current
  frame. `gofish()` stashes the chart's state on the container
  (`__gofishState`: the Solid root it paints in, what it painted, and the runtime). There
  is one state object per chart, not per paint. A re-render of the same chart
  (the interaction scheduler re-renders into the same container on every spec
  change, with the same runtime) lays the chart out and has what is painted show
  the new items, in the same root. The last picture stays on the page until then, and
  when the run fails. Renders are counted, and only the last one asked for is
  shown. When a different chart takes the
  container over, the old chart is torn down entirely: its root and its
  runtime, which detaches its listeners and drops it from every input it read.
- **The kept frame.** After painting, `render()` hands the runtime a
  `KeptFrame` (below).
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

### The kept frame

A live chart keeps what its last full render made for as long as that is on
screen: the laid-out tree, its display items and what they were painted as
(`KeptFrame`, `ast/keptFrame.ts`). A part of the chart can then be done again
without the rest, and the runtime's scheduler asks for it
(`FramePart.redraw(frame)`, see [Reactivity](/internals/frontend/reactivity)).
None of what is kept is changed. A part reads the tree, and gives another list
of items to show.

The one part today is a tooltip's box. `drawTooltip()` is the only way it is
drawn. The scheduler calls it when the focus changes, and `render()` calls it at the end
of each full render, which may have a box open. It makes the box, runs it
through the same pipeline as any chart (`runLayout`), reads where the described
mark is in the kept tree, and lowers the box there (`tooltipItems` in
`ast/tooltip/tooltip.ts`). What the page then shows is the chart's items,
the same objects, followed by the box's. The box's layout waits for the page's
fonts, so a drawing can end after the pointer moved on. Each drawing is
counted, and only the last one asked for is shown. The runtime retires a frame
(`retire`) when a full re-render replaces it and when the chart goes, by an unmount
or a takeover of the container. A retired frame shows nothing.

`Painted.show(next, size)` (`displayList/paintLayers.ts`) makes the page show another list
of items, for a box and for a whole re-run. The result looks as `next` painted from the start does. An item is never
changed once it is painted, so an item that is the same object as before is the same
picture, and what holds only such items is not touched. `show` splits `next` into
[layers](#layers-svg-and-canvas) as the first paint does, and matches them with the
layers there are:

- A layer whose items are all the same objects is left alone, wherever it is in the
  stack now.
- An `<svg>` with other items keeps the elements of the items it still has
  (`displayList/patchSVG.ts`).
- A canvas with other items, or on a chart of another size, is replaced by a new
  one, since a canvas holds pixels and not items.
- A layer no items are left for goes, and a chart of one layer is one `<svg>` again.

So a box over a canvas gets an `<svg>` of its own, or goes on the one that is already
on top, and no canvas is drawn again.

Within an `<svg>`, the patch skips what the two lists share at both ends, and finds
the elements of the rest from the last one back, so a change at the end of the list
costs one comparison per item and no walk of the DOM. The new items of a patch are
painted together by `paintSheet` (`displayList/paintSVG.ts`), as the first ones were.
A sheet knows what belongs to its items: an item that goes takes its elements and
its live channels with it, and a filter or a pattern goes when no item of the sheet is
left that needs it.

A saved chart holds what the page shows, an open box included (`wholeSVG`).

The cost of a hover on a large chart is then the browser's: an `<svg>` is
repainted as a whole when one element in it changes. A chart whose marks are on a
canvas has little in its top `<svg>`, so there the hover costs the box.

The mechanism is: `data-gf-id` is the hit-test hook; the side table + JSX
attribute calls are the paint reactivity; the runtime carries neither — it owns
scheduling, event dispatch, and hit-testing only.

## Choices

Every render path reaches layout through `runLayout`, and a spec without
choices is laid out once (`layoutOnce`). A choice is a `firstFit([a, b, c])`
value (`choice/firstFit.ts`), or the category row nearest the plot on an axis
whose `label.angle` is `"auto"`. A spec with choices stands for the ordered
list of straightline specs, the specs with each choice replaced by one of its
alternatives. One
`firstFit` value is one choice wherever it appears, and with several choices
the one written later gives way first: `[a, b]` then `[x, y]` is tried as ax,
ay, bx, by.

**The engine.** `firstPassing(start, run, score, passes)` runs one straightline
spec at a time, from the one the tree in hand was built as, as a `Straightline`: the alternatives taken by the choices met so
far, in the order they were met. A build or a layout meets a choice and asks
the `Straightline` for its alternative (`pick`), the first one unless the
current spec names another. After a run, `next()` advances the last choice met
that has alternatives left and forgets every choice met after it, so a choice
met only under one alternative of another is tried only there. A run whose
`Straightline` met no choice is the only one, and it is not scored. At most
`MAX_TRIES` (64) specs are laid out: past that the render warns and draws the
best of those tried. The limit is a count and not a time, so a spec draws the
same on every machine.

Choices are met in the order they are written in: a chart builder reads its
options before its flow and its mark (`resolveNodes`), and a combinator builds
its children in order (`resolveEach`). The exception is the first build of a
spec, which builds children at the same time, so that a slow one (a Python
`derive`) does not hold up the others. It takes the first alternative of every
choice, so its result is the first spec's whatever the order. But the picks it
records may be in another order, so when the first spec does not pass and it met
several choices, `next()` gives the same spec again, built in the written order,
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
`scoreLayout` (`choice/score.ts`) scores the finished layout:
`[pixels drawn past the size, label overlap area, overlapping label pairs]`,
read off the layout's warnings and the box of every painted label (axis labels
and the text of `.label()`, `collectLabelBoxes`; a label node's box is centered
on the middle of its extent, as it is lowered). The first spec with no pixels
past the size and no overlapping pair is drawn; when none passes, the one with
the least score, the earlier on a tie. When the spec has no `firstFit` the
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

After the choice, `warnUnlabeledRows` warns about the hidden category rows of
the chosen layout (see
[Axes](/internals/frontend/axes#automatic-label-angle-label-angle-auto)).

## `toDisplayList`: stopping at the IR

Outside consumers that are not SVG — a Canvas/WebGPU backend, or a foreign host such
as Semiotic — want the IR, not markup. `toDisplayList(node, { w, h })`
(`displayList/toDisplayList.ts`) is the terminal that stops at the display list: it
runs the full layout + bake at the given viewport, computes the viewport and
`toPixel` exactly as `render()` does, and returns the `DisplayListDocument` without
painting, its items written out plain. It is exposed on the chart builder and on any node as
`.toDisplayList({ w, h })` — the post-layout, positioned-output analogue of
[`toJSON`](/internals/frontend/serialization-api), which serializes the _pre-layout_
spec. See the [export API](/js/api/core/export) for the user-facing surface.

## Where this is going

Three backends (live SVG, live canvas, and an SVG string) exist; the IR is the default
and _only_ render path. The remaining work is additive — a WebGPU backend, and the
Semiotic adapter that maps `DisplayItem →` scene-node/overlay by `role`. None of those
touch the lower pass; they are new painters over the same list.
