---
title: Architecture Overview
section: Overview
order: 10
status: draft
covers:
  - packages/gofish-graphics/src/ast/gofish.tsx
  - packages/gofish-graphics/src/ast/_node.ts
---

# Architecture Overview

This is the map. It sketches how a GoFish chart goes from a declarative description to
an SVG, and points at the essays that cover each part in depth.

## A chart is a tree

GoFish is **declarative**: you never tell it to draw — you describe _what_ the chart is,
and the engine works out the rest. That description is an **abstract syntax tree** of
`GoFishNode`s. Two kinds of node make up the tree:

- **Marks** — the things you can see: `rect`, `ellipse`, `line`, `ribbon`, `text`.
- **Graphical operators** — composition: `stackX`, `spread`, `layer`, `connect`,
  `coord`, and so on. An operator arranges its children; it has no appearance of its own.

The [fluent frontend](/internals/frontend/pipeline-syntax) —
`chart(data).flow(...).mark(...)` — is sugar. It
[desugars](/internals/frontend/pipeline-syntax) into exactly this tree, built
from the [mark](/internals/frontend/mark-factory) and
[operator](/internals/frontend/operator-factory) factories.

## Three passes

Rendering the tree is not one traversal but three, each answering a different question.
A node implements only the passes it participates in.

::: gofish example:internal-render-pipeline hidden
:::

**1 · Domain inference.** Before anything can be sized, the engine works out the data
ranges in play — the _domains_. GoFish distinguishes a node's
[underlying space](/internals/core/underlying-space) (is this dimension
continuous, ordinal, or undefined? — and if continuous, is it a _position_, a
_size_, or a _difference_, which since #586 are the three `origin` states of one
continuous kind). It does this in two walks over the tree. The first infers
each node's _type_ (its kind and data interval, with no σ in it); the second
infers each node's _size claim_ from its children's claims and the finished
types. The claim walk leans on the [piecewise-linear value algebra](/internals/core/pwl) to
track, symbolically, how each subtree's size depends on the scale factor — and to
prune subtrees that don't depend on it at all.

**2 · Layout.** With domains known, each node computes its size. Every continuous
scope solves its σ through the piecewise-linear algebra from its size claim; a `POSITION`
(pinned) dimension then also maps its data through `px(d) = σ·d + originPx`, while
a `SIZE` (free) dimension is placed by its parent at its baseline. Bounding boxes
([the bbox model](/internals/core/bbox)) are the common currency. After layout, a node can
also describe its shape beyond its box through a lazy `geometry()` (today only an
enclosing circle), which foreign layouts such as `pack` read (see
[Layout Calculation](/internals/layout/passes#shape-geometry-after-layout)).

**3 · Placement & render.** Final absolute positions are assigned, then the tree is
turned into pixels in two sub-passes: **lower** — walk the baked scenegraph and emit a
flat [display list](/internals/core/rendering) of positioned primitives in absolute
pixels — and **paint** — a single backend turns that IR into output (SVG today). No
shape emits SVG itself; each owns a `lower()` that describes it as a backend-agnostic
display-list item. A node's `effect` wraps its items in one filtered group, so it
filters the node's drawing as one picture and never moves a box. The live SVG backend is reactive — it runs through **SolidJS** — so
a chart can update without a full rebuild. The
[`coord` operator](/internals/layout/coord-flattening) is the notable special case: it
flattens its subtree into a flat, absolutely-positioned list before applying its
coordinate transform. A coordinate transform is parameterized
(`Coord.polar()`/`Coord.clock()` take `innerRadius`/`centralAngle`/`baselineAngle`/…) and may declare
**names for its axes** (polar `theta`/`r`, geo `lon`/`lat`), which marks use as keys of a
`dims` option and operators as a `dir`; a small top-down pass before layout gives those
names their meaning in the scope of the enclosing coord (see
[Pass 5.5](/internals/layout/passes#pass-5-5-axis-name-resolution)).
A second top-down pass, `resolveEmbedding` (a `GoFishNode` method wired into the
pipeline before layout), authors each dim's `embedded` flag — whether a coord
warps that axis's extent into an arc/wedge (point/line/area) — gating a mark's
own size on whether it is the same quantity as the position it sits at (see
[Pass 8.5](/internals/layout/passes#pass-8-5-embedding-resolution)).
Just before the claim walk, `resolveChoices` makes each `firstFit` node keep
the one alternative it draws: the first whose claim fits the room that holds
it (see [Pass 8.6](/internals/layout/passes#pass-8-6-choice-resolution)).

The placement pass treats every real node as a `Placeable`: it can expose its
dimensions, accept final placement pins, report whether an axis is already
data-positioned, and answer where a local anchor (`min`, `center`, `max`, or
`baseline`) sits inside its own box. That `localAnchor` method is what lets the
constraint solver express alignment and distribution as equations over sibling
boxes rather than as order-sensitive imperative writes.

**Chrome is just more tree.** Axes, legends, and axis titles are not privileged
render-time fixtures. Before layout, chrome elaboration rewrites each of them into
ordinary marks and constraints, in rings around the node that owns them — `Layer`-wrapped `Rect`/`Text` nodes seated by
`align`/`distribute`/`position` — so chrome flows through the same three passes
as the data marks. **Axes are recursive**: every node can render its own
resolved underlying-space type as an axis, so a nested grouping (a grouped or
faceted chart) renders one ordinal axis per level — an outer `lake` axis and a
per-facet `species` axis — each living at its own tree node, the way faceting
already nests. Each axis names itself off its own space's **measure** (a
continuous axis by its quantity names, never its unit; an ordinal axis by its
grouping field), so an axis title is derived from the data model, not a
syntactic hint. Which guide a scale gets follows from its kind: a scale with
positions (a space with an origin) gets an axis, drawn in place, and a scale
without them (color, or the lengths of a space with no origin) gets a legend
entry, drawn aside. The orchestrator
(`gofish.tsx`) makes the chrome take room: each chart claims its
content plus its chrome, whose shapes claim their sizes, so a parent lays out the whole
graphic and the render's `w`/`h` is the whole graphic, chrome included (#493,
#1032); there are no chrome margins around the SVG. See
[Axes](/internals/frontend/axes) (which also covers axis titles) and
[Legends](/internals/frontend/legends).

The full, code-level walkthrough of all three passes is
[Layout & Render Passes](/internals/layout/passes).

## Cross-cutting machinery

A few systems thread through every pass rather than belonging to one:

- **Contexts.** [`scopeContext`, `keyContext`](/internals/core/contexts)
  carry variable scoping and named-element tracking down the tree. Scales are
  not a context: a color scale lives on the scope that owns it, and the render
  session binds each paint to its scale ([Color scales](/internals/layout/color-scales)).
- **Coordinate transforms.** `polar`, `clock`, `wavy`, `geo` (and the internal identity `linear`) — pluggable
  mappings from one plane to another, applied during render.
- **Names & scoping.** Marks can be `name`d and referenced across charts via `ref(name)` (one node) or `selectAll(name)` (many);
  scoping is deliberately hygienic.
- **Perf instrumentation.** Each pass (and the paint path) is bracketed with the
  `src/ast/perf.ts` hooks that record per-pass timings and scene-graph size counters
  for benchmarking — zero-cost when off and dead-code-eliminated from the published
  build (see [Measuring the passes](/internals/layout/passes#measuring-the-passes)).

## Where to go next

- New to the layout model? Read [Layout & Render Passes](/internals/layout/passes).
- Curious about the type-level tricks? [Piecewise-Linear Values](/internals/core/pwl).
- Want the design philosophy? [Design Philosophy](/internals/design/philosophy).
