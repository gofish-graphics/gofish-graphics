---
title: Labels
section: Frontend
order: 52
status: draft
covers:
  - packages/gofish-graphics/src/ast/labels/elaborate.tsx
  - packages/gofish-graphics/src/ast/selectionLayer.ts
  - packages/gofish-graphics/src/ast/labels/labelPlacement.ts
  - packages/gofish-graphics/src/ast/labels/autoLabelColor.ts
  - packages/gofish-graphics/src/ast/labels/labelNode.tsx
  - packages/gofish-graphics/src/ast/displayList/reach.ts
  - packages/gofish-graphics/src/ast/labels/strategies.ts
  - packages/gofish-graphics/src/ast/labels/placeStep.ts
  - packages/gofish-graphics/src/ast/labels/collide.ts
  - packages/gofish-graphics/src/families/placement.ts
---

# Labels

`.label(accessor, options?)` attaches a text label to a mark or an operator's
groups. Like [axes](/internals/frontend/axes) and
[legends](/internals/frontend/legends), a label is **not a privileged render-time
overlay**. It is _elaborated_ into an ordinary shape, a `label` node (text,
drawn as one mark; `labelNode.tsx`), seated beside (or inside) the labeled node via a `ref()` stand-in and ordinary `align`/`distribute`
constraints, in one `Layer` tier on the labeled node's **chart**, the content of
the nearest `chart()` around it — the same technique `elaborateOrdinalAxis`
uses for its ref-based tick labels. The layout
engine has no label-specific code at all.

## Why elaborate

Before this pass, `.label()` produced two divergent render paths:

- A `_label` field on the node, resolved post-layout by
  `GoFishNode.resolveLabels()` and lowered as a raw `DisplayList.TextItem`
  (`lowerLabelItems`, in the former `src/ast/labels/renderLabel.tsx`) alongside
  the labeled mark's own fragment — a special case bolted onto
  `INTERNAL_lower` (see [Layout & Render Passes](/internals/core/rendering)).
- A separate mark-level boolean `label: true` option on `rect`/`ellipse`/`circle`
  (deleted in stage 2 of this work, #741), which rendered the resolved fill
  value as hardcoded white 12px serif text via `valueLabelItems` — a second,
  entirely different label render path with its own styling and no options at
  all.

Both paths shared the same failure: a label computed at render time, from
heuristics (`inferLabelPosition`, `calculateLabelOffset`, `getLabelTextAnchor`,
`shouldShowLabel`) that tried to guess where the label should go and whether it
would fit, was **layout-inert**. It could not participate in space allocation:
an outset label was drawn in the SVG padding whether or not anything was there
to receive it, so a label near the chart edge was silently clipped rather than
making room for itself. And `shouldShowLabel`'s job — deciding whether a label
was "too big" for its target and should be hidden — existed only because the
label had no way to ask the layout engine for space in the first place. Once a
label is a real node, that heuristic has nothing left to do: it either fits in
the box the layout solve gives it (like any other shape) or it overflows
visibly, exactly like a `Text` node with a fill value written directly.

`.label()` on a node with no datum of its own (a group node — a spread's
per-key band, a stack's per-group child) is intentionally reused for both
per-instance and per-group labeling; see `resolveLabelTargets` below.

## The elaboration pass

`labelLayer` (`src/ast/labels/elaborate.tsx`) is lowered inside `gofish.tsx`'s
`layout()` (`lowerSelectionLayers`), immediately after chrome elaboration, so a
label may target a node the chrome pass just wrapped. A label inside a node's content is inside that
node's chrome rings, so at layout time the rings seat their axes, titles, and
legend past it.

The pass is `.label()` lowered as a **layer over its selection**, the rewrite
`src/ast/selectionLayer.ts` holds for a modifier that draws over the
nodes it is chained on. `lowerSelectionLayers` takes a `SelectionLayer`: how
to take the modifier's stamps off the tree (`take`), the node each stamp is
drawn over (`target`), and the tier to draw over one chart's selection
(`draw`). For labels these are `labelLayer`'s, and it has three phases:

1. **`resolveLabelTargets`** — a single top-down walk that pushes each node's
   `_labels` array down to its children whenever the node has children but no
   rows of its own (no `datum`, or an empty one): a plain group node merely
   relays its label to whichever
   descendant should actually carry it, while a node **with** a datum (a leaf
   shape, or a group combinator that stamped its own subdata — see
   [Operator Factory](/internals/frontend/operator-factory)) keeps its own
   label rather than propagating it further. This is exactly the
   "a node with its own datum keeps its own label" rule the old
   `GoFishNode.resolveLabels()` implemented, generalized from one label to an
   array. It is what makes `.label()` on an **operator** (`spread`, `stack`,
   `group`, ...) label the group rather than every leaf mark inside it: the
   operator factory stamps `datum` on each group leaf it produces, so the push-down
   stops there. A mark that draws its own ink between or around its
   children keeps its label too: it says where its label goes
   (`labelPlacement`, below), as `arrow` and the `line` connector do, and it
   is the thing labeled.
2. **`holdLabels`** — a pre-pass that takes every node's `_labels` off it,
   each spec resolved once to its placement on its target (`placementOf`),
   into one list: a subtree's labels before those of the nodes that hold
   it, and siblings' in order. The target and the placement travel with the
   spec from then on. These two phases are `labelLayer.take`.
3. **The chart's layer** — each label goes to its home (`homeOf`, in
   `selectionLayer.ts`): the
   nearest node above its target, the target included, that holds a
   chart's marks (`_chartContent`), or the render root when no `chart()`
   holds it. `chartBuilder.ts` sets `_chartContent` on the node a chart's
   mark resolves to and on the layer its frame holds, so in a `.layer()`
   chain the home is the target's own tier, and the transitions a tier
   draws over its marks (`time.transition()`) are outside it. A label is an
   annotation in this tier, not part of any mark's drawing, so the effect
   of a mark or a layer inside the chart does not filter it; a chart's
   effect does, since the tier is inside the chart. Each home is
   wrapped once in a `Layer` holding its original
   content plus one ref + `label` pair per (target × spec), drawn by
   `drawLabels` (a target that holds many rows is still one target, see
   [One label node for many rows](#one-label-node-for-many-rows)), and the
   wrapper takes the home's place in its parent. A home is wrapped after
   the homes inside it, so its chooser reads their labels, already placed,
   through refs.

A label's text comes from `resolveLabelText` (`labelPlacement.ts`). A field
expression is evaluated over the target's rows with `evalFieldValues`, given
the column's quantity (`resolveColumn`), so `field(name).sum()` in a label
checks that the column adds up, as it does in any channel: a column in a unit
without `CanSum` throws (#1197, see
[Underlying Space](/internals/core/underlying-space)).

## A label is a layer on its chart

The wrap happens at the labeled node's chart, never at the labeled node
itself. This is deliberate and mirrors the axis gutter invariant exactly
(labels must never shift the marks they describe, #493): wrapping a mark
individually would fold the label's bbox into the mark's own box, and an
outset label would then push stacked/box-driven siblings apart — a label on
one bar in a `stack` would widen that bar's slot and shove its neighbors. By
wrapping the chart's content instead, the marks' own layout is untouched; the
label `Text`s seat off already-placed `ref()` stand-ins in the tier above, so
they occupy space in the **chart's** content (which its chrome rings — axes,
titles, legends — and the canvas size inference see and reserve room for)
without ever perturbing the marks' placement.

The home depends only on the charts around a mark, not on how its marks are
grouped: wrapping a labeled mark in a one-child `layer` draws the same
picture (asserted in `labelPlacement.test.ts`). A chart's labels paint above
all of its marks, and every chooser label of a chart is placed in one run.

## One label node for many rows

A mark can be [one node that holds many
rows](/internals/frontend/mark-factory#one-node-for-many-rows), as the dots of a
scatter are. Its labels are held the same way: each `.label()` call on it makes
one ref to the mark and one `label` node, and the node holds a label for every
row that has a text. A label of an ordinary mark is a label node with one row, by
the same code. So ten thousand labeled dots are two nodes and one constraint
more than ten thousand dots.

- **Texts.** `callTexts` reads the accessor for each row and measures each
  distinct text once (`measureTexts` in `shapes/text.tsx`, which a `text` mark
  calls too). A row whose accessor gives no text has no
  label, so the node also holds which row of the mark each label is for (`rows`).
- **Place.** The label node's local frame is its mark's. Its `layout` runs once
  per row and puts the label's box beside the box of its row of the mark, which
  it reads through the ref (`localRowDims`). Then one relation between the two
  nodes' origins places every label.
- **Claim.** The claim is the hull of the boxes of all the rows, each beside
  what its row of the mark claims (`rowExtents` in `solver/plan.ts`). A row
  whose size has no value claims nothing, so its label is ink
  (`GoFishNode.inkRows`): it is drawn, but neither the claim nor the node's box
  holds it.
- **Drawing.** The node lowers to one `labels` item (`lowerRows` in
  `labelNode.tsx`), which holds the start, the text, the angle and the color of
  every label in arrays (see [Items held as
  numbers](/internals/core/rendering#items-held-as-numbers)). From 5,000 labels
  on, a canvas draws it. An exported SVG has a text per label, with the id of its
  row. Labels with a background, and labels in a coordinate space, have an item
  per label instead, because `lower` runs once per row for them. So do labels
  that move or have a live color. When a mark has several `.label()` calls, `lowerEntries` in
  `lowerHelpers.ts` puts the items of their nodes in the order of the mark's
  rows: all the labels of one row, then those of the next. That is the order a
  node per row would draw them in.
- **Re-runs.** The texts, the boxes, and the spots the chooser gave are steps of
  the run (see [What a re-run
  keeps](/internals/frontend/reactivity#what-a-re-run-keeps)), so moving the
  pointer over labeled dots does not place the labels again. The boxes are worked
  out from the label's options as well as the boxes of the mark, so both are what
  that step is given (`rowGiven` in `labelNode.tsx`). An accessor that reads an
  input is called again in every run. The
  `labels` item is a step too, so a run that moves no label draws none of them
  again. The claim is worked out in every run.

The cost is that a label is not in its mark's subtree, though it is part of
the mark. So the pass records the link the other way, in both directions:
`target.INTERNAL_attach(label, rows)` files the label node in its target's
`_attachments` and sets the label's `_attachedTo` to the target. Both sides are
read by row: `attachments(row)` gives the labels of one row of the target, and
`hostOf(row)` gives the row of the target one label is for. A consumer
that takes a mark over takes its attachments with it; today that is
`time.transition()`, which moves a bar's label with the bar
(`src/ast/graphicalOperators/tween.tsx`). The other direction is for paint: a
label lowers under its mark's build-in animation (`INTERNAL_animate`), which it
finds through `_attachedTo`, so it follows its mark's timing
(`src/animation/paint.ts`).

Concretely, `lowerSelectionLayers` builds, with the refs and labels
`drawLabels` makes:

```
wrap = Layer([ content, ...refs, ...texts ])
```

and constrains it in this order (constraints apply in sequence and placement
is first-write-wins, so every later constraint sees its target already
placed):

1. `position({ x: 0, y: 0, anchor: "baseline" }, [content])` — pins the
   content at its own origin. The content is referenced by the label
   constraints below, and a constraint-referenced child skips the layer's
   phase-1 baseline placement; this re-states that placement explicitly, the
   same pin every chrome ring uses for the same reason: the label wrap is built
   with the same `wrapRing` (in `elaborationUtils.ts`).
2. Per target × spec at a position string, the constraints
   `relateToMark` derives from it (below), relating the spec's label node to a
   `ref(target)` stand-in.
3. When any label is placed by the chooser, one `labelPlace` constraint over
   all of them, which the layer runs after its solve (see "Placement
   strategies" below).

An `arrow` whose children carry labels is still labeled at its end: its
own label keeps its target, the arrow, and is read through a `ref()` to it.

## What `.label()` abbreviates

A label tier has the shape of a tier a user can write. The operator form

```ts
chart(data)
  .flow(
    spread({ by: "site", dir: "x" }).label("site"),
    spread({ by: "variety", dir: "x" })
  )
  .mark(rect({ h: "yield" }));
```

draws what this draws, apart from where the tier sits:

```ts
chart(data)
  .flow(
    spread({ by: "site", dir: "x" }).name("sites"),
    spread({ by: "variety", dir: "x" })
  )
  .mark(rect({ h: "yield" }))
  .layer(
    chart(selectAll("sites")).mark((groups) =>
      layer(groups.map((g) => /* a label of project(g.datum, "site"), placed beside g */))
    )
  );
```

and the mark form is the same with the mark's own nodes as the selection.
Three parts of that are literally shared with the written form. The
operator's `.label()` is applied to each group node as the mark's `.label()`
is applied to a mark's node, after the group node is given its rows as its
`datum`, in the same list of group calls the written form's `.name("sites")`
is applied from (see [Operator Factory](/internals/frontend/operator-factory)). Each
labeled node is read through the ref `selectAll` makes for it
(`selectMark`, in `resolveRefData.ts`), so `ref.datum` is the node's rows.
And the text is the accessor over those rows.

Two parts are not. The label is a `label` node (`labelNode.tsx`), not a
`text` mark, because a placement writes its angle and its visibility after
layout. And the tier is not a `.layer()` tier: `LayerBuilder` resolves a
tier with its chart, before chrome, and frames it as a chart of its own,
while a label is lowered after chrome, as a sibling of its target's ref in
one layer. Its constraints relate a label to that ref, and the chooser places
every label of a chart in one run after the solve, which a tier framed
apart from the refs it reads cannot do. Lowering through `.layer()` would
need constraints that reach from one tier into another, and a tier resolved
after chrome. Until then the label tier is drawn by
`lowerSelectionLayers`, the one lowering every modifier of this kind
shares (#803).

`.tooltip()` means a layer over its selection too, the mark the pointer
focuses, but it is not lowered here. A label takes room in its chart, so it has
to be laid out with it. A tooltip's box takes no room and nothing reads it, so
it is laid out alone and drawn over the chart on screen (see
[The Mark Factory](/internals/frontend/mark-factory) and
[Rendering](/internals/core/rendering#the-kept-frame)).

## Position vocabulary → constraints

`LabelPosition` (`labelPlacement.ts`) is a hyphenated string,
`side-edge-align`, with two special whole tokens: `"center"` (dead center, no
edge) and the shorthand `"outset"` (= `outset-top-center`). `parseLabelPosition`
splits it into `{ side: "inset" | "outset", edge: "top"|"bottom"|"left"|"right",
align: "start"|"center"|"end" }`, defaulting side to `outset`, edge to `top`,
align to `center`.

`labelMoves` turns that parsed shape into **moves** (`LabelMove`). A move is a
direction in pixels, whether the label goes past the mark's edge on that side or
stays inside it, and a gap in pixels:

- **`"center"`** has no moves. The label is centered on the mark's box.
- **`outset`** is one move past the edge the string names, by `offset`. An
  `align` of `"start"` or `"end"` adds a move on the other axis that puts the
  label flush with that side of the box.
- **`inset`** is one move that puts the label's far side `offset` inside the edge.
  Its `align` adds the same kind of move on the other axis (`inset-top-start` is
  `offset` inside the top and `offset` inside the left).

On an axis with no move the label is centered on the mark. `seatOn` in
`labelNode.tsx` holds this rule for one axis: where the label's center goes, given
the two ends of the mark's box, the label's half size and the move. It is written
once over the arithmetic of the caller, so the claim reads it in values in σ and
layout reads it in pixels.

The label node lays its labels out about its mark's origin, so the constraints only
have to put the two origins at the same place. `relateToMark` picks the relation on
each axis by what the label is there:

- Where a label sits at a distance from an edge of its mark, it is beside the plot,
  so the relation is a `distribute` with `pitch(0, { at: "baseline" })`. The layer
  reads what a distribute seats as dressing.
- Where a label sits at the middle of its mark, or flush with its edge, it is part
  of what the mark is part of, so the relation is an `align` on `"baseline"`.

## Axis direction and the rotation convention

x always runs with the pixels. y runs either way: a continuous y grows upward and
others read top-down (see
[Axis direction](/internals/layout/passes#axis-direction)). A move is a direction on
the screen, so `"top"` is always the visual top and `"start"` on a left or right edge
is always the visual top too. The label node turns a box from pixels into its own
axis order when it lays it out.

A label's `rotate` option is authored as **literal screen-clockwise degrees**
(Vega-Lite's convention), and the label node draws it as SVG's rotation, so it
passes through unchanged.

## The label node

The label node (`LabelText`, `labelNode.tsx`) measures its text the way `Text`
does (`estimateTextDimensions`), and a label's box is its text's box rotated by its
angle. At a position string the box is beside the mark's box. A label the chooser
places is laid out centered on the node's local origin, and the chooser moves it.
Unrotated, it draws exactly as a `Text` of the same font: the
glyphs start at the box's left edge, on the baseline `ascent` below its top.
Rotated, the text turns about the box's center. A `Text` turns about its glyph
anchor instead, but once either box is placed the rotated text sits in the same
spot, because a rectangle's center is the center of its rotated bounding box.

It is its own node, not a `Text`, because a label holds state a placement may
write after layout, for each row: the angle its label is drawn at and whether it is hidden. A
transition moves it rigidly, as it moves a `Text` (`RIGID_SHAPES` in
`tween.tsx`). Every label node is filed by its node in `labelNodes`, so the
check a `firstFit` choice runs on a laid-out result reads each label's box
from there (`collectLabelBoxes` in `choice/score.ts`; see
[Choices](/internals/core/rendering#choices)). A label placed on the page
inside a coordinate space is placed only when it is lowered, so the check
does not read it. Nor does it read a label that is not painted, such as the
label of a hidden mark.

Its size is known before layout, so its claim (`resolveExtent`) is its box at
its base angle, as a `Text` claims its own box. A label
a position string seats beside its mark therefore takes room in the layer that
holds it, and a chart's box holds the labels that reach past its plot. A label
the chooser places is ink instead (`inkOn` on both axes): the claim walk runs
before the chooser, so it cannot know where that label lands. Ink takes no
room; the render grows the canvas to hold it on an axis it gives no size, and
warns when it draws past a canvas it does (see `drawnOverflow` in
`gofish.tsx`).

### Inside a coordinate space

A chart's label tier is inside its `coord`, but a label there is not seated by
the constraints of its position string: those would read its pixels, and its
gap, in the space's own units (radians round a clock). A label is not bent by
the space: it is placed (#952), on the page, against what its mark drew there.
So the layout sees it as a point at its mark's center (one `"center"` align,
and a box of no size), and it takes no room in the space: its content lays
out as it does with no labels.
Its node is given its mark (`mark`: the box of a ref to the mark, and the
mark's node) and the sides its position string seats it against, as moves
(`moves`, the same ones as outside a space). Here a move's direction is one of the
space's frame, and its edge is the outline the mark drew:

- `"outset-top"` (and `"outset"`) is one move, out of the top edge, past the
  outline by `offset`. On a polar chart the top edge is the outer one, so
  the move goes out along the radius.
- `"inset-top"` is one move toward the top edge, its far side `offset` inside
  the outline.
- An `align` of `"start"` or `"end"` adds a move toward that side on the
  other axis: flush with the outline for an outset label, `offset` inside it
  for an inset one. `"center"` adds none.
- `"center"` has no moves.

When the label lowers under a coordinate transform (`placeOnPage` in
`labelNode.tsx`), it starts at its mark's center, the center of the mark's box
in the space's frame. A move slides it from there along the coordinate line
its direction names: the frame line from the center along the move's
direction, which the transform maps to a curve on the page. The label follows
that curve until it leaves what the mark drew (its exit point), then goes on
along the curve's page direction at the exit point (`pageDirection`) until its
own half box, measured along that direction, clears the drawing by the gap.
An inset move stops the gap inside the exit point, the label's far side there.
Each move shifts the label by where it would put it from the mark's center,
so an align move adds its own slide along its own coordinate line, and
`"center"` sits on the mark's center. The mark's drawing is what its node
lowered in this render, the display items it returned, or for a group its
children's: `INTERNAL_lower` records every node's on the render session
(`drawn`), and the label reads its mark's there. The mark has lowered by
then, because the label layer's content, which holds the mark, lowers before
its labels, as the auto label color also relies on. A label is drawn unless
its space culled its mark: before its content lowers, the coord records the
marks it leaves undrawn (outside a framed window, or behind a solid that faces
away there) in the render session's `culled` set, and a label whose mark is
among them draws nothing. The set holds the ids of marks (`markIdOf`), so one row of a node can be culled alone. A mark that draws nothing of its own, such as a
`blank()` or a hidden mark, is not culled, so its label is drawn at its
center. The coord does not cull a label by its own laid-out box, which is not
where it is drawn.

So a bar bent round a spiral (`Coord.along`) with an `"outset-left"` label
gets its label just before the bar's start, along the spiral there, not
beside the middle of the bar, where a straight line from the middle would
leave it.

The exit point (`exitAlong`) is found on the page, with the mark's box in the
frame as its bound. The drawing is read across the mark: at each point of the
slide, along the frame segment through it that spans the mark's box square to
the move, mapped to the page. So a mark of several pieces (bars side by side,
a glyph, a column of dots) ends where its last piece ends, as its box does,
though the curve through its center may pass between its pieces; a single
piece is read where the curve crosses it. The search goes back from the box's
side to the last place with ink across it (a group's box can hold gaps), then
forward while the ink goes on (a dot is drawn at its own pixel size, past a box
that is only its point), then halves the last step. Steps are about half a
pixel on the page, whatever the frame's unit: each one is sized by how fast
the curve moves on the page there, so under `geo`, whose frame is in degrees,
the search runs in pixels too. A mark that drew nothing across its box is the
point at its center.

The clearance is local. The label clears the drawing along the curve's
direction from the exit point, not every part of it: a mark that bends round,
or a wavy bar whose edge rises beside the exit point, can come nearer the
label elsewhere than the gap. A label beside a wedge sits its gap past the
wedge's side at its own radius, and in a ring of wedges with little room
between them it sits on the next wedge, as an outset label beside a bar in a
row of bars does.

The auto label color asks whether the label sits inside its mark. Under a
coordinate transform the label's laid-out box is not where it is drawn, so
the page placement answers instead: the label is inside when none of its
moves takes it past the mark's outline (`labelOnPage` passes this to the
label's `fill`, and `sitsInside` in `elaborate.tsx` reads it). A mark with no
filled region still has no inside.

The labels a coord's content draws on the page are part of the coord's box,
as its guides are: `placedLabelsBox` in `coord.tsx` lowers the coord's
interior once through the identity, before the coord is placed, and reads how
far its labels reach (`itemsBox` in `displayList/reach.ts`). See [Flattening the Scenegraph](/internals/layout/coord-flattening).

Whether a page point is on the drawing is `itemsContain` in
`displayList/reach.ts`, which reads the items as `itemsReach` there does (the
reach a coord's box takes its labels' extent from): rects with their rounded
corners, ellipses, and paths, their curves cut into short lines by the same
path walker. A closed path is its geometry, filled by the nonzero rule; an
open path has no inside, so its ink is its stroke, the path widened by half
the stroke's width, butt at its ends. A text is its measured box, turned. A
point on an edge is on the drawing. The exit search reads the drawing
thousands of times, so a path's segments are filed once in a grid of cells
(`segmentGrid`): a point reads only the ring edges that cross its row and
the segments near it, which gives the same answer as reading them all.

So the same rule places a label on a wedge, a dot, a bar drawn as a stroked
line of a fixed pixel width, and a group of any of these, and no label reads
whether its mark embeds an axis. An outset label on a polar wedge sits its
gap past the wedge's outer arc. A label on a column of dots along the radius
clears the outer dot; beside the column, it clears the angle where the column
ends, which is where its inner dot ends, so it sits a little more than the gap
from the middle dot.

Through the identity the slide is a straight line and a mark that draws its
box leaves it at its box's side, so the moves put the label where the
constraints seated it (`placedText.test.ts` checks every position string).
With no coordinate transform the label is drawn at its seat directly: there
the layout's frame is the page, and the seat is already against the box.
Where the transform folds a step to a point (the center of a polar space,
along the angle), there is no direction, and the move's own direction is kept.

An axis's tick label under a coord is placed by the same rule: its mark is
its tick, a segment, and its one move runs along the tick, `LABEL_TICK_GAP`
pixels past it (`axes/coordGuides.tsx`). A tick is not bent along its
coordinate's line: it is drawn straight on the page, along the direction that
line takes at the tick's point (at the center of a polar space, where the
line is a point, the direction it would take). Its frame is the page, so its
label slides along it there, through the identity. The guides need that point
before the tick is drawn, to drop labels that overlap, so they place the
label against the segment the tick will draw and hand the label its page
point (`at`). An axis title is not placed against a mark: it sits past the
tick labels of its whole axis, and its page point comes the same way.

The room a label takes is claimed on the page, where it is drawn: the coord's
box holds it (`placedLabelsBox`, above), not the space's frame.

## Placement strategies

`placement` takes a position string, or a value of the `Placement` family
(`families/placement.ts`): `Placement.around()`, `Placement.along({ at, side, orient })`,
`Placement.start()`, `Placement.end()` and `Placement.interior()`. A strategy reads the
target's `outline` geometry (see
[Layout Calculation](/internals/layout/passes)) and proposes candidate spots,
best first (`strategies.ts`):

- `around` takes the outline's extreme point in each of eight screen
  directions (Imhof's order, upper right first), and puts the label's box
  just past it, touching from the side the direction points to. Tied points
  form runs along the outline; a run stands for its middle (a ring that ties
  all the way round, like a bar thinner than the tie tolerance, has no ends,
  so it stands for the middle of its span across the direction), and of several
  runs (the two arm tips of a C facing right) the one nearest the middle of
  that side of the box wins, then the upper one.
- `along` takes spots on one outline: at `at` (a fraction of its length, its
  start, middle or end, or a named part such as a box's `x-max` edge), then
  sliding away by 3 px steps, nearest first, trying every listed side at a
  spot before sliding on. A level label beside the outline is moved off it
  along the side's normal until its box clears the outline; a sloped one is
  turned to the chord across its width, and skipped where the outline
  strays from the chord by more than 0.3 of its height. `above` and `below`
  have no spot where the outline is steeper than about 75°.
- `start` and `end` put a level label just past the first or last point of
  an open path, on the side the path heads.
- `interior` takes the spots inside a filled closed outline where the label's box
  (with 2 px padding) can grow largest: the room at a point is the scale at
  which the box centered there first touches the outline, its smallest
  weighted L∞ distance to an edge. A coarse grid finds the best cells and
  halving steps refine them. Only spots where the box fits at its own size
  are candidates. The edges are filed in a grid of cells sized to the
  label, and the room at a point reads the cells around it ring by ring,
  stopping once no unread edge can be nearer.

A strategy that needs geometry the target lacks is an error that names it
(`Placement.interior needs a filled region; connect has an open one`). A
polygon with fill `"none"` has a closed outline but no filled region, so
`interior` is an error on it too.

`labelPlace` (`placeStep.ts`) is a private elaboration target like
`overlap`: the solver never sees it, and `applyConstraints` runs it after the
solve and after `overlap`, when the labeled marks are placed and their `ref()`
stand-ins can be read. It reads and writes in pixels through each
placeable's unoriented node (`rawPlaceable`), and reads a placed node's
outlines with `placedOutlines`, as `enclose` does. The labels of one `.label()`
call share one `group`: an identity made once per call, where the call is
recorded (the mark modifier's `bind`, an operator's label state, so a call
read back by `fromJSON` too), so two calls with the same accessor are two
calls. Every call of a chart is placed in one run, in the chart's label layer,
so the area they keep to is the chart's content: the plot area inside the
axes. A call's `start` and `end`
labels are placed first, each kind on its own (see below); the rest are
taken in data order, and each takes its first candidate that stays
inside the area the layer was given (`[0, size]` on each axis, so labels stay
off the axes around the plot) and whose box, grown by 1 px, covers no
obstacle. The strategies yield their candidates lazily, so the chooser stops
computing at the first free one. The obstacles sit in a uniform grid (`collide.ts`): the labeled
marks of the layer, as the ink each draws (the inside of a filled closed
outline, and the band its stroke `width` draws along every outline, open or
closed, so an unfilled closed outline is only its band), the label's own
mark as its outline's band only (so a label may sit inside its
region, and a label `"on"` a path may cover it), the labels placed so far
(by this step, or by the solve for a position string; a hidden one takes no
room), the labels of the charts inside the layer's chart, and the call's
`avoiding` nodes, read through fresh refs made once per call (`nodeRefs.ts`,
shared with `enclose`; a `selectAll` in `avoiding` is resolved where the
call is recorded, against the chart's named layers). A label with no free candidate is hidden: it draws nothing and
its box is empty at its mark's center. A `start` or `end` label has one
spot, past its path's end: the labels of one call whose boxes overlap in x
there slide apart vertically, a run at a time (`dodgeVertically`,
directlabels' `last.qp`), and labels apart in x keep the heights their ends
want. Each is then tested against the same obstacles as any label, and one
that covers an obstacle is hidden and counted. The area the layer was given
does not hold them: a path's end is where its label goes, often past the
area (a line chart's end labels take the margin), and the labels join the
layout's box. The angle, the box and whether it is hidden are written into the label node, by row
(`GoFishNode.seatRows`), so a sloped label's box is its turned box. The render prints one `console.info` naming how many
labels each call hid (`reportHiddenLabels`, from `gofish.tsx`).

The chooser runs in three steps. `readInput` reads the laid-out nodes into plain
values: each mark's place, the outlines, and the size of each text. `choose` places the
labels from those values alone. Then the result is written into the label nodes. A
re-run with equal values takes the last result.

Its time grows with the number of labels. Marks of one shape and size share one list
of outlines, about their own origin (`GoFishNode.geometry(row)`), and one small grid of
the pieces of their ink (`drawingPieces`), so a mark in the grid is that shape and a
place (the `"drawing"` obstacle). The points a strategy reads off a shape are found
once. In a crowded chart most candidates touch a mark, and the test stops at the first
thing it touches. An upright label is tested by its box before its corners are needed
(`LabelArea`).

A position string never goes through the chooser, so it places exactly as
before. With no `placement`, the default comes from the target's node
definition (`labelPlacement`): `ellipse` gives `Placement.around()` and `arrow`
`Placement.end()` by convention; a connector (`line`, `ribbon`) and a `polygon`
give `"outline"`, which the chooser reads from the outline the mark draws
(`placeByOutline`): `Placement.end()` for an open path, `Placement.interior()` for a
filled region, `Placement.around()` for a closed outline with no fill. A mark
that draws no outline (a ring an inset emptied) has nothing to describe,
so its label is hidden, and the note does not count it. Anything
else gets `"outset"`. Inside a coordinate space that is not linear (a polar `coord`),
outlines are not on the screen yet, so a default falls back to `"outset"` and
a strategy written out is an error that cites #1201. Before that, a strategy
is checked against the `Placement` family with `checkStrategy` (an unknown kind,
an undeclared param or a value out of bounds throws the validator's own
message). The family's kinds and params are declared once in `STRATEGIES`
(`descriptors.ts`), which also gives the wire form, the Python `Placement`
module, and the docs; a label's `avoiding`, `halo` and `background` are
`LABEL_OPTIONS` fields (see [Frontend IR](/internals/frontend/serialization)).

## Auto-color

When a spec omits `color`, `autoLabelColor` picks one when the label is drawn,
from the style its target painted. The label layer is a ring whose content, which
holds the target, paints before its labels, so the target has lowered by then. Nothing
reorders a ring's children: the content's own `.zOrder()` moves to the ring with its
key (`wrapPreservingIdentity`), since it orders the content among its own siblings,
and the label's nodes have no names, so no z constraint can reach them. Each lowering
records, as `GoFishNode.paintedStyle(row)`, the style of the first own item of the node, or of that row of it, that
puts down paint (a fill or a stroke). An own item with no paint of its own, such as a
scaled box's `group` or a compositor's `composite`, is skipped, so a label
on a compositor gets the plain fallback below. Every `layout()` clears it, so it is
never left over from an earlier render. The label reads the drawn style (a
categorical swatch, a gradient's `scaleFn(value)`, a literal, at the opacity it was
drawn with), not a re-resolution of it.

The color is chosen once, at lowering, from that style at rest. A `live()` fill or
opacity that changes at paint time is not followed, and neither is a paint-time
animation's fade: the label fades with its mark. The page is assumed white, whatever
background the chart is shown or exported on. The color math lives in
`autoLabelColorForStyle` (`autoLabelColor.ts`) and runs on the color a renderer
paints: clipped to the sRGB gamut and rounded to 8 bits per channel.

Whether the label is inside is read from where it landed: its center is inside
one of its target's filled closed outlines. Inside an unfilled one the page shows
through, so it counts as outside. So a `"center"` label on a C-shaped polygon,
whose box center falls in the C's opening, is colored for the page, and a
`Placement.interior()` label for the fill.

The label is read against the color directly behind its glyphs. That is the white
page, under the target's fill when the label is inside, under the label's
`background` box when it draws one, under its `halo` when it draws one, each
composited over the ones below it (culori's `blend`). The halo counts because it is
the stroke the glyphs sit in: the text is read against it, whatever lies under it.
The fill counts at the style's `opacity` times its `fillOpacity` times the fill's own
alpha, so a streamgraph's ribbons at `opacity: 0.8` are read at their lighter seen
colors. Overlapping marks under a translucent one are not composited.

A pattern fill counts as its `background` (`visiblePaint`), since that is the
color over the whole tile; the unit's ink is not composited. A pattern with no
background adds nothing, so the label is read against the page.

The label is white or a dark color, whichever has the larger APCA contrast |Lc|
against that backdrop. A tie goes to the dark color. Inside the shape, the dark color
is a near-black tint of the fill's own hue (CIE LCh, D65; a gray fill has no hue, so
its tint is a near-black neutral). Outside, it is a darkened tint, at a fixed
lightness, of the hue and chroma of the target's ink: its fill, or its stroke when
the fill puts down no paint (a line, or a `"transparent"` fill). That names the
series the label belongs to; on the bare page white has no contrast, so the tint
always wins there. The tint reads the ink itself, not its composite: the ink's hue
and chroma name the shape's series at any alpha.

The contrast is APCA (APCA-W3 0.0.98G, the WCAG 3 candidate), as `apcaContrast` in
`colorModes.ts`: colorjs.io's implementation, vendored so the library does not pull
in the rest of colorjs.io. APCA rather than a lightness cutoff or a WCAG 2 ratio,
because mid-tone fills are where the two candidates are close, and there APCA tracks
readability better: Tableau green `#59a14f` scores Lc 64 with white text and 45 with
black, while WCAG 2 would pick black.

A fill or stroke that puts down no paint (`none`, `transparent`, alpha 0) or is not
a parseable color (`currentColor`, `url(#…)`) is not there: it adds nothing to the
backdrop, and with no ink the dark color is a plain `"black"` (inside) or
`"#333333"` (outside).

## Multi-label and typography options

Repeated `.label()` calls on the same node **append**: `GoFishNode.label()`
pushes onto an array (`(this._labels ??= []).push({ accessor, ...options, group: call })`),
so `_labels` is genuinely a list of independent specs, each with its own
accessor, position, and styling — not a single mutable slot. `LabelOptions`
carries one `font` (a literal `{ size, family, weight, style }` or a
`TextStyle` value) beside `placement`/`color`/`offset`/`rotate`. The
elaborator resolves it with `node.font(spec.font, DEFAULT_STYLE.dataLabel)`:
a text style is read through the `font` ranges of the scopes around the
labeled node, and a literal font is filled in field by field from the
`dataLabel` style. The label node measures the resolved font for its own
bbox, so the font affects layout correctly. `halo` (a white
text outline, SVG `paint-order: stroke`) and `background` (a filled box) are
drawn by the label node and count in its box. `minSpace` — the old overlay path's fit-heuristic knob for
`shouldShowLabel` — has no elaboration-era equivalent and was dropped: a real
`Text` node doesn't need a hint about whether it fits, it just occupies the
space it measures.

## What this replaced

The former bespoke pipeline is gone:

- `src/ast/labels/renderLabel.tsx` (`lowerLabelItems`, the render-time overlay
  lowering) — deleted.
- The heuristics in the old `labelPlacement.ts` — `inferLabelPosition`,
  `calculateLabelOffset`, `getLabelTextAnchor`, `shouldShowLabel` — deleted;
  the file now holds only the pure, render-agnostic `LabelPosition` parsing and
  `resolveLabelText` (accessor resolution) that the elaborator calls.
- `GoFishNode._label` (a single optional `LabelSpec`) became `_labels` (a
  `LabelSpec[]`, internal-only), and `GoFishNode.resolveLabels()` became the
  module-level `resolveLabelTargets` in `elaborate.tsx`.
- The mark-level boolean `label: true` option on `rect`/`ellipse`/`circle` and
  its `valueLabelItems` lowering — deleted outright (#741 stage 2); every
  caller that used it (`Treemap`, `CircleTreemap`, `BarStackedWithLabels`, and
  their Python mirrors) migrated to
  `.label(field, { placement: "center", color: "white", font: { size: 12 } })`.

`.label()` itself, and the operator-level boolean shorthand (`label: false` to
suppress a group's inherited label — used by `Ribbon`), are unaffected: they
are a different, live mechanism (see
[`.label()` on operators](/js/api/core/mark#operator-label)) that sits above
this pass, not a remnant of what it replaced.
