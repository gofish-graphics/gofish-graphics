---
title: Legends
section: Frontend
order: 51
status: draft
covers:
  - packages/gofish-graphics/src/ast/legends/guides.ts
  - packages/gofish-graphics/src/ast/legends/samples.ts
  - packages/gofish-graphics/src/ast/swatch.ts
  - packages/gofish-graphics/src/ast/legends/elaborate.tsx
  - packages/gofish-graphics/src/ast/legends/members.ts
  - packages/gofish-graphics/src/ast/legends/domainSource.ts
  - packages/gofish-graphics/src/ast/legends/example.ts
---

# Legends

GoFish draws a color legend automatically from the color scale it infers — a
column of swatches and labels for a **categorical** scale, or a **colorbar** (a
sampled gradient bar with tick labels) for a **continuous** (gradient) one. Like
[axes](/internals/frontend/axes), a legend is **not a privileged node type**. It
is _elaborated_ into ordinary GoFish shapes (`rect`, `text`) and operators
(`spread`, `layer`) wired together with constraints (`align`, `distribute`,
`position`). The render pass has no legend-specific code at all.

## Why elaborate

The legend was the **second-to-last bespoke piece of chrome**. Axis titles
followed it, and both are now elaborated. It used to render as a
`<For>` over `scaleContext.unit.color` in `gofish.tsx`'s `render()`, hand-placing
swatches at `translate(width + pad*3, …)` behind a fixed 120px `LEGEND_MARGIN`
reserved on the right of the SVG. Because it was a render-time fixture rather
than a node, it could not participate in **space allocation** (#493) — its width
was a guessed constant, not a measured extent — nor in **size inference** (#494):
a chart with `w`/`h` omitted had no way to fold the legend into its computed
extent. Elaborating it into the laid-out tree fixes both, and opens the **same
customization seam** axes got in #490: the legend is now built by pure, exported
functions a future public API can override.

## The elaboration pass

A legend block is the outermost ring of the chrome of the node that owns the
scales it shows (see [Axes](/internals/frontend/axes#the-elaboration-pass) for
how `elaborateChrome` builds the rings). Information flows one way:

1. The plot's marks fix every domain: the color pass
   (`resolveColorScale`, see [Color Scales](/internals/layout/color-scales)),
   the type walk, the keyed domains, and `fitColorDomains`.
2. One step, `makeGuides` (`legends/guides.ts`), makes every guide from those
   domains: it fills the charts of `domain(field)` and the nodes of
   `legend(field)` in the tree, then builds the block of each node that owns
   scales.
3. Axes are assigned, to the plot, to the charts just filled in, and to the
   charts in each block. A block is no part of its owner's type, so its charts
   draw their own axes.
4. `elaborateChrome` dresses all of them, and `legendRing` seats each block
   beside its owner. One solve lays the figure out.

`makeGuides` lists what each owner has to show as `Guide`s: one per length
scale the render root maps ([below](#length-entries)), and one per color scale
the owner owns that has colors from data. The `axes` option plays no part in
a color legend, so one appears whenever a color encoding resolved. With
nothing to show, there is no block and nothing reserves its width.

What each guide draws comes from the field's `scales` entry: its `legend` is
`false`, a member of the `Legend` family (`families/legend.ts`), or a node.
The entry is read from the records around the owner, nearest first
(`slotsAround`). A field states one legend (`listGuides`):

- With nothing stated, each of the field's scales draws its default: swatches
  for a palette, a ramp for a gradient, a bracket for a length.
- A member draws the field's scale of its kind, and it is the only legend of
  the field. When the field has no scale of that kind, it is an error.
- A chart, a mark or a node, whatever a combinator takes as a child
  (`holdsNode`), is drawn once.
- `false` draws none. The scale still colors the marks.

`legend(field)` in the figure is the field's legend too. It draws the member
the field's entry states, unless it is given one, and the block does not draw
the field's legend again (`GuideContext.placed`). A chart of
`domain(field)` is a chart like any other and suppresses nothing. A member
crosses the wire as the plain `{ kind, ...params }` it is, its `mark` as that
mark's IR. A chart, a mark or a node in the slot has no wire form yet
(TODO(#1322)), so `toJSON` refuses one. The chart
option `legend` places the block (`{ side, align, title }`, read by
`readLegendOptions`), or with `false` draws none.

The members are built in `legends/members.ts` with the public operators, each
an ordinary chart over the scale's rows. `Legend.swatches()` is a `spread` of
one item per value, a sample and the value's text, laid out along the block's
direction unless the member gives a `dir`. `Legend.ramp()` is two charts in a
`spread` across the ramp, 120 px along it: a strip of
`domain(field).sample(40)`, each sample a rect filled through the scale, and the
scale's round ticks, `domain(field).ticks(5)`. Both place their rows with
`scatter`, so they share one map along the ramp. Its ends are labeled only
where they are round. A domain of one value is a strip of one color with one
tick. `Legend.bracket()` is a chart of one row, a round amount
of a length scale, drawn as a line of that length with a tick at each end.

A member's `title` heads its legend, and a bracket's is a line above its
amount. A legend has no title unless one is given; a bracket with none names
its measure after the amount. The text of a legend has three levels, each a
text style of the theme, so a chart changes them in `scales`
(`Font.styles({ fieldTitle: ... })`): the title of the block is a `legendTitle`, the title of
one field's legend a `fieldTitle`, both in ink, and items, ticks and amounts are
muted `caption`s. The legend code states no size, weight or color.

A legend is chrome, so what it draws stands for no datum, as an axis's ticks do
not: `pointer().datum()` over a swatch is undefined (`GoFishNode._guide`, read
when it is lowered). A chart of `domain(field)` is a chart of
the user's, and its marks have their rows.

### The default sample

The sample of `Legend.swatches()` is its `mark`, or else what the plot draws
the field with, when that is one kind of mark (`legends/samples.ts`). Each mark
says how its swatch looks where the mark is built, by setting
`GoFishNode.swatch` (`ast/swatch.ts`): a function that writes the sample as an
ordinary mark, and the mark's own style. A circle or an ellipse gives a circle,
either form of `line` a short line, and a mark that fills an area (`rect`,
`region`, `polygon`, `ribbon`) a square. A mark that sets none, such as a text
or a composite, has the square with none of its style.

`makeGuides` reads the marks each color scale paints off the built plot, before
any guide is made, so a guide's own marks are none of them (`paintedMarks`). A
`blank()` and a hidden mark do not count, and a connector with no paint of its
own counts for the scale of the color it borrows (`GoFishNode.lender`). Then
`sampleOf` applies one rule:

- If the marks have one kind of swatch, the sample is that kind. It is painted
  on the channel the scale paints, so a hollow circle stays hollow, and it
  has each part of the style that all the marks share: a stroke's width, a
  dash, an opacity, a fixed outline, a pattern. A fill they differ in is the
  field's color. Any other part they differ in, such as an opacity read from
  data, is left out, and so is a paint read from another field. A channel read
  with `live()` counts as one they differ in. Its size is the swatch's own.
- With two kinds, it is a square filled by the field.

The ring holds the box inside it (the root with its axes and titles) plus the
legend block:

```
root = Layer([ titled, block ])
```

A sample is painted with the value's paint directly, as a `literal`
(`swatchPaint`), so it takes the plot's color and adds none, whatever CSS the
palette is written in. When that paint is a pattern, it is anchored to
the sample's own box, so each sample starts with a whole tile at its corner
while the marks keep the palette's own anchor. A chart of `domain(...)` written
by hand draws them anchored as the palette says.

Every sample of a swatch legend is one size (`swatchSizeOf`): 10×10 px, or
large enough to show two tiles of each of its patterns each way, so a coarse
pattern still reads as a pattern. The tile is known only once the pattern is
laid out; `layoutPatterns` lays out every pattern of the plot once the gradients
are fit, before any legend is built, and the patterns of the guides right
after they are made.

The order of the swatches, and of the rows of `domain(field)` (`legendOrder`), is the one the plot lays its color series out in down the screen,
when it lays them out along y, and the color scale's own otherwise. The legend
does not work that out from the shape of the plot. Each operator that chains its parts
along y (a stack or a spread, a `distribute` on y) reports the keys of its parts
in the order they read down the screen (`keysDownTheScreen` in
`constraints/distribute.ts`): its placement order, reversed when its y grows
upward, because such a chain lays its first part at the bottom. A stack reports
its chain whatever the signs of its parts. Inside a coordinate space the chain's
y is a coordinate of that space (a polar radius), not the screen's, so it reports
no order. The legend links to its series structurally, by field: the color scale
records the fields it encodes, and an operator that splits its data by a field
records that field on each of its parts (`__splitBy`). The legend takes the
chain of the outermost operator (breadth first, `seriesDownTheScreen`) that
splits by a field the color scale encodes and lays its parts out along y. So a
stacked bar chart lists its last series first, the one at the top of each bar. The legend follows the plot; the plot's stacking rule never
reads the legend.

A continuous (gradient) colorbar is a continuous value axis, so it grows upward:
the domain max is at the top.

### The constraints

A block is one node, laid out by itself: its pieces are placed against each
other and never against the plot, and the ring places the node as a whole.

The legends of a block are listed by `listNode`: a column for a block beside
the box (14 px apart, start-aligned, or end-aligned on the left so it hugs the
box), or a row for one above or below (24 px apart, aligned at their tops). The
block's title is above them, start-aligned (`underTitle`). Both, and the row of
an [example](#guides-on-an-example), are built by `seat`: a `layer` whose nodes
are seated by `distribute` and `align`. Its nodes give it no type of theirs, so
its y runs the way the box's does, whatever they hold.

The ring is wired with three constraints, and **the order matters** because the
first one places the box the other two read:

1. `position({ x: 0, y: 0, anchor: "baseline" })` on the box inside, a
   literal-pixel pin at the origin that means "stay exactly where you were laid
   out". Every ring starts with this pin (`wrapRing`). It pins the baseline
   (the local 0 point), not the bounding-box corner, so the box never moves
   however far its axis labels reach.
2. `distribute({ spacing: 20 }, ...)` seats the block 20 px past the box on its
   `side`: along x for right and left, along y for top and bottom, in the
   ring's axis order.
3. `align` places it along that side by `align`: "start" and "center" by the
   box inside, and "end" by the end of the plot itself, so a block beside the
   plot stands on the plot's bottom edge and not on its axis labels. The plot is
   read by a box over the parts of it with no chrome around them (`plotBoxes`,
   `spanOver`): the root itself, or, where a node inside it draws labels of its
   own (nested categories, panels), the boxes those labels dress. The constraint runs in the
   ring's axis order, so the top is the `end` of a y that grows upward and the
   `start` of one that reads top-down (a heatmap):
   `orientSide("start", wrapperDirection(root))`.

The outermost ring inherits the root's `key`, so faceting keeps resolving to it.
The root keeps its `_name`, and every ring is transparent to a name lookup, so
refs and `selectAll` still resolve to the root.

### Why the ring preserves the content's spaces

Inserting a `Layer` around the content could in principle change the chart's
inferred underlying space. It does not, because of `unionChildSpaces`' rule that
an **UNDEFINED** sibling contributes "no opinion" and is ignored in the all-SIZE
gate (the same way ORDINAL siblings are filtered). The legend block resolves to
UNDEFINED on both axes (fixed-pixel shapes, no data-driven extent), so the
ring's space is the content's space. See
[Underlying Space](/internals/core/underlying-space).

## Length entries

Axes are for scales that have positions. Legends are for scales that do not.
The one read that sorts them is `domainOver(space)` in `underlyingSpace.ts`: a
pinned space maps `"positions"` and gets an axis, drawn in place. A space with
no origin maps only `"widths"`: it is a length scale, with a σ and no origin,
so its data has lengths but no places. It gets no axis. Its guide goes in the
legend, as a color scale's does. The keyed domains are keyed by the same read
(`domainId`), so `KeyedDomains.lengthScales(root, axis)` lists the root's
length scales directly.

A length entry stands in for the axis its dimension would have if its space
had an origin, so it is drawn exactly where that axis would be drawn by
default, and nowhere else. `layout()` reads one decision for both: the
render's `axes`, read by `axesEnabled`, is what `resolveAxes` starts the axis
walk from, and a length entry whose field states no `legend` is drawn along
a dim the root's axes are on. A chart's
axes are on unless it turns them off, so its entries are drawn. A bare node
rendered with no `chart()` (`gofish(container, {}, node)`, or a combinator's
`.render`) decides no dim, so it draws no axes and no length entries, though
its color legend is still drawn. A member stated under the measure's name
(`scales: { count: { legend: Legend.bracket() } }`) draws an entry anyway,
and `legend: false` there drops it. A length scale is found under the names
its unit answers to as a key of `scales` (`lengthScales`' `names`: a declared
unit's name, else its column's), then the names of its measure (`spaceUnit`).

Each length scale gets one entry (`lengthGuides`, which draws `bracket`): a thin bracket, a line with a short tick at each end, and one
label beside it. Its length is a round
amount near a quarter of the scale's widest extent (the first tick `ticksIn`
takes after 0 of about 4, on the unit's steps), and the label is that amount and the measure's name
(`fmtNum`, as an axis labels its ticks), or the amount under the member's title
(`Legend.bracket({ title })`). Titles do not flow from `axes`: a dimension with
no origin draws no axis, so `axes.y` does not apply there.

The entry is not pinned in pixels. It is a chart of one row that holds the
amount under a name the scale's unit answers to (the first of `lengthScales`'
`names`, or `"value"` for a scale no name reaches), typed as that column
(`KeyedDomains.columnType`). Its line is a `rect` whose length along the
scale's axis is that field, so the solver sizes it as it sizes a mark: the
ring's claim is the hull of what it holds, and the entry adds an ordinary
term in σ to the root's claim. The entry is built after the keyed domains,
so its row joins none of them. The root maps the scale's
domain at the plot's σ: when it fits its content to the render's size, the
entry shares the σ it solves, and when a node with a size of its own maps the
domain (`chart({ w, h })`), the root takes that node's σ
(`ScopeRegistry.keyedSigma`, `rootSizes` in `gofish.tsx`). The render's size
sets no second σ for the entry.

The block lists length entries first, then the color legends. A horizontal stack's entry lies along x. Small multiples whose
stacks share the root's space share one entry.

The entry is drawn at the root's σ, so two cases are not covered yet
(TODO(#1322)). A length scale that a coordinate transform maps, such as a
polar stream, is mapped in the coord's units, not in pixels of the page, and
a local domain (a glyph's, a mosaic column's, a coord's content) is drawn at
each part's own range, so `lengthScales` skips every local domain. And where
sized panels map one domain at different σs, there is no one σ to show: the
root fits its own, and the entry is drawn at it.

A chart or layer below the root that owns color scales (`scales`) draws their
legends beside itself, in a block of its own placed by its own `legend`
option (`_chartLegend`, on a chart or a `layer`). A scope draws one legend per
range each of its domains is drawn in (see
[Color scales](/internals/layout/color-scales#color-resolution-node-ts-resolvecolorscale)),
so a nested chart that states only a range adds a legend to the block of the
chart that owns the domain, not a block of its own. A member is made with the drawn scale it shows in
hand and paints its samples through it, so it needs no scope to pick the range. The
render's `legend: false` turns every block off. A nested chart's own
`legend: false` does not reach a scale the render root owns
(TODO(#1322)), and whether panels that own the same scale share one legend is
open too.

## Late nodes: guides follow the axis rule

`domain(field)` (`legends/domainSource.ts`) is a chart's data read off a
scale: one row per value of a palette in the order the plot lays them down the
screen, or for a gradient
`.ticks(n)` (round values inside the domain on the unit's steps, as an axis
over it ticks: `ticksIn`, about 10 by default) or `.sample(n)`
(n values from the bottom of the domain to its top). A row holds the value
under the field's name, typed as the field is. Such a chart, and
`legend(field)`, resolve at build time to an empty stand-in (`lateNode`). The
scale is found by name (`scaleAt`): a color scale its scope draws
(`colorScaleNamed`), else a keyed domain of a unit the name reaches, in the
nearest space root up from the stand-in (`KeyedDomains.unitDomain`), so a
guide reads lengths and positions too.

A guide is made and drawn in three stages, the same three an axis goes
through:

1. **The data marks set each field's domain and order.** The color scales,
   the keyed domains and the glyph domains are collected from the plot's
   marks only. A stand-in holds no rows yet, so it adds nothing.
2. **The guides are made from the domains.** The render fills each stand-in
   (`expandLateNodes`, called by `makeGuides`) after `fitColorDomains` and `layoutPatterns`, and
   re-resolves the tree. The keyed domains are not built again, so a guide
   cannot change a domain or an order: a legend placed before its plot does
   not recolor it. The rows of `domain(...)` are inside the domain anyway.
   An axis's ticks are made the same way, from the domain, and take no seat
   in it.
3. **There is one layout solve, and a guide is an ordinary node in it.** A
   guide's lengths share pixels per unit with the plot through the scope it
   sits in, both ways: its claim joins the solve as any node's does, so it
   can take room, and through that room it can change the shared scale. A
   guide of the domain's ticks beside a plot leaves the plot's scale as it
   was; a guide whose lengths run past the domain takes room from it. A
   glyph of a guide (a `circle({ area })` at a point) is keyed in the scale
   scope around it (`glyphUnitKey`, which walks up to the nearest node with a
   seat), so it gives rooms to the glyph fit as the plot's glyphs do, and a
   guide inside a panel that owns its sizes follows that panel. A guide (or
   a chart around it) whose `scales` are `"independent"`, or that owns its
   field, fits its own scale instead. There is no read-only rule in layout
   and no check for whether a node is a guide.

A guide's paints are bound before lowering (`bindLatePaints`), once the
color scales are fixed: each data paint takes the drawn scale of the
nearest scope around it that holds the paint's column, and none is added to
any domain. A range stated on the guide itself is an error when the plot draws
no scale with it (`drawnScaleOf`). TODO(#1322): make that scale. Axis ownership (`resolveAxes`) runs after every guide is made, so a
guide chart draws its own axes as any chart does, in the tree or in a legend
block.

Guides and axes still differ in two ways. An axis places its ticks with
`position` constraints at data values in its content's frame, while a
guide's rows are laid out as the marks of their own chart, at the scales of
the scope they sit in. And a guide's units join the type walk of the tree
around it. A size in a unit the plot draws as a glyph is a glyph in the
guide too, since a glyph unit belongs to its scale scope, not to a mark
([glyph sizes](/internals/core/underlying-space#glyph-sizes-and-lengths-of-the-space)):
a row of `circle({ area })` in a `spread` or a `group` beside a bubble
chart is drawn at the bubbles' size scale, and its unit never joins the
plot's `y`. A guide of glyphs that the plot fits to cells is an error,
since their σ depends on the frame of each cell (TODO(#1322)).

## Guides on an example

`legend: { example }` (`legends/example.ts`) hangs a block's guides on one
example of the chart's own mark instead of listing them. The chart node keeps the
marks it drew and a way to draw one again (`_drawnMarks`, set in
`ChartBuilder.frameNodes`): the chart's mark over the rows of the mark that was
picked, with no flow, so what the flow derived is in the rows already. It has
a name registry of its own. `exampleNode` builds it in the guide step, in the
owner's scope, so it is laid out at the plot's scales.

The mark is the first the chart drew, or with `where` the first whose rows all
hold each of its values. None is an error.

The example and the brackets on it are one `layer`, the example's room.
With no room stated, it is an ordinary node of the owner's scope, so its
lengths share pixels per unit with the plot: the example is the plot's mark
at the plot's size. A room stated (`w`, `h`, or both) makes it a chart with a
size that owns the scale of each length the example names, so those lengths fit
the room. Everything else is drawn as in the plot: its colors, its areas, its
positions, its literal sizes, and a length read through a function, which has no
name to own.

Each guide is seated on the part of the example its field drives, found from
the part's own values (`ownDims`, `paints`). A field that states a legend other
than a bracket has that one in the list, when one of its scales is
listed there, and no guide on the part's size:

- A length (`h`, `w`) of a part that shows: a bracket over the part's own value, level with the part
  and past the edge of the whole mark, beside it for a height and below it for
  a width. Its line is a `rect` as long as the value, drawn in the room's
  scale, so it is as long as the part. Its text is the value read (three
  significant digits, compact) and the measure's name, "137 count", or the
  value under the title of the field's `Legend.bracket()`, its lines ending at
  the line of the bracket. Guides on one side stack outward.
- An area: the same text, level with the part. TODO(#1322): a bracket across
  it. The size an area is drawn at comes from the glyph fit, and a `rect`
  reads a length, so no bracket can be drawn as long as the part.
- A paint: its swatches or ramp in a column beside the example. No line joins
  the two: the color they share is the link.

The brackets are seated by constraints in the room, which measure the part
through its translates (`NodeOperand`).

The example and the list beside it are one row (`exampleRow`), 24 px apart, the
example nearest the plot, under the block's title. The row is level at the
bottom, and the example is read there at the bottom of its mark, not of a bracket
or a text on it. The block is placed as any block is. An example changes one
thing, the default of `align`: it is "end", so the bottom of the example's mark
is on the bottom of the plot, and a mark drawn at the plot's scales stands on
the plot's baseline. An `align` that is stated moves the whole block.

## Sizing: the legend takes room

The fixed 120px `LEGEND_MARGIN` is gone, and so is the measured right overhang
that replaced it. The legend is a ring of the root's chrome, so it takes room
like the axes do (#1032): its swatches and labels claim their sizes, its ring
claims the hull of the box inside and the legend where it is seated, and the
content gets what the chrome leaves of the canvas. The render's `w`/`h` is the whole graphic, legend included,
and when they are omitted the canvas is the root's whole box. See
[Layout & Render Passes](/internals/layout/passes#chrome-around-a-chart).

## Interplay with axis titles

The title ring is inside the legend ring (see
[Axes](/internals/frontend/axes)). So the legend is seated off the box with the
titles, and the title centering never sees the legend column.

This relies on the content node reporting a complete, correctly-positioned
bounding box. Most nodes do, but the polar `coord` node historically emitted an
`{ x, y, w, h }` intrinsic-dims form that set only `min`/`size` and left
`max`/`center` undefined — and was positionally offset from the rendered
content. That poisoned the `distribute` constraint (it seats the column at
`content.dims[0].max`, which was `NaN`), so the fix lives in `coord` itself
(reporting a placed-consistent `[0, size]` box), not in special-casing the
legend.

## The customization seam

The `Legend` family is the seam: a field's legend is a member, or any node
or chart placed in its stead. The visual constants (swatch and bar size,
gaps, label font and color) are module constants chosen to match the
previous bespoke styling.

A ramp and a bracket are charts of `domain(field)` rows, so a hand-written
guide that draws them differently is the same kind of chart.

## Limitations

- A **tall legend** (more entries than the content is tall) can extend below the
  content bottom. This is a pre-existing failure mode carried over from the
  bespoke layout and is out of scope here.
