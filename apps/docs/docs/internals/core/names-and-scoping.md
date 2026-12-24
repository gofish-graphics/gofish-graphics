---
title: Name Resolution & Scoping
section: Core
order: 40
status: stable
covers:
  - packages/gofish-graphics/src/ast/_ref.tsx
  - packages/gofish-graphics/src/ast/constraints/nestedOperand.ts
  - packages/gofish-graphics/src/ast/constraints/relate.ts
---

# Name Resolution & Scoping

A mark gets a name with `.name(...)`. Something else then finds it by that
name: an operand in a `.relate()` callback, or a `ref("x")` inside one of the
clauses that callback returns. This page explains where a string name may be
used, how it is found, where the search stops, how a constraint uses a node
that sits deep inside another child, and in what order a layer evaluates the
clauses of its `.relate()`.

There are two kinds of name. A **string** (`.name("box")`) is a label. A
**token** (`.name(createName("box"))`) is an identity: a unique value that can
be passed around and used as the first step of a path. Tokens are looked up in
a global table and are not affected by anything on this page. Everything below
is about strings. A token's tag also answers to its string, so
`.name(createName("box"))` can be found as `"box"` too.

## Where a string name may be used

A string name is a variable of the layer that relates it. It may be used in
one place: a `.relate()` callback on a layer, either as one of the operands
the callback receives, or as a `ref("x")` inside one of the clauses the
callback returns. `GoFishRef.resolveLocalString` finds the relating layer
with `relatingLayerOf`, which walks up to the nearest ancestor that sits in
one of its parent's clause slots (`_relateClauses`, see below) and returns
that parent. A string `ref` with no such ancestor, a plain child or an operator
child written outside `.relate()`, is an error, and the message says to move
the ref into the enclosing layer's `.relate()`.

Tokens are exempt. A token is an identity, not a lexical variable, and it
exists to reach across component boundaries, so `ref(token)` (and a token
path) stays legal anywhere. Where a token ref sits outside `.relate()`, it
reads its target's position when it is laid out, so it must come after the
target in sibling order (#677). Inside a `.relate()` clause a token ref is
scheduled like any other (see below).

## One lookup for `ref` and `.relate()`

`ref("x")` and a `.relate()` operand named `x` use the same lookup, and a
singular use reads its one match (`one`). A `ref("x")` the author writes is
looked up in each round by `lookupName` in `_ref.tsx`, starting at the
relating layer. An operand is looked up once, when `.relate()` runs, from the
layer it is called on (`namesIn`, the same search at that layer's level for
every name at once), and it keeps the nodes it found.

### An operand is bound when `.relate()` runs

`.relate()` is a binding form. A `RelateOperand` holds its name and the
nodes the name meant inside the layer when the call ran. This is a handle,
like the handles an operator holds (see
[Constraint operands](#constraint-operands)), so no name added later can
capture it. The difference shows when a clause of one layer holds another
layer that relates its own names:

```js
layer([curve.name("density")]).relate(({ density }) => [
  layer([swatch.name("density"), note.name("note")]).relate(({ note }) => [
    arrow({}, [note, density]),
  ]),
]);
```

The arrow sits in the inner layer, and the inner layer has a `density` of
its own. The `density` operand was bound when the outer callback ran, before
the inner layer was a clause of the outer one, so it names the curve. When an
operand is used as a child of a drawing clause, `resolveMarkResult` calls
`RelateOperand.toRef()`, a ref that holds the operand's node and keeps its
name for messages and the wire.

A drawing clause may read an operand of an enclosing `.relate()`, because it
reads positions and places nothing. A constraint places its operands, so each
one must be inside the layer that holds the constraint. An operand an
enclosing `.relate()` bound is a node of that layer outside this one, so
`resolveReferences` throws on it with the "outside the layer" error below.

A name is bound to the nodes it means, so an elaboration pass that later
wraps a node keeps the binding (`wrapPreservingIdentity` and `wrapRing` move
the node, never replace it). A name that is a named ref (an alias) binds the
ref, and a ref made from it reads the alias's target in each round, as
`ref("x")` does.

From the start, the search looks at every node inside the current level's
subtree. If it finds the name, it stops there. If not, it moves up to the
parent and looks at that subtree, and so on. So the nearest level that
contains the name wins.

Inside the level where the search stops, the closest match wins. Distance is
the number of steps down from that level's node, so a direct child is at
distance 1. A layer's direct child `x` therefore beats an `x` nested deeper
inside another child, and a deeply nested name is still reachable when nothing
closer has it. A ring an elaboration pass inserted is its content (see
[Constraint operands](#constraint-operands)). `closestAtLevel` does this with
a breadth-first search that stops at the first depth with a match. When the
search moves up a level, it does not walk the subtree it just searched again.

A name is plural: the lookup returns every match at that depth. A singular
use, a `ref` or a placement operand, needs exactly one. A paint-order operand
(`zAbove`, `zBelow`) takes them all, and only those inside the layer that
orders them count.

The search has one hard boundary, the `createMark` component. It never goes
above the nearest component that contains the start, and it never looks inside
a nested component (the component's own name is visible, its insides are not).
Without an enclosing component, the whole diagram is the outermost level.
The chart layer registry (`collectLayerRegistrations` in `chartBuilder.ts`,
through `visibleNodes`) and the `.relate()` environment (`namesIn`) walk the
same boundary. A named operator's groups enter both like named marks: each
group node gets the name, and the registry files a node under every name it
was given, a mark's and an operator's. So
the component boundary means the same thing for `ref`, `.relate()`,
`selectAll`, and `zAbove` / `zBelow`.

Three results are errors, and each names the problem:

- **Ambiguous.** A singular use, and two or more nodes with the name at the
  same smallest distance in the level where the search stops.
- **Missing.** No node with the name anywhere up to the boundary.
- **Outside the layer.** The name is found only above the relating layer. A
  layer relates what it contains, so a clause's refs and a constraint's
  operands must resolve inside it.

## Why the nearest match, and why hiding is intended

A nearer name hides a farther one with the same spelling. This is deliberate,
and it is what makes repetition work. A layer written once but built many
times, once per row of a chart or once per call of a helper function, can use
the same local names in every copy:

```js
chart(rows)
  .flow(spread({ by: "k", dir: "x" }))
  .mark(
    layer([rect({ h: "v" }).name("bar"), rect({ h: 4 }).name("tick")]).relate(
      ({ bar, tick }) => [Constraint.align({ y: "end" }, [bar, tick])]
    )
  );
```

Each row's layer starts its search at itself, finds its own `bar` and `tick`,
and stops. The other rows' `bar`s are farther away and never compete. A rule
that required names to be unique across the whole component would make this
an error, and the only fix would be to invent a new name per row.

A tie is still possible. It happens when two nodes with the name sit at the
same depth below the level, e.g., two sibling layers that each hold a child
named `x`. A tree built by recursion can produce that. Wrap each repeated part
in `createMark` so each copy is its own scope, or rename. The
`NestedBoxesTree` story does the first.

Chart-tier names are a different lookup. `.name("bars")` on a mark in a chart
also registers every node it produces in the chart's layer registry, and
`selectAll("bars")` (or `ref("bars")` as chart data) reads the registries.
There a name is a set, by design. The inline lookup on this page never reads
the registries.

The registries follow the same widening rule as the tree lookup
(`LayerContext.lookup` in `marks/markResult.ts`). Each `layer([...])`
combinator has a registry of its own, nested in the registry of the place it
is built (`LayerContext.child`): a chart, an operator's cell, another layer.
A chart shares the registry it is built in. A top-level render and a
`createMark` body start a root, which no lookup crosses. A lookup searches
its registry and the ones nested in it, nearest depth first, then its
parent's, one level at a time, and stops at the first level that has the
name. Every registry at that depth contributes. A registry links only to its
parent. When a mark is filed in a registry, it is also filed in the index of
each ancestor: the nearest depth below that ancestor that has the name, and
the marks filed under it at that depth. So a lookup reads one index
entry per ancestor and never walks down. The tree lookup has no such index,
because elaboration renames and wraps nodes after they are built, so it
searches each level breadth first. A registry that is thrown away (the one
the clauses of a replaced `.relate()` call were resolved in) is removed with
`LayerContext.discard`, which rebuilds each ancestor's index entry for its
names from that ancestor's own names and its remaining nested registries, so
no lookup finds the removed names afterwards. So a `layer` repeated per `spread` cell finds its own
cell's `bars`, and a `selectAll("bars")` outside the spread gathers the bars
of every cell. A name a split repeats is plural: `selectAll` gathers it, and
the singular `ref` reports how many marks it matched. Before #1236 each
`layer` combinator's registry was flat and private, so a name declared
inside a cell was invisible outside it.

The marks of a name come in tree order: a parent before its children, and
children in the order their parent holds them, which is the order they are
written in (`NamedMarks` in `marks/markResult.ts`). This is the one rule, for
marks in one chart, in charts side by side, and in the layers of different
cells. The order they are filed in cannot be used. Charts side by side are
built at the same time, and each files its marks when it finishes, so a chart
that waits for a Python function files its marks last (#1524). So the order is
read off the tree when a name is looked up: each mark's path of child slots
from the root is compared. It is kept until another mark is filed.

A name can be looked up before its marks are in one tree. A `layer([...])`
builds its children one after another, and a later child selects from the
earlier ones before the layer has a node of its own. Marks in parts that are
not joined yet have no place in one tree, so the parts come in the order their
first marks were filed. For the children of a layer and the tiers of a
`.layer(...)` chain, that is the order they are written in, since each is
finished before the next one starts. When two parts are joined later, the
order is worked out again.

## Constraint operands

`.relate(fn)` calls `fn` right away with an environment
(`relateEnv` in `constraints/index.ts`). The environment is an ordinary
object with one operand, a `RelateOperand` bound to the nodes its name
means, for every distinct name inside the layer. The layer's own drawing
clauses are not part of it: a call replaces them, so it binds the names of
the layer's other children. `GoFishNode.relate` passes the layer to the
callback too, and hands what the callback returns to its core,
`INTERNAL_relate`. The core resolves every clause first and only then
attaches them, so a clause that throws leaves the layer as it was. An
operator that relates its children by slot (spread, scatter, partition,
table, a chrome ring) calls the core directly, since it reads no
environment. The deserializer's callback keeps the
environment under the wire's scope id, and an operand on the wire is the
environment's operand for its name (`relateOperandFor` in `fromJSON.ts`).
The environment walks the same bounded tree as the lookup (`namesIn`), so it
goes into nested layers but not into a nested `createMark` component.

These are exactly the names a constraint of this layer can use. Each one is
found at the layer's own level, so it means nodes inside the layer. A name
that exists only outside the layer could never be an operand, because a layer
can only place what it contains. Since the layer's contents already exist
when `.relate()` runs, the binding does not have to wait until layout. A
node a clause adds is not in the environment, so a constraint cannot name a
clause by its name.

A name that is not in the environment reads as `undefined`. So JS
destructuring defaults, e.g., `({ a, b, pad = 8 })`, and optional checks,
e.g., `note ? [...] : []`, work as they do for any object. If the callback
uses `undefined` as an operand, `validateOperands` throws right away, and the
message lists the names inside the layer (#819). It throws as well on any
other value that is not an operand, such as an object that only spells a
name (`{ name: "a" }`): a name means nothing until a call binds it. A
computed name reads its operand from the environment, `env[name]`.

One function, `resolveReferences` (`_ref.tsx`), resolves every reference in
the tree: each ref's target, each constraint operand, and each paint-order
operand. The render runs it once per round, after the pass that installs the
operators' constraints (`resolveAliases`), and again whenever a pass rewrites
the tree (`reresolve` in `gofish.tsx`). For each layer with constraints, it
reads the nodes each operand means (`ConstraintRef.means`) and keeps the
result on the layer (`ResolvedConstraints`, read through `resolution`): each
operand's key, the uid of its node, and whether that node is a direct child.
A node's `children` and `constraints` are replaced, never edited in place
(`replaceChild` swaps one child), and each replacement bumps the node's
`_version`. The resolution records the version it was made at, so
`resolution` tells a stale one in constant time and throws. The same
version keys the one index of a node's children by slot
(`GoFishNode.indexOfChild`, a node listed twice at its first slot), which
the operand resolver, the clause schedule, the placement walk, paint order
and the chrome macros all read.
A round looks each (level, name) of a `ref("x")` up once. The operand object
itself holds no resolution, so one operand may serve several layers. The
placement solve reads only the key (`keyOf`). The name is kept for error
messages.

A **chrome ring** is the layer an elaboration pass builds to attach chrome to
a node: an axis line, ticks and tick labels, a title, a legend, or the text of
`.label()`. `wrapRing` builds it as `layer([content, ...shapes])` and puts it
in the node's place. The node it wraps is its content. The shapes are the
chrome, and the ring's constraints seat each one against the content. Passes
nest rings: a chart sits inside its axis ring, which sits inside its title and
legend rings, and a labeled bar is a ring of its own. Elsewhere in these docs a
polygon's outline is also called a ring. That is a different thing.

Operators that build a constrained layer themselves do not use names. Spread,
scatter, partition, table, and the axis, legend, and label chrome refer to
their own children by slot (`SlotOperand` in `constraints/shared.ts`): the
operand is the child in slot `i` of the layer, whatever fills it, so a pass
that wraps the child in place keeps it. A chrome ring's content is slot 0,
and its k-th shape is slot k + 1 (`wrapRing`). The default paint order of a
relational mark holds the nodes themselves (`NodeOperand`), and a `.relate()`
operand holds the nodes its name was bound to. Every operand is a handle. A
handle names no one, so it can neither capture a user's name nor be captured
by one. These operators name nothing, so `_name` holds only names the user
wrote.

A ring that an elaboration pass inserts is its content (`_transparent`, set
by `wrapRing`, the one helper that builds them). The node it wraps is its
slot 0 and keeps its own name. Every view of the tree a user's reference
reads sees the content in the ring's place (`contentOf`): the name lookup,
the `.relate()` environment, `visibleNodes`, and a position in a ref path
(`ref([token, i])`). So the ring takes no name and adds no depth, its shapes
(ticks, a label) are invisible, and `ref("bar")` on a labeled bar is the bar
alone, not the bar and its label. A layer still places, and orders, what
stands in a named node's place (`inPlace`): a constraint on the labeled bar
moves its ring, and measures the ring, so the label moves with it.

### Why slots, not uids

A macro's operand could have held a node's `uid` instead of a slot. Both are
in use: the operand a constraint holds is a slot, and `resolveReferences`
turns it into the uid of whatever fills that slot each round, which is what
the solve keys on. The question is which of the two the operand should hold.
In programming-language terms, a slot is like a de Bruijn index, a position
counted from the binder, and a uid is like a gensym, an identity that follows
one node.

The slot wins because of rings. Elaboration runs after the operators install
their constraints, and it puts a ring in a node's place (`replaceChild`). An
operand holding the bar's uid would still mean the bare bar, which is now
inside the ring. A spread would then place the bar within its own ring and
leave the label behind. To keep uids right, every pass that wraps a node
would have to rewrite the uids that point at it. That is the rename table
#1236 removed, and the capture bugs lived there. A slot means whatever fills
the slot now, which is the ring.

A slot also belongs to one layer: read from any other layer, it throws. A uid
is global, so a stray one could reach across scopes with no error. And a slot
survives rebuilding. A node gets its uid from a counter when it is built
(`GoFishNode`'s constructor), so `fromJSON`, or any rebuild of the spec,
gives every node a new one. A child index stays the same and can be written
to the wire as it is.

Slots have costs. A layer's children may be replaced but never inserted or
reordered. Only `.relate()` appends, so slots do not move, but every pass has
to keep that rule. Read-only `children`, `replaceChild` and `_version` exist
to enforce it. An index means nothing in a message, so `SlotOperand.name`
reads the name of the slot's content (`contentOf`). Every layer needs the
child index (`indexOfChild`). And where a pass means one particular node, a
slot is wrong. The paint-order defaults are such a case, so they hold the
node (`NodeOperand`).

If chrome were attached beside a node instead of wrapping it, a node's
identity would never change, and uids alone would do. The slot rule,
`_version` and `contentOf` could then go. But rings would no longer be layers
that seat chrome with ordinary constraints, and the axis, label and legend
passes would each need another way to attach. The slot machinery is the cost
of wrapping.

### Nested operands

An operand does not have to be a direct child. In the Diagrams tutorial's
final figure, the constraint names `mercury`, which sits inside
`enclose(spread(...))`:

```js
layer([
  enclose({ padding: 20 }, [
    spread(
      { dir: "x" },
      planets.map((d) => circle(d).name(d.name))
    ),
  ]).name("planets"),
  text({ text: "Mercury" }).name("label"),
]).relate(({ mercury, planets, label }) => [
  Constraint.align({ x: "middle" }, [mercury, label]),
  Constraint.distribute({ dir: "y", spacing: 20 }, [planets, label]),
  arrow({}, [label, mercury]),
]);
```

The layer cannot move `mercury` on its own: the spread already placed it inside
`planets`. So a nested operand is **rigidly attached** to the direct child that
contains it (its container). `NestedOperand` (`constraints/nestedOperand.ts`)
stands in for it in the solve: its box is the container's box plus a constant
offset, taken from the container's finished layout (`nestedGap`). For each axis
the operand takes part in, the solve adds one relation that ties the operand's
`start` to the container's `start` at that offset.

What happens next depends on whether the container is itself an operand:

- **Container not named in any constraint.** It is placed at the layer's origin
  before the solve, like any unconstrained child. The nested operand is then a
  fixed point, and the other operands move to it.
- **Container named too** (`planets` above). The solve moves the container, and
  the nested operand moves with it.

The container carries the write-back; the stand-in's own placement writes do
nothing. A nested operand cannot be resized from outside, so its size hooks
throw: the target of `"span"` or `"size"` must be a direct child.

A nested operand and a `ref` both share their target's local frame, so each one
returns its target's `geometry()` (the shape queries described under
[Layout Calculation](/internals/layout/passes)).

A laid-out `ref` stands where its target is. Its translate is read off the
target each time, not copied at layout: the walk from the target up to their
common ancestor, less the walk from the ref's parent up to it. So a node on
those walks that is placed after the ref is laid out (a layer places a
constrained child in its solve) moves the ref with it. Like a node's, its
`place()` is write-once, so the parent's default placement of an
unconstrained child does not move it off its target; only an authoritative
pin (`pinAnchor`) does.

A nested operand's offset is a sum of translates, so a coordinate space between
the operand and its container breaks it: a `coord` draws its interior through
its transform, not a translate. A constraint over a mark inside a coordinate
space the layer is not inside is an error (`nestedGap` in
`nestedOperand.ts`), not a silent misplacement.

### A ref across a coordinate space

A ref reads its target across a coordinate space when a node with an
`_space` (a `coord`) lies between the target and their common
ancestor. A radial tree is the case: its nodes sit in a polar space, and the
links between them are drawn in a layer outside it, as straight lines on the
screen (GoTree's `tree()` does this).

```js
layer({ w: 320, h: 320 }, [
  layer({ coord: Coord.clock() }, [
    chart(scores)
      .flow(scatter({ by: "metric", x: "metric", y: "value" }))
      .mark(circle({ r: 4 }).name("pts")),
  ]),
  chart(selectAll("pts")).mark(line({ curve: Curve.linear() })),
]);
```

The rule is that the outside reader sees the mark where it is drawn. The ref's
local box is the target's box in the space's interior, mapped through
`drawInterior` into the space's own frame (`drawnBox` in `_ref.tsx`), and
its translate walk starts at the space instead of at the target. The mapped box
follows how the space draws the mark (the `embedded` flag of its drawn box,
`GoFishNode.drawnDims`): on an axis that is not embedded the mark is ink of
a fixed pixel size at a mapped point, and on an axis that is, it is an
extent that warps. A group's box is its own box mapped, and the ink of every point
inside it, which its own box leaves out (`GoFishNode.boxDrawnBy`). So a circle in polar gives its
mapped center with its own radius, and a bar gives the bounding box of its
warped shape. The middle of that box is not in general the image of the bar's
own middle. The box is read each time the ref is read, as its translate is:
the space may lay its interior out after the ref, or again. A ref across a
space claims no data and embeds nothing, as the space itself claims nothing
of its interior.

Two cases are errors, not answers. A reader outside two nested spaces would
need the outer space's map of the inner space's interior, which the outer
space does not warp when it draws it. A reader inside a space whose target is
outside it would need the inverse of the space's transform.

A space's operand, the shape it reads (`Coord.envelope(ref(glass))`), is
its child but not in its interior: it is read in the space's own frame. So
a ref that is the operand, or that reads a mark inside it, crosses no space,
and neither does a constraint over such a mark (`spacesAbove` in `_ref.tsx`
is the one walk all three ask).

A reader inside the same space as its target is unchanged: no `coord` lies on
the walk, it reads the space's own coordinates, and its path is drawn through
the space.

## Drawing clauses and their order

A clause that is not a constraint draws: an operator or mark such as `arrow`,
a relational `enclose` or `line`, or an open term that mixes operands with
fresh marks, e.g., `spread({ dir: "y" }, [bar, text(...)])`.
A drawing clause is a mark position over the rows the layer was drawn for,
as the layer's children are: when the layer is a mark (one per cell of a
partition), its `.relate` modifier passes those rows to `GoFishNode.relate`,
so an empty-scope `chart()` in a clause binds the cell's rows.

`resolveRelateClauses` (`constraints/relate.ts`) awaits and flattens the
callback's result the way an operator treats its children (with the shared
`flattenAndAwaitPromises`; it also awaits any thenable and drops `false`, and
it skips the awaiting when the result holds no promise). It splits the result
into constraints (plain objects built by a `Constraint.*` factory, or one of
the private elaboration targets `grid`, `overlap` and `labelPlace` that
`table`, `scatter` and `.label()` build) and terms,
checks the constraints' operands, and resolves each term to its node, one at a
time. A term is resolved in a fresh registry nested in the one the layer's plain
children were resolved in: the `layer([...])` combinator keeps that registry
as `_names`, so `chart(selectAll("points"))` in a clause finds the layer's
`points`, as it would as a plain child, and a clause that a later call
replaces leaves no names behind. `resolveRelateClauses` appends the nodes to
the layer's children and records each slot in the layer's `_relateClauses`
(a map from child index to the clause's position in the list; empty when
there are none). A later `.relate()` call replaces the clauses of an
earlier one.

The list belongs to the layer, not to the child, so no other layer can read
it (#1235), and a pass that wraps a child replaces it in its slot
(`replaceChild`), so the wrapper stays a clause. Only `.relate()`
appends children to a layer after it is built, so slots do not move. `.relate()` is a layer method: it throws on any other node,
because only `layer.tsx` knows how to schedule clauses.

The clauses of one `.relate()` call form a `letrec`. A string `ref` written in
a clause sees the layer's plain children and every node any of the call's
clauses draws, so one clause can point at a node another clause draws. The
nearest match wins, as everywhere. A node a clause draws at depth 0 therefore
shadows a plain child of the same name nested deeper. This is shadowing, not
capture. A clause's names are binders of the `letrec`, and a string ref in a
clause is written in their scope. An operand is different. It is bound when
`.relate()` runs, before any clause exists, so no name a clause draws can
reach it. To mean the plain child where a clause draws the same name, use the
operand from the callback's argument.

Coordinates are single-assignment: a clause that reads a position must run
after the clause that writes it. `scheduleRelate` orders the steps of one
layer's layout. There are two kinds of step: the **solve**, which lays out the
plain children and runs the layer's one joint constraint solve, and one step
per drawing clause, which lays that clause out. The edges are:

- a clause whose refs point into a plain child runs after the solve;
- a clause whose refs point into another clause runs after that clause;
- the solve runs after any clause that contains a constraint operand. A
  user's operand never does (it names only nodes the layer held when
  `.relate()` ran), but a pass's handle may hold a clause slot.

A ref that points outside the layer (a token reaching across scopes) adds no
edge, and neither does a ref a clause makes to a fresh node inside itself.
Ties keep declaration order, with the solve first. `layer.tsx` lays out the
plain children and the clauses scheduled before the solve, runs the solve,
then lays out the rest. A clause's refs read final positions, which fixes
#878: an arrow between two nodes that the same layer's constraints place used
to resolve before the solve moved them.

A cycle is an error that names every clause on it: a clause whose ref points
at itself, two clauses that read each other, or a constraint that moves a
clause which reads the nodes that constraint places. `resolveReferences`
runs the check as soon as the refs are resolved. It cannot wait for layout,
because the space pass would recurse forever first (a ref proxies its target's
type and size claim, and a cyclic target contains the ref).
`resolveReferences` keeps the schedule with the rest of the layer's
resolution, under one stamp: the layer's constraints and its children as
they were in the round. Every reader goes through `resolution`, which throws
when the layer changed since; a pass that rewrites the tree runs
`resolveReferences` again, which recomputes all of it.

A clause paints after the plain children, in clause order, except that a
clause built by `createRelationalMark` (`enclose`, `line`, `ribbon`) paints
under the nodes it reads. `GoFishNode.relate` runs the same pass `layer`
runs for its children (`applyRelationalZBelowDefaults`), which adds
`zBelow(clause, operand)` for each operand that lies in this layer's
children; an operand an enclosing `.relate()` bound is left for that layer
(see [The Mark Factory](/internals/frontend/mark-factory)). An operand's ref
holds its node, so the constraint holds that node, and a nested clause's node
of the same name never joins it. A ref the author wrote by name has no node
until the round, so the constraint holds the ref and reads its target then.
A token ref has no node before the round either, and gets no default: the
connector paints in child order.
A ref draws nothing, so paint order orders what a ref operand stands for,
its target. A paint-order operand stands for every node it means inside the
layer; paint order reads the sets `resolveReferences` found. An explicit
`.zOrder(...)` on the clause wins. `.relate()` replaces the constraints of
an earlier `.relate()`, but not the defaults `layer` gave its own
relational-mark children (`_paintDefaults`), so a `line` or `enclose` among
the layer's children still paints under the nodes it reads.

## History

Strings used to be **layer-local**. `.relate()` saw only a layer's direct
children (plus names inside plain nested layers, which the solver then ignored
in silence), while `ref("x")` searched the whole component. Stories worked
around the gap with a proxy child, `ref("x").name("x")`, to re-expose a nested
name to an outer layer (#724), and an operand that matched nothing did nothing
(#819). The single lookup above replaced both behaviors.

That proxy no longer works, and is no longer needed. As a plain child it is a
string ref outside `.relate()`, which is an error. The Diagrams tutorial shows
the replacement: the related layer holds the node's container, so the
constraint names the nested node.

The callback was called `.constrain()` until its clauses could draw. A slot
whose clauses include arrows and backgrounds is not well described by
"constrain", so it was renamed `.relate()` with no alias (#707). Before the
rename, a string `ref` could sit anywhere, and an arrow over nodes that a
sibling constraint placed had to live one layer out, laid out after the
constrained layer; written as a sibling, it read the positions before the
solve (#878). Local string refs now live only inside `.relate()`, where their
order is scheduled.

## Names the library makes up

The library makes up no names in the tree. Two rules keep its nodes apart
from a user's names:

- The data key is never used as a name. `createMark` used to write each mark's
  data key into `_name`, and `spread`, `scatter`, and `table` used to name an
  unnamed child after its key. Then a spread over rows keyed `"a"` and `"b"`
  put nodes named `"a"` and `"b"` into the scope, where they could make a
  user's own `"a"` ambiguous, or answer to it. Now the key stays in `key`
  only. Axis tick labels read the key, so they are unchanged.
- An operator or a chrome pass refers to the nodes it builds by handle (see
  [Constraint operands](#constraint-operands)), so it writes no name. Two
  children that share a user name both keep it, and the name is plural: a
  singular use of it is ambiguous, and a paint-order operand takes them all.
  The library used to give the second one a fresh name of its own, and the
  chrome had fixed names (`__axisContent`, `__legend`); #1246 removed them.

A chart tier that a later tier reads gets a name only when the user gave its
mark none (`ensureNamedMark`). That name is a fresh `createName` token, so
the registry files the tier's marks under a key no string and no other tier
can reach. It is the one name the library still writes into `_name`, where
its tag answers to the string `"__gofish_layer"` like any token's tag. The
tier needs only the registry, so the fix is to file its marks there without
a tree name (#905).

A name means the marks the spec defines, and one node may hold many of them
(see [One node for many
rows](/internals/frontend/mark-factory#one-node-for-many-rows)). The registry
then has that node alone, and a reader turns it into marks: a mark is a node
and which of its rows (`MarkAt` in `_ref.tsx`). `selectAll` gives one ref per
row (`selectMarks` in `resolveRefData.ts`), each standing for its row's mark by itself (`GoFishNode.rowAlone`: its datum, type, claim, and a box from the mark's own origin, as a node of its own would have),
and a singular `ref` that meets a node with several rows is ambiguous, with the
number of marks in the message. A mark drawn through every ref of a selection,
such as a `line`, joins the refs to the rows of one node into one operand (`joinRows` in `connect.tsx`) and reads its rows' boxes (`GoFishRef.rowDims`), so it costs no child per row.

A token is plural like a string. `resolveReferences` registers every token
before it resolves any ref, and each node that carries a token joins its
list. A singular `ref(token)` that matches several nodes says how many it
matched, and `selectAll(token)` gathers them all from the registry.

A path steps by the same rule in the singular and the plural. Each step is
`stepInto` (`_ref.tsx`): given the nodes so far, it gives what the segment
names in each of them, a string by the names of the node's scope and a number
by position. `ref(token).a` starts from one node and wants one back.
`selectAll("x").a` starts from every node `x` names in the registry
(`resolveRefData`) and keeps every match. A node without the name gives none,
and it is an error when none of them has it. The two share the proxy that
collects the path too (`pathRef` in `shapes/ref.tsx`), so the same property
names are reserved. A `.translate(...)` around a component only moves it, so
a step looks through it to the component's names.

`selectAll` is resolved while the tree is built, before any round has filled
`_scopeMap`. `scopeNames` then reads the names off the tree with
`namesInScope`, which is also what `registerTokens` fills the map with: the
token-named nodes under the scope root, down to any scope root inside it.

A mark's anchors (#47) are such names. `.anchors({ in, out })` names each
anchor with a token tagged by its set's name and makes the mark's node a
scope root, so `ref(token).out` and `selectAll("nodes").out` are paths through
the mark's scope, and no string `selectAll("out")` reaches it.

## Open questions

- A nested operand moves its container only when the container is named too.
  Treating every operand as a direct child plus a constant offset would
  remove that rule (#925). The same change would let a constraint on a
  labeled bar measure the bar alone and move its ring; today it measures
  the ring (`inPlace`). Both need the claim walk (`placeByClaims`) to treat a
  nested operand as part of its container instead of a fixed point.
- A named ref is a scope member in some places and an alias for its target
  in others (#926).
