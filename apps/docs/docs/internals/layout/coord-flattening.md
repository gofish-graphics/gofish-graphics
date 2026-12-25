---
title: Flattening the Scenegraph
section: Layout & Rendering
order: 51
group: Layout
status: draft
covers:
  - packages/gofish-graphics/src/ast/coordinateTransforms/coord.tsx
  - packages/gofish-graphics/src/ast/coordinateTransforms/axisEnds.ts
  - packages/gofish-graphics/src/ast/coordinateTransforms/bake.ts
  - packages/gofish-graphics/src/ast/coordinateTransforms/coordinateMap.ts
  - packages/gofish-graphics/src/ast/coordinateTransforms/operand.ts
  - packages/gofish-graphics/src/ast/coordinateTransforms/along.ts
  - packages/gofish-graphics/src/ast/coordinateTransforms/envelope.ts
  - packages/gofish-graphics/src/ast/coordinateTransforms/spiral.ts
  - packages/gofish-graphics/src/ast/coordinateTransforms/geo.ts
  - packages/gofish-graphics/src/ast/coordinateTransforms/cut.ts
  - packages/gofish-graphics/src/ast/paintOrder.ts
---

# Flattening the Scenegraph

The `coord` operator wraps a subtree in a non-Cartesian coordinate system — polar,
clock, wavy, and friends. To make that work, `coord` does something the rest of the
layout pipeline never does: it **collapses its entire child hierarchy into a flat
list**. This page explains why, and how the bake (`bake.ts`) does it.

## Why flatten at all?

Everywhere else in GoFish, structure is meaningful. A `stackX` places its children
_relative to each other_; a frame offsets its child _relative to itself_. Position is
expressed as a chain of nested, relative transforms.

A coordinate transform breaks that model. Mapping a point into polar space is a
function of its **absolute** position — its final `(x, y)` in the coordinate plane —
not of where it happens to sit in the operator tree. A rectangle two stacks deep and a
rectangle at the top level are mapped by exactly the same rule. The graphical operators
that produced those positions are, at this point, irrelevant: their _only_ job was to
decide final positions, and they have finished.

So before `coord` can apply its transform, it needs every descendant expressed in one
shared, absolute frame. That is what flattening produces.

::: gofish example:internal-scenegraph-flatten hidden
:::

Each leaf in the flattened list carries the **sum** of every `translate` and the
**product** of every `scale` on the path from `coord` down to it. The intermediate
`stackX` / `stackY` nodes are gone.

## How the flatten works

The flatten is an ordinary depth-first recursion that threads two accumulators —
a cumulative translation and a cumulative scale — down the tree:

```ts twoslash
type Transform = { translate?: [number, number]; scale?: [number, number] };
// ---cut---
// Going down one level: add this node's translation, multiply its scale.
function descend(
  parent: [number, number],
  parentScale: [number, number],
  node: Transform
): { translate: [number, number]; scale: [number, number] } {
  return {
    translate: [
      parent[0] + (node.translate?.[0] ?? 0),
      parent[1] + (node.translate?.[1] ?? 0),
    ],
    scale: [
      parentScale[0] * (node.scale?.[0] ?? 1),
      parentScale[1] * (node.scale?.[1] ?? 1),
    ],
  };
}
```

When the recursion reaches a **leaf** or a **bake boundary**, it emits one draw
entry for the node at the accumulated transform. A boundary is a node that lowers its
own subtree (`GoFishNode.isBakeBoundary()`, described under the root bake below): a
relational node (`connect`, `tween`), a `box`, a compositor, an `enclose`, an `arrow`,
an `offset`, a nested `coord`, or a node with an `effect`. Other internal nodes recurse
over their children, so the whole tree bottoms out into a single flat array.

The recursion does **not** visit children in raw array order — it orders them first
with the very same paint-order rule the root bake uses (`orderChildrenForPaint` in
`paintOrder.ts`). This is what makes `zOrder(-1)` (and z constraints) take effect
**inside** a coordinate transform. It was left out for a long time — the coord-local
flatten walked children in array order, so a gotree link's `.zOrder(-1)`
(links-under-nodes) was silently a no-op under `coord: Coord.polar()`
([#676](https://github.com/gofish-graphics/gofish-graphics/issues/676)). Ordering is
LOCAL to each layer, exactly as in the root bake (below): `coord` bakes its children
with the same `bakeChildren` a translate-only boundary uses, so the two cannot differ.
They once did: `coord` had its own flatten (`flattenLayout`), which stopped only at
relational nodes and `box`, so a filtered `layer` or a compositor under a coord was
flattened through and drew its children unfiltered and uncomposited.

### How a layer orders its children

`orderChildrenForPaint` orders only a node's **direct** children. It never reaches into
a grandchild: each walk recurses one node at a time, and the child orders its own
children when the walk gets there. Without constraints, children paint in `(zOrder,
index)` order, so a numeric `.zOrder(n)` compares a child only with its siblings.

A `zAbove(a, b)` / `zBelow(a, b)` constraint declared at a layer L becomes an edge
between two children. It is resolved once, when L orders its own children, and before
any of L's descendants is ordered. Every node inside L that carries the name `a` or
`b` is an operand. For each pair of operands, the resolution follows the two paths
down from L to the node where they part, and records an edge between that node's two
children that hold them. If the operands lie in different children of L, the edge is
between those two children of L, each ordered as a whole. If they lie in the same
child, the constraint is pushed down to the node below where they part. A name that
names a child itself means that whole child.

The node where two operands part can be any node, not only a plain layer: a `coord`,
an `enclose`, an `arrow`, or a `box` layer. So every place that paints a node's
children gets their order from `orderChildrenForPaint`, never from the raw children
array: the bake walks, `coord`'s own lowering, and `bakeChildren` (behind `box`, and
behind `lowerChildrenOffset`, which `enclose`, `offset` and `arrow` share). A constraint pushed down into
any of them takes effect there, and a boundary that declares its own constraints (a
`box` layer's `.relate()`) resolves them when it orders its children. Before
[#982](https://github.com/gofish-graphics/gofish-graphics/issues/982) settled this, a
`coord` or `enclose` lowered its children in array order, and a constraint that parted
inside one did nothing.

The compositors (`union` / `intersect` / `subtract` / `exclude` / `atop`) are the one
exception, and the operator defines it. A compositor paints one result combined from
its operands, in the order the operation reads them (`subtract` removes the later
operands from the first; `atop` draws the later ones over the first), so the index of
a child names its role, and there is no paint order between them to change. A compositor calls `assertNoPaintOrder` instead, which resolves the
compositor's own constraints and throws, naming the constraints, if any z constraint
parts at it. The relational nodes (`connect`, `tween`) paint none of their children
(their children are refs, which draw nothing), so they never ask for an order.

Names are looked up with the same rule as every other name (`lookupName`; see
[Names and scoping](/internals/core/names-and-scoping)): the nearest level that has
the name, and every match at the closest depth there, never into a `createMark`
component. A name is plural, so a z-order operand takes every match. So an operand
inside a `spread` or a `box` layer is found when nothing closer has its name, a
deeper node of the same name is not, and a constraint never reaches past the
nearest component around L. Only matches inside L count.

An operand a `.relate()` bound is looked up from the layer that bound it, without
that layer's clause slots, so a node of the same name that a clause introduces is
not in its set. A match an elaboration pass wrapped stands for its wrapper, which is
what L orders.

This holds for a user's `zAbove` / `zBelow` and for the relational-mark default
(`zBelow(connector, operand)` in `layer.tsx`). The default names the operand itself,
so the connector paints under whichever child of the layer holds the operand, and a
nested chart's own relational line stays under its own dots, since that constraint is
declared on the nested chart and orders only its children.

Because a child paints as a whole, one child can no longer paint between two marks of
another. Asking for that, for example `zBelow(a, x)` and `zBelow(x, b)` with `a` and
`b` in one child and `x` in another, gives two edges in opposite directions, and the
sort throws an error that names both constraints. The fix is to make the marks that
interleave siblings, as the pulley diagram does with its ropes and wheels.

The sort itself is Kahn's algorithm. It repeatedly emits the smallest child that has
no unsatisfied edge left pointing at it, where "smallest" means lowest `(zOrder,
index)`. Ordering the unconstrained majority by `(zOrder, index)` is what makes the
result identical to the plain sort when there are no constraints at all.

The ready set is a binary min-heap, because a layer can hold tens of thousands of
children, and a re-sorted array would be quadratic in the number of children. The
heap makes the sort `O(n log n + edges)`.

Two design notes from the source worth knowing:

- **Translation undefined ≠ translation zero.** Flattening reads `translate?.[0] ?? 0`,
  but that `?? 0` is local to this accumulation. Elsewhere in layout, an _undefined_
  translate is a meaningful signal ("my parent may still place me"). Don't conflate the
  two.
- **`coord` runs the recursion at render time.** `coord` keeps its children for the
  layout pass, then calls `bakeChildren` inside `lower` to produce the flat list it
  actually draws, applying the coordinate transform to each entry.

## The root bake — flattening the _whole_ tree

`coord` flattens only its own subtree. There is also a **root** flattener, `bake`,
in the same file, which is what
render now consumes for the _entire_ chart (replacing the old nested `<g transform>`
recursion). `bake` flattens the whole scenegraph into one ordered list of
`DisplayObject`s — each a `{ node, transform }` draw entry at an absolute transform —
which the render entry maps over directly.

`bake`, `bakeSubtree` and `bakeChildren` share two rules:

- **Boundaries.** A node whose render is _not_ reducible to "translate its independent
  children" is a **bake boundary**: it emits a single `DisplayObject` and renders its
  own subtree internally. These are the space-remappers (`coord`), the compositors
  (`union` / `intersect` / `subtract` / `exclude` / `atop`), and the cross-child self-drawers
  (`connect` / `tween` / `arrow` / `enclose` / `box`, and an axis's `axisSpan`, which
  draws a divider between two `ref` stand-ins), plus any label-bearing node. So `coord`
  stays a boundary — `bake` never recurses _through_ a coordinate transform (which
  would compose a single global translate across a space remap); `coord` bakes its
  own children inside. The bake is **boundary-recursive**. (The
  boundary set is a string set today; replacing it with a node-declared flag is tracked
  in [#75](https://github.com/gofish-graphics/gofish-graphics/issues/75).)
- **Draw order.** Paint order is resolved **hierarchically** — per transparent layer,
  over its component-granular children — exactly as the legacy `layer` render did, NOT
  by one global sort. This is load-bearing: a `zOrder(-1)` (or a `zAbove` / `zBelow`
  constraint) is **local** to its layer — it orders a child behind its _siblings_, not
  behind the whole chart. A global flatten would regroup, e.g., all connectors before
  all marks across sibling layers (the pulley diagram and the connected-scatter line
  both broke this way, [#607](https://github.com/gofish-graphics/gofish-graphics/issues/607)).
  So at each transparent node `bake` orders its direct children with
  `orderChildrenForPaint` (described above) and only then descends into each child,
  which orders its own children in turn. Transforms still compose all the way to the
  leaves; only the _ordering_ is per-layer. This ordering
  is the shared `orderChildrenForPaint` helper — `coord`'s `bakeChildren` calls
  the exact same function, so draw order is resolved identically inside and outside a
  coordinate transform (one rule, not two copies).

**`bakeChildren` — the same flatten, reused by boundaries.** `bake`'s per-transparent-layer
children-flatten (the z-order resolution + transform composition) is factored into an
exported `bakeChildren(node, translate, scale)`, which runs `bakeSubtree(child,
translate, scale)` on each child in paint order. `coord` bakes its children with it,
and a compositor bakes each of its operands with `bakeSubtree` alone. Both flatten through every node that only places
its children, so a node whose lowering does more is a boundary
(`GoFishNode.isBakeBoundary()`: a type in `BAKE_BOUNDARY_TYPES`, or a node with an
`effect`): an `offset`, whose pixel shift is no translate, lowers its
child itself, or a `cut` slice's source would lose its shift. Both stop at a
hidden node no compositor reads (`.hidden()`): it draws nothing, so its subtree
makes no entries. The root bake never reaches into a compositor, so there a
hidden node is simply skipped; `bakeSubtree` asks the node's `visibility()`,
since under a compositor a hidden node still gives its shape. A pure translate-only boundary
(`box`/`frame`) calls it on its _own_ subtree, seeded at the
boundary's absolute translate, and lowers each returned entry at its baked absolute
transform. This is stage 6d of [#39](https://github.com/gofish-graphics/gofish-graphics/issues/39):
a translate-only boundary no longer composes its translate into a `toPixel` closure and
lower its children parent-relative — it bakes them to absolute coordinates through the
exact z-order-preserving path the root uses, so the two mechanisms can't drift. Only a
non-identity `scale` (which a flat list can't fold) still needs a `group` wrapper.

This root bake is the first step toward a serializable [display
list](/internals/core/rendering) (the render IR): once each draw entry is a
self-contained primitive rather than a `{ node, transform }` back-reference, the flat
list _is_ the display list.

## No orientation at bake time

The bake carries only translates. Layout already stored every node's geometry in
y-down pixels (a continuous y grows upward because its operators placed it that way,
see [Layout & Render Passes](/internals/layout/passes#axis-direction)), so a draw
entry is just `{ node, transform }` and every boundary lowers its children under one
composed `toPixel`. This replaced the #629 flip scopes: a `FlipScope` band per entry,
mirrored at paint, with special cases for chrome, fixed-pitch chains and relational
marks whose operands sat under a different scope (#657). A `connect` or `tween`
reads its operands' pixel geometry, so it needs no scope of its own.

## A coord's handedness

A coordinate transform is **math-handed**: it maps a point of its coordinate space,
whose y runs upward, to a point of the plane, whose y also runs upward (polar's θ is
measured counter-clockwise from 3 o'clock, geo's north is up). The `coord` node is
where that meets the canvas:

- Its interior has y direction `-1` (`axisDirection`), whatever the data type, so an
  interior layout runs in the coordinate space's own upward order and is stored, like
  everything else, in y-down numbers (`y = −coordinate y`).
- Its lower hands its interior `inPixels(transform)`, which reflects y on the way in
  and on the way out, so each warped primitive lands in y-down pixels. Its axes and
  grid lines (`axes/coordGuides.tsx`) are nodes laid out in its interior and lowered
  the same way, under and over its content.
- Its own box has the interior's direction too (`-1`: it is seated from its bottom,
  like a chart), so it reads and places its children through the ordinary node
  boundary (see [Axis direction](/internals/layout/passes#axis-direction)), and
  stores the plane origin (`contentOffset`) in that upward order.

## Fitting the subtree to the coordinate budget

`coord.layout` is a **scale scope**, exactly like the root fits content to the
canvas (gofish.tsx) — here the angular/radial budget plays the canvas role. Its
`fitAxis(axis, budget)` solves the coord's own σ on that axis with the
same scope fit the root uses (`ScopeRegistry.fit`). The coord is not a scope
of domains: unless it has `scales`, its content's values are local and their
domain is the one of the scope around it (`contentOn` reads it through
`sharedDomain`, which reads `KeyedDomains.scope`, widened and niced like an
axis over it), so repeated coords of one spec share it; a coordinate with a
declared `window` keeps the window. The shape a space reads (`operand`) is
fit to its room as a chart is fit to its canvas, in no scope around it.
σ comes from that claim (its children's claims overlaid, or the window's
width) against the
budget, so the children fill the ring, and, for a pinned axis, the map onto
the budget that its children share. A free child is seated at the scope's
`originPx`. A claim with no σ in it (a pie of literal angles) maps no data,
so it is not solved and the coord hands no σ down. A claim whose fixed parts
need more than the budget gets the fit's one fallback, as at the root. The
claim and the budget are in one unit, the coordinate's, since a mark sized in
pixels claims nothing in such a space
([Units of a coordinate](/internals/core/underlying-space#units-of-a-coordinate)).
On a coordinate not in pixels the budget is all the space has (a full turn),
so it is a limit, and gaps and sizes that need more warn in that unit, each named
(`overBudget` in `layoutWarnings.ts`). On a coordinate
in pixels it is not: the coord's box grows to hold what it draws, as an
unsized canvas does.

The fit departs from the root only where the coordinate space's domain has
structure that layout must keep. The transform declares it per coordinate,
as the `traits` of each entry of its `coordinates`, a record keyed by trait
name. `HasEnds` and `HasCycle` are named as a column's traits are
(`ColumnType` in `schema.ts`), and state the same facts. `HasEnds` is the same
record. An axis's `HasCycle` holds its `period`, since the space may show less
than one turn, while a column's one turn is its domain. `HasZero` is the axis's own. A column says it has no zero
through its unit's `difference`. Each trait is an independent fact, and `fitAxis` reads nothing else. An axis with no traits (both axes of `linear`,
`wavy` and a fitted `geo`) may shift and scale, so it fits as the root does: the
claim's low edge sits at the box's low edge (`originPx = claim.descent(σ)`), and
a pixel offset inside it is taken up. `polarPreset` declares θ
`{ HasCycle: { period: 2π } }` and r `{ HasZero: {} }`. It also declares that
the transform belongs to the polar family, `polar: true`, which petals and the
arc sampling of a warped box (`coordUtils.ts`) read; the fit does not.

**`HasCycle`: data 0 at the baseline angle.** A periodic axis (one period is one
full turn) has its 0 at a fixed angle, θ = 0 of the transform, which is the
`baselineAngle`. Its scope seats data 0 at its start, `originPx` 0. The root's
seating would rotate any range that does not start at 0 back to start at the
baseline angle, and a stack centered on 0 (a diverging schema) would lose its
centering. The rule holds for every polar coord, full circle or partial arc. σ
is unchanged: it still fits the whole claim, `[min, max]`, to the angular
budget, so a full circle stays exactly full whatever the range, and only where
the range sits on it changes. On a partial arc a range below 0 therefore runs
back past the baseline angle, out of the `[0, centralAngle]` sweep. The θ tick
ring already assumed data 0 at θ = 0, so ticks and content agree. A range that
starts at 0, like a pie's, does not move. The rule is a property of the scope,
so every reader of it agrees (the children's frame and the scope dump): `fitAxis` passes it to `solveScope` as the scope's
`dataZero: "start"`, and `solveScope` seats data 0 at the box's low edge.

When the angular budget equals the period (up to rounding), the axis is a full
turn (`isFullTurn` in `dims.ts`). An angular spread can then reserve a gap across
the seam. A partial arc still has `HasCycle` for its baseline, but its ends
are distinct.

A line or a ribbon closes on such an axis when the key it runs along is a loop
(`isLoop`). The shape form (`band.tsx`) runs along its own `x`. A connector
(`connect.tsx`) runs along the key of the flow, so it closes when the axis draws
that key (`parameterAxis`), and it then goes around in the key's order. One
ordered by another field is open, whatever its values are. A connector over a
plain `selectAll` has no key, and reads its marks in the order the flow laid them
out, so it closes over the levels of a loop and not over numbers. For numbers,
one period must also be one turn (`GoFishNode.isOneTurn`, which both forms ask):
a chart that states a domain of two periods draws an open line. The shape form's
type depends on the answer, since a closed curve claims the whole turn, so it
first asks in the type walk, of the domain the axis is given
(`GoFishNode.turnShown`). A closed one goes around the turn that domain states:
from 90 to 450, not from 0 to 360. An open one claims only its rows.

A mark that reaches a whole period has its two ends on one line too: a sunburst's
root all the way around. That line is inside the region, so it is no part of the
outline (`closedByCycle` in `lowerHelpers.ts`), and the mark is drawn as the ring at
each end of the other coordinate. A ring that the space maps to one place (a
disc's inner one, at the pole) is a point and is left out.

**`HasEnds`: which values the axis can hold.** The fit does not read this one. It
is the record a column of numbers declares its ends in, and it says that nothing
on the axis is past them: a ternary space's shares end at 0. The coord checks it when it reads its content's type
(`checkLengths` in `axisEnds.ts`). A size is drawn from 0, and 0 of the data is 0
of the axis, so a mark whose size reads a negative value is an error there. A curve is judged
by its rows' values (`rowHull` on the node), since a smooth one can swing past
them. Each value may be past an end by a rounding error of the largest number on
the axis (`inEnds` in `ends.ts`). Only what is measured from 0 is checked. A
position is not, since the fit places the range it is in on the axis, and
neither is a glyph, or a mark in a slot of its own. Only the marks are judged,
not what holds them: a stream centered on its middle reaches below its 0 with no
part below 0, and it is legal. A ternary point is written in shares, which the map
divides by their sum, so its shares are checked where the point is written
(`pointOnAxes` in `dims.ts`). Geo's latitude ends at ±90 as well, but its
projections handle a point past it in their own ways, so it declares no ends yet. An angle turns both
ways and has none. A polar radius has none either: it is fitted to the data, so
the center is the low end of the axis. For bars from -10 to 20, the center is
-10 and 0 is a ring.

**`HasZero`: literal offsets are distances from 0.** On an axis whose 0 is a
fixed point (the polar center), the content's data starts at 0, whatever
value it starts at: a radius of 30 to 90 runs from the center, with no hole the author
did not ask for, as on an axis with no traits. A literal pixel offset, though,
stays a distance from 0 instead of being taken up, so a ring moved out with
`.translate({ y: 50 })` keeps a 50 px gap to the center. The claim alone cannot
tell the two apart, because a pixel offset moves the claim (`offsetExtent` in
`positionNode.tsx`) and the root seats by the claim's low edge. The type can:
a pixel offset moves no data, so the type's low end is where the data starts.
`fitAxis` fits the hull of the claim and the point at that data start
(`hullExtent`), and seats by the hull's low edge as the root does. An offset
outward leaves the data start as the hull's low edge, so the gap is inside the
budget and σ fits the rest. An offset inward, or a mark's own pixel box below
its datum, reaches past the data start; the hull's low edge is then the
claim's, so the content is moved out until it starts at the center, as on an
axis with no traits, since nothing can reach below 0.

The
coord's type is its children's overlay, kept for its own scope; upward it
reports nothing on either axis, like every σ-scope root: to its parent it is a
pixel box, and an explicit `w`/`h` sizes that box as it sizes a layer's (a
`Frame` with a `coord` forwards its dims, #535). The box holds the outlines
drawn inside it: a stroke is in pixels while the interior is laid out in the
space's coordinates, so the box it measures from its content is widened by
the largest outline inside it (`outline`, read once per claim pass; see
[Overview](/internals/layout/passes)). The search goes into a space nested
inside it too, whose box is in the outer space's coordinates, not pixels. The content box it widens must be exact
for that to hold: the box is measured by sampling the warped edges of the
content's coordinate box (`computeTransformedBoundingBox`), and samples fall
between a curved edge's extremes (a disc sampled every 7.2° misses its leftmost
point by 0.2% of its radius, enough to clip half of a 1.5 px outline there), so
each edge's extreme on each axis is then found exactly from its best sample by
a golden-section search. A space that frames a window it declares
cuts them with the rest of what the window leaves out. So its axes are its own to draw, and so are their titles, by
one rule for every space ([Axes under a coordinate space](/internals/frontend/axes#axes-under-a-coordinate-space)):
a polar chart's radial axis is the spoke at θ = 0, and its title is placed
at the spoke's middle, turned to run along it, past its tick labels. The title is the `axes` option's title,
else the axis's space's title, else the coordinate's name (`r`) (#621). An
axis that cycles gets no title by default: the ring's tick labels say what
goes around. One asked for sits at the ring's middle, halfway around from
where its data starts. A
coordinate space owns no cartesian axes, so it gets no second, cartesian
title. Only
DATA-bound channels consume these — a plain number bypasses both (see
`computeAesthetic`) — so a hand-sized (radian/pixel) mark is unaffected, while a
mark that says `w: datum(count)` (the θ extent) auto-fits. Because the coord is the
single σ-scale-root, an intermediate `distribute`/`nest` under it must NOT
re-root (it propagates the inherited σ: only a sized node solves, see
`solveLayerScales`); this is what makes a flat distribute confluent with any
nested grouping of the same data-driven children (see
[Layout & Render Passes](/internals/layout/passes)).

## Two budget rules: polar, and a space that lays out in data units

The paragraph above describes the polar family, where the budget is synthetic:
radians on one axis and pixels of radius on the other, with the data mapped onto
it. A `geo` space is not like that. Its coordinate units _are_ its data units —
degrees — so the map a child sees has to be the identity in degrees, with no
nicing, no zero included and no padding.

Rather than special-case that, a transform may supply two things:

- **`window`** — a data interval on a coordinate (an entry of `coordinates`)
  that REPLACES the union of the
  children's POSITION domains in `coord.resolveUnderlyingSpace`. A window is the
  frame the author asked for, not a summary of what happens to be inside it. It
  is only ever read as that window: whether a space frames itself is `fit`'s
  business, never a `window`'s presence (see below). A coordinate
  that is not a length on the screen also names the unit it is measured in
  (`unit`: `RADIAN` for polar's θ, `DEGREE` for geo's, `PERCENT` for
  ternary's; absent, pixels). Its guides tick by it when the content's unit
  has no steps of its own (see
  [Steps of a unit](/internals/frontend/axes#steps-of-a-unit)), and a mark
  sized in pixels has no length on a coordinate not measured in pixels,
  where its aspect lock compares nothing (see
  [Units of a coordinate](/internals/core/underlying-space#units-of-a-coordinate)).
- **`fit`** — given the coord's pixel allocation, its padding and the resolved
  window, it returns the budget the children lay out in, the transform from that
  budget to pixels, and the window's EXTENT in pixels under that transform.
  `geo`'s returns the window's span in degrees, and a transform that projects
  `windowMin + u` and scales the projected extent into the box with ONE factor,
  so the map keeps its aspect ratio. The extent is the measurement that factor
  came from, handed back rather than recomputed: `fit` measures the window on a
  24x24 lattice, because a projection curves in both axes and an extremum can sit
  strictly inside the window (Equal Earth is widest at the equator), which the
  boundary-only sampler `computeTransformedBoundingBox` uses by default would
  miss. Measuring the same window twice with two samplers gave two answers, and
  the framed box below was the smaller one.

The identity-in-degrees scale then falls out of the existing machinery rather
than being asserted: `fitAxis` maps the resolved domain (the window) onto
`[0, budget]`, and the window's width IS the budget, so the slope is 1. A coord
scope never nices (see `niceContinuous`), so nothing rounds the domain either.

A transform with a `fit` is also **framed**, and `fit !== undefined` is the ONE
test for that — used by the budget rule, by the box, and by the culling frame
alike, so the three cannot drift apart. Its box is the window's projected
extent — the `extent` its own `fit` reported — instead of the union of what its
children drew (so `layout` skips the per-child screen-bbox accumulation it would
throw away), and `lower` skips any
flattened item whose coordinate-space box lies wholly outside the budget — so a
chart of the Americas is not silently zoomed out to fit Asia. An item only
partly outside is drawn, and when the space declares its window on an axis
(`geo`'s `lon`/`lat`, `ternary`'s), what it draws through the space is cut
at the frame, the box of the window's image, wherever the coord sits: `coord`
puts that box on the transform (`frame`), and the resampler cuts every path
to it with the same cutter that cuts at a horizon (see below). Greenland is
cut at the right edge of the bird migration map, as d3-geo's `clipExtent`
cuts it. A mark placed at a point is not cut: it is drawn unless the item is
wholly outside the budget, as above. Where the frame is only the
budget the space fits its content to (no declared window, as a spiral's
turns), a mark past it is not meant to be dropped, so layout warns of it
(`past-frame`, see [the layout passes](/internals/layout/passes)). A label is not culled by its
own box, which is not where it is drawn: it is drawn on the page against its
mark, and unless the coord culled its mark, which it records before anything
lowers (see [Labels](/internals/frontend/labels)).

`layout` stashes the transform it resolved (the donut-hole shift, or the fitted
map) in a closure ref that `lower` reads, because a fitted map is a closure and
cannot ride `renderData` as the old `innerRadius` number did. `geo` memoizes its
`fit` on the pixel box, the padding and the window, so a re-render at the same
size hands back the SAME closure instead of a fresh one per frame.

A `ternary` space is framed the same way, with a window of `[0, 100]` on
each of its coordinates. How a space's coordinates sit in its box is one
map (`coordinateMap.ts`). The first two coordinates are the box's axes, in
order, since they are what the transform takes. A third coordinate is not
free, because the box has two dimensions: it declares itself as an affine
function of the box point (`of`, in data units), and the space then has one
linear relation among its three coordinates, the null vector of their
gradients. `ternary`'s `c` is `100 - a - b`, so the relation is
`a + b + c = 100`. Two coordinates are the identity case, with no relation.

Three places read the map:

- A point (`pointOnAxes` in `dims.ts`, where a `dims` bag is merged) is
  written in all three coordinates and scaled so the relation holds
  (`pointOf`). Shares in percent and raw counts both work. Its first two
  coordinates are then its box point. Under such a space the scope has no
  axis names of its own, only the `point` they are written in.
- A data `polygon` ring may list `[a, b, c]` vertices, placed the same way.
- The guides solve for the box point where two coordinates hold given
  values, and clip a line of constant coordinate to where every coordinate
  is in its range: an axis's range is the box's side, and the third's is its
  window.

A coordinate that is not an axis has no content laid out along it, so its
space is its window. That space is in the quantity its points were written
with, which the scope reports back to the coord (`wrote`), so its axis is
titled by the field bound to it, as the box's axes are. Its data-to-coordinate
map follows from the axes it reads, which must share a scale. Its `fit` is
affine: the unit triangle's two sides and height, scaled into the box with
one factor, so the triangle stays equilateral.

The axis and grid overlays `coord.lower` draws are the polar family's: they read
`domain` as (theta, r) and tile ticks across the angular budget. Under a fitted
space those would draw rings at 2π radians of longitude, so `lower` throws there
instead — a geo graticule is its own piece of work.

## A surface seen from one side

A projection may describe a surface the reader sees from one side, such as
the solids of revolution the Coord Solids stories build
(`stories/forwardsyntax/solids.ts`; the library ships no solids). It then has
two more parts besides `project`: `facing(p)`, positive where the surface
at `p` faces the reader, and `outline()`, the edge of the part seen, as points
of the window. `geo`'s `fit` hands both back in budget units, and `coord`
puts them on the transform it lays content out in (`facing`, `outline`).
Everything that draws through the transform reads them there, so no solid has
code of its own:

- The resampler (`adaptiveResamplePath`) keeps the source point of every
  sample. When the transform has `facing` or a `frame`, it hands the samples
  to `cutPath` (`cut.ts`), one cutter that cuts a path to a region and closes
  a closed path again along the region's edge. It cuts first to the part
  seen (`horizon`): a sign change of `facing` between two samples is found
  by bisection along the source chord, and only the runs that face the
  reader are kept. A closed path is joined back along the outline, as d3-geo
  joins a ring clipped at the edge of a globe, walking the outline the way
  the ring turns. A ring wholly behind draws the whole outline if it holds
  `outline[0]`, and nothing otherwise. Then it cuts what is left, on the
  page, to the frame (`frame`), the same way, joining along the frame's box.
  Grid lines go through the same resampler, so they are cut as content is.
- `lower` skips a placed mark (a leaf with no embedded dimension) whose center
  faces away, as it skips one outside the frame.
- `fit`'s extent is the lattice points that face the reader and the outline
  points in the window, so the frame is the part seen.

The sign is read only at the resampled points, so a path that dips behind and
back between two samples is not cut. This is a declared shortcut, noted in
`cut.ts`.

## A space built on a shape it reads

`Coord.along(path)` and `Coord.envelope(shape)` build their map from a shape,
and `Coord.spiral()` from its data units. All three use the same `fit`, with
three more arguments.

- **`operand`** — a transform may name a shape (`CoordinateTransform.operand`).
  `layer` turns it into a node and hands it to `coord`, which keeps it as its
  first child: it is resolved, laid out and placed like any child, but
  `ofContent` leaves it out of the content's space, extent and layout, and
  `lower` drops its display items, so it is read and never drawn. An inline
  shape is laid out in the room inside the padding, and its own data is fit
  with the coord's `fitAxis` under a scope of its own (`<key>:operand`), so a
  line chart used as a path is fit to the room as it would be drawn there. A
  `ref` is read where its target was drawn, with no padding, and the coord's
  `placedFromRefs` asks the claim walk where that target lands, so the coord
  lands on it. Its plot is then the target's box, where the `ref` stands in
  the coord's frame (`readOperand`'s `at`), and its plane is that box, y up
  from its bottom edge (`landsOn` in `fitInterior`): its content is not
  centered, and its box starts where the target's does. Like an `enclose`
  around refs, the coord is placed from refs, so the layer that holds it
  seats its origin at the layer's own, as the claim placed it, and not from
  the bottom of a band, as it seats a child whose y runs up (`seatOf` in
  `layer.tsx`).
- `readOperand` (`operand.ts`) hands `fit` the shape's outlines, in a y-up
  frame in its own box: the node's own outlines, or, if it has only a box,
  its children's, each moved by its translate. A point outline (a `blank`) is
  skipped. An image's outline is the edge of what is opaque in its picture
  (`shapes/imageOutline.ts`), so a coord reads an image as it reads a
  polygon. The picture's pixels are traced the first time any reader asks
  for its outline, once per `href`. A box that only stands in for a shape
  (`Outline.bounds`) is never read. When the stand-in says why the shape
  could not give its outline (`Outline.reason`: an image whose pixels cannot
  be read), and nothing else is left to read, `readOperand` throws with that
  reason.
- **`scopes`** — a function from a budget to the coord's position scopes
  solved at that budget: a spiral's `period` and `pitch` are in data units, so
  its map needs the slope of each scale, and the slope depends on the budget
  the spiral is trying. Solving a scope is pure, so `fit` may try several
  budgets.
- **`window`** is a getter, read only by a space that frames a data window
  (`geo`, `ternary`), so an ordinal axis under the others never asks for one.

None of the three scales its map. `placePlane` (`operand.ts`) moves the map
so its plot starts at the origin, and reports the plot as the extent and the
image of the budget rectangle (sampled on a 96x96 lattice by `planeImage`) as
`image`, what the window draws past the plot. A map whose lines bend at
corners gives them, and each line is sampled at them too: `along`'s band
reaches farthest at its path's corners, which a lattice over a long, winding
path falls between. For `along` and `envelope` the
plot is the shape's box, so the shape keeps its size, a pixel size in the
content stays in pixels, and the band past the path takes room past the plot.
A `spiral` has no shape: it bisects for the largest radius whose image fits
the room, so its turns stay round and its `y` stays in pixels.

`along` builds a band around a polyline (`pathBand`): y is the distance along
the miter normal to the left of travel, in a y-up frame. It has two maps of x,
and the coord picks one, in `fit`, by what its content holds on x (the `spaces`
`fit` is handed); everything in the coord, marks, labels, guides and the
window's image, goes through that one map.

- When x holds positions (a scatter's, a spread's slots, or lengths and
  positions overlaid), x is length along the path, with the ends extended
  straight (`at`). A line of constant x is the normal, so a bar of data height
  stands square on the path, marks at one x lie on one normal at every
  distance, and along a clockwise circle `along` is the clock. The budget is
  the path's length.
- When x holds lengths (bars measured from 0, a stack), each line at distance
  `d` is the path's offset curve, measured by its own length from the path's
  normal at its start (`lane`), so a unit of x is the same distance at every
  `d`, and a line of constant x leans where the path bends. On a piece of the
  polyline that line runs at `1 + d·c` per unit of the path, where `c` is how
  far the piece's two miters slide along it per unit (minus its turning), so
  its length to each corner is `cum + d·K` with `K` the running sum of the
  slides, and a point is found by bisection over the corners. A line that
  folds, inside a turn tighter than its distance, is measured by the length it
  draws, from a table per `d` (a few kept). The budget is the shortest line in
  the band, `0` to `width` out (lengths are convex in `d`, so a golden-section
  search finds it): the path is one of them, so the longest bar fits at every
  `d`.

x holds lengths when its resolved space has the `HasVector` trait
(`hasVector`, see [Underlying Space](../core/underlying-space.md)), which
`fit` reads from the coord's space and nothing else. `width` defaults
to the pixels the content takes on y, when it has no data there, and to 0
when the content holds nothing (an operator over no rows,
`GoFishNode.isEmpty`), so it draws nothing; with data on y, or marks that fill
their room on y (no `h`), it is required, since the room is the path's.

The path is read, not drawn, so its data are its own: the keyed domains walk
an inline operand as the root of a scope of its own (`SpaceDeclaration.operand`),
and its x never widens the content's.

`envelope` reads the shape's silhouette at 512 levels: each level is a
span from its left edge to its right, x runs across the span and y up the
levels; by `"area"`, the levels are respaced so equal steps of y hold equal
area. `spiral` sends `(u, v)` to radius `v + pitch * turns` at angle
`2π * turns`, clockwise from 12, with `turns = u / period`.

## Current limitations

The bake is still evolving. The source carries TODOs, and the surrounding
`coord` layout still carries some polar-specific assumptions. The angular extent is no
longer the bare `2π` literal it once was: `coord.layout` reads the **angular budget**
from the transform's `domain[0].size` (so `Coord.polar({ centralAngle })` gives a partial fan)
and insets the radial range by the transform's **`innerRadius`** (a hole measured in
pixels or as a percentage of the outer radius after padding; one with no room left
around it is drawn with a layout warning), building an `effectiveTransform` that shifts `r` by the
inner radius; the axis/grid renderers read the same budget instead of `2π`. What remains
polar-shaped is the assumption, in the no-`fit` branch and in the axis and grid
renderers, that axis 0 is angular and axis 1 radial. The
`connect`-as-boundary
rule is explicitly called a hack: `connect` is excluded from flattening so it can keep
rendering in coordinate space, where a cleaner design would have `connect` emit a child
path mark instead. A compositor under a curved coord composites its warped operands,
but its `bbox` is the box of its two warped corners, not of the warped region, so an
inverted mask or a painted fill there can be cut short. Treat this page as describing the _intended_ model — expect the
exact leaf rules to shift as the non-Cartesian coordinate work matures.

A `coord` node declares the space it opens (`GoFishNode._space`: its axis
names and its transform's type). The axis-scope pass (`resolveAliases`) hands
each node the scope it sits in, and that scope also carries the nearest
enclosing space that is not linear (`AxisScope.warpedBy`). A layout that is
only correct in some spaces reads it there: `scatter`'s `overlap` keeps
children apart in the layout frame, which is the screen only in a linear space,
so it throws under any other transform (#1002).

A coord with a size of its own on an axis, or with guides, has a plot on
that axis: its size of its own, or else the plot solved for its room
(below). Its window, what it fits to its plot (the image of its budget, or
a framed space's extent: a map's window, the shape it is built on), is
centered in the plot, and its box is the plot and all it draws past the
plot: its content, what its window draws past the plot, its guides, and
the labels its content draws on the page (`boxOnAxis` in `coord.tsx`), as
a Cartesian chart's box is its plot and its axes. So `w`/`h` measure the
plot, and the canvas grows by what is drawn past it. The coord's `padding`
is then only a margin the author asks for inside the plot, and it is 0 by
default: a disc of `w: 300` is 300 px across, and its guides and labels take
their own room around it.
`fitInterior` fits and lays out the interior and returns its window's box
and the box of all it draws; the labels' part comes from `placedLabelsBox`,
which lowers the interior once through the identity, since a label under a
coord is placed only as it lowers (`placeOnPage`). With neither a size of
its own nor guides, a coord is the tight box of its drawing (pie glyphs in a
scatter). Its guides are its own and those a chart in its content says
(`nestedGuides`, see [Axes](/internals/frontend/axes)): a chart that says
`axes` inside a coord gives the coord a plot as the coord's own `axes` do.
Before layout the solve measures those at the trial frame from the plans of
the claim walk (`plannedWindow`); after, they are read from the laid-out
boxes (`placedWindow`).

With a size of its own in pixels on both axes, the room is known in the
claim, so the coord fits its interior there, once, and claims its box, plot
and guides together; layout takes that interior instead of fitting it again.
This is what a sized layer does (`solveFixed` in `layer.tsx`). A coord over
a `ref` operand reads its shape where it is laid out, after the claim, so it
does not. The claim walk installs the walk's unit substitution, as the
layout pass does, since this claim lays a scope out.

With no size of its own on an axis, the plot is the largest whose box fits
the room (#1290), as a Cartesian plot gets the room less its chrome's reach
(`plotRooms`). That reach is not linear in the plot's size: the tick count
follows the length of the axis path and the labels sit around curves. So
`solvePlot` measures the box at a trial plot (`measuredInterior`) as a pure
function of the plot: the frame, its window's image, the image of the box the
content claims at the frame's σ, seated where the layout seats it (`claimImage`: content of a fixed pixel size,
such as a ring band wider than the room the plot leaves it, reaches past the
window), and the guides built before any content is laid out, an ordinal
axis's keys at the centers of equal bands. It measures the room first, and if that does not fit takes a
secant step per free axis, up to 8 rounds, keeping the largest plot that
fits. Then the content is laid out once, at the solved plot. Nothing is laid
out twice: the shape a space reads is laid out once, in the first room, and
its outlines scale with the room on the axes it fills (`operandIn`). The
labels the content draws are known only once it is laid out, so the solve
leaves them out, as a Cartesian plot's fit leaves out its data labels; one
that lands past the canvas is warned about (`drawnOverflow`).

A `coord` also tells the rest of the tree how it draws its interior
(`GoFishNode.drawInterior`): it maps a point through its coordinate transform, in
pixels, moved by its `contentOffset`, and is callable once it is laid out. Every other node only
translates its children, so it leaves the field undefined. A `ref` from
outside the space to a mark inside it reads the mark through this map, so it
sees the mark where it is drawn (see
[Name Resolution & Scoping](/internals/core/names-and-scoping)). The ref maps
the mark's box with `boundaryImageBox` (`coordUtils.ts`): the union of the
warped box's four edges, each found as `computeTransformedBoundingBox` finds
them, but without the polar center that box adds for a whole space.

A coord's own `w`/`h` may be a length (#1176 step 6): it is laid out in its
parent's room like any node's size, and a coord with a length size reports no
claim of its own (`resolveExtent` returns undefined), so its parent's room
decides it. Inside a coord, a percent on a coordinate that cycles is a share of
the space's sweep, in its own units (`SpaceDeclaration.sweep`, a clock's 2π
radians), which is known before layout. On any other coordinate it has no
room until the drawing is sized (a disc's radius), so it throws, and so does a
percent `padding` (#1238).

See [Layout & Render Passes](/internals/layout/passes) for how `coord` fits into the
larger pipeline, and [Authoring Coordinate Transforms](/internals/layout/coordinate-transforms)
for the transform interface itself.
