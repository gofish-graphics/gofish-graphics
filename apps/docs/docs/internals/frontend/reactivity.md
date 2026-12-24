---
title: Reactivity
section: Frontend
order: 70
status: draft
covers:
  - packages/gofish-graphics/src/interaction/index.ts
  - packages/gofish-graphics/src/interaction/types.ts
  - packages/gofish-graphics/src/interaction/live.ts
  - packages/gofish-graphics/src/interaction/liveSlots.ts
  - packages/gofish-graphics/src/interaction/inputs.ts
  - packages/gofish-graphics/src/interaction/resolveContext.ts
  - packages/gofish-graphics/src/interaction/frameScales.ts
  - packages/gofish-graphics/src/interaction/runtime.ts
  - packages/gofish-graphics/src/interaction/steps.ts
  - packages/gofish-graphics/src/interaction/canvasHits.ts
  - packages/gofish-graphics/src/interaction/grid.ts
  - packages/gofish-graphics/src/interaction/candidates.ts
  - packages/gofish-graphics/src/interaction/renderTerminal.ts
  - packages/gofish-graphics/src/interaction/widgets.ts
  - packages/gofish-graphics/src/interaction/focus.ts
  - packages/gofish-graphics/src/interaction/tooltipFocus.ts
  - packages/gofish-graphics/src/ast/displayList/drawnRowPoints.ts
---

# Reactivity: signals beside a synchronous pipeline

GoFish's layout pipeline is a pure, synchronous function of a spec: resolve →
layout → lower → paint, with no notion of time and no reactive reads inside it.
Interaction — a hover recolor, a wheel that re-bins, a dragged threshold —
needs values that _change_. The reactive layer (`src/interaction/`) supplies
those changing values as SolidJS **signals** (reactive cells that notify their
readers when written) while leaving the pipeline exactly as it was.

The whole design rests on one decision: **signals live _outside_ the pipeline.**
The pipeline never reads a signal. Instead, the point where an author's spec
_reads_ a signal decides one of two execution regimes, and each regime has its
own machinery. This essay explains that split and the invariants that make it
byte-safe for non-interactive charts.

For the author-facing surface — `live()`, `pointer`, `drag`, `wheel`, `timer`,
`signal` — see the [Reactivity & Interaction](/js/reactivity) guide. This page
is the machinery.

## Two regimes, decided by read location

An author can put a reactive read in two kinds of place:

- **Inside a `live()` channel** — e.g. `fill: live((d) => d === p.datum() ? …)`.
  This is a **paint-only** patch: when the signal changes, one SVG attribute
  updates and nothing else runs. No re-resolve, no re-layout.
- **Anywhere else the spec evaluates during resolve** — a `derive()` callback, a
  layout channel like `h` or `y`, or plain data construction. This registers the
  input as a **pipeline dependency**: a change re-runs the _entire_ pipeline
  (resolve → layout → lower → paint) through a rAF-coalesced scheduler. The
  expensive steps of it that have nothing new to work from give the result
  they gave last time ([What a re-run keeps](#what-a-re-run-keeps)).

The split is not configured; it _falls out_ of where the read happens. That is
deliberate — it means the same authoring surface can later grow finer-grained
incremental layout without an API change (see [Incremental
outlook](#incremental-outlook)).

## The registrar scope

The builder cannot tell whether a chart is interactive by inspecting the method
chain: `live()` is just a channel value, and a library input read inside a
`derive()` closure surfaces only when that closure _runs_. So each chart's
`InteractionRuntime` is handed to its resolve as its **registrar**, and inputs
announce themselves to it on read.

The registrar travels explicitly. The **render terminal** (`renderTerminal.ts`,
`renderWithInteraction`) puts it on the `RenderPass` it hands the resolve. The
resolve builds its root `LayerContext` with it (`resolveForRender` in
`chartBuilder.ts`, a mark's terminal in `createOperator.ts`, a component thunk
in `gofish()`), and every `LayerContext` below carries it on
(`LayerContext.registrar`): a nested registry has its parent's, and a name
boundary (a `createMark` body) is a root built with the registrar of the scope
it bounds. `GoFishNode.rebuild` resolves again with the same registrar, so a
rebuild for another straightline spec of a spec with `firstFit` choices
registers with the same chart.

The last hop cannot be explicit. A user callback reads an input through a
zero-argument accessor (`n()`, `p.datum()`), so there is no argument to hand the
registrar in. This is the one special case, and it is the one Solid has for its
tracked reads (its `Listener`): a dynamic scope. `resolveContext.ts` holds one
module variable, and `withRegistrar(registrar, fn)` sets it for one
SYNCHRONOUS call and restores it after (it calls `fn` straight through when
`registrar` is already the one in scope). One rule says where: `callMark`
scopes the synchronous part of every mark call (a component thunk, a widget,
a mark's resolve-time `live()` evaluation, which comes before its first
`await`), and every user callback GoFish calls after an `await` is wrapped
where it is called: a `derive` function or `filter` predicate (`mapOperator`),
a mark's and an operator's channel functions, a `createMark` body, a
`.hidden(fn)` or `.zOrder(fn)` callback, a `.label(fn)` accessor (which is called
during layout, so the render session carries the registrar there,
`RenderSession.registrar`), a relational mark's `produce`, and an
operator's layout function (`time.sequence` reads its clock as the first
statement of its layout, and `time.transition` reads its playhead in its
`produce`). A root `LayerContext` built with no registrar of its own takes the
one in scope (`scopedRegistrar`); that is how a mark user code calls directly, or a
node operator, which builds when it is called, finds its chart.
`callMark` and `resolveMarkResult` take the context as a required argument,
so a call site with no context is a type error rather than a read that
registers with nothing. User code may still call a mark directly
(`rect({...})([box])`, to give a component mark a datum); that call is a root
build, and the mark makes itself a root registry (`markContext`). A primitive that
returns children to drop into a combinator returns marks, not built nodes, for
the same reason: each slice of `cut(source, ...)` resolves its source in the
context of the place it is a child of.
Every library input's accessor,
when read, runs the `track` half of one of the input's **dependencies**
(`dependency(input)` in `inputs.ts`):

```ts
const reg = scopedRegistrar();
if (!reg) return; // no user call in progress: a plain read
reg.registerInput(input); // wire this input into event dispatch (idempotent)
if (!inLiveEval()) readers.add(reg); // a spec read → pipeline dependency
```

Two pieces of state carry the whole mechanism:

- **The reader sets** (`InputPrimitive.specReaders`) — one set per _readable_
  of the input, each holding the runtimes of the charts that read that readable
  _outside_ a `live()` channel. A runtime removes itself from every set at the
  start of each resolve (`beginResolve`), so the sets always reflect reads in
  the _current_ resolve: an input read in resolve _N_ but not _N+1_ stops
  invalidating, and a shared input keeps its edges to other charts.
- **`inLiveEval`** — a depth counter set while a `live()` channel is being
  evaluated _at resolve time_. Reads under it wire event dispatch but join no
  reader set, because a live channel re-runs at paint, not at resolve.

When a signal is written (pointer move, wheel tick, `signal.set`), the input
calls the `invalidate` half of that readable's dependency, which invalidates
**only the runtimes in its reader set**. A purely-`live()` input never
invalidates; its changes are picked up by Solid at paint.

The edge is per readable, not per input, because one input's readables can
change at very different rates. Most inputs have one: a pointer event writes
position, datum and button state together, so they share a set. A `timer()`
has two, its value and its play state, so a spec that reads only
`isPlaying()` (a play/pause caption) re-runs on play and pause and not on every
tick of the value. If nothing registers during a resolve, the runtime reports
`hasWork() === false` and the chart renders down the static path untouched — no
`data-gf-id`, output identical to a non-interactive build.

> **Concurrent charts.** A page that renders several charts at once interleaves
> their resolves at `await` points. The scope is set only during a synchronous
> call, and JavaScript does not interleave synchronous code, so a read always
> registers with the chart whose call it is in: a `pointer()` chart keeps its
> hit-test hooks beside a static chart, and two charts that read one signal both
> re-run when it changes. Lowering and paint are not resolves and register
> nothing: a node that reads a paint-time value once to have something to lower
> (`readLive`) and a live slot that re-runs on a clock tick are outside every
> call. The one limit is Solid's own: a read after an `await` inside an async
> user callback (a `derive` that fetches, then reads a signal) is outside the
> call too, so it registers with nothing, and the chart neither re-runs on it
> nor wires its events: read the input before the first `await`. GoFish does
> not warn. Every mark call is async, so a count of pending callbacks is never
> zero during a resolve, and a promise that never settles (a dead Python
> kernel, a chart unmounted mid-resolve) would leave it stuck.
>
> A node operator (`Layer`, `Spread`, ...) builds when it is called, not when
> its chart resolves, so one called outside every scope (at the top level of a
> module) has no chart to register with. The public combinators (`layer([...])`,
> `spread(opts, [...])`, `position(opts, [...])`, `line(opts, [...])`) are marks, which resolve in their caller's context, so
> this reaches only the internal node operators. Making those lazy too would
> let the constructor fallback above go.

## One terminal, three callers — including components

`renderWithInteraction` (in `renderTerminal.ts`) is the single place a resolve is
handed its chart's registrar. It is regime- and pipeline-agnostic: given a
`resolveForRender` thunk that yields a `{ node, options }` pair and a container,
it creates a fresh `InteractionRuntime`, calls `beginResolve()`, evaluates the
thunk with the runtime on its `RenderPass`, threads `options.interaction = runtime`
**iff** `hasWork()`, and wires `setRerender` to re-invoke the whole resolve into
the same container. It hands each resolve a `RenderPass` that says whether this
is the chart's first render or a re-render, and lets the resolve register a
cleanup that runs before the next render. The chart pipeline uses it to play the
build-in on the first render only and to stop that render's build clock (a
declared shortcut, #914). It resolves to the chart's `View` (see
[Rendering](/internals/core/rendering)), and a re-render that finishes resolving
after its chart was unmounted (`runtime.isDisposed()`) returns without mounting
anything, and drops what it registered and kept after the unmount
(`runtime.runEnded()`), so an input shared with another chart does not hold the rows
of this one. Every `render` terminal shares it:

- `ChartBuilder.render` and `LayerBuilder.render` — the fluent chart pipeline — and
  a mark's or combinator's `.render`. All of them get `render` from the shared
  terminal registry (`marks/terminals.ts`), which drives every surface's resolve
  through `renderWithInteraction`. The builders' one shared `resolveForRender`
  runs domain inference + layout over the builder's spec; a combinator resolves
  as a root (`resolveMarkResult`), which builds the charts inside it again, so
  `spread({ dir: "y" }, [caption, chart])` re-runs a chart's `derive()` when a
  `wheel()` it reads changes (#1170).
- the low-level `gofish()` terminal (`gofish.tsx`) when handed a **component
  thunk** — `gofish(container, opts, () => node)`, a raw shape/operator
  composition with no `chart()` builder and no data binding — or a mark such
  as `layer([...])`. Either is a function child, reified like a combinator
  child through `resolveMarkResult`, which calls it with `NO_ROWS` (the
  empty list a root gets; a node built from it has no datum).

The component case is what proves the reactive layer is not tied to the chart
pipeline. Paint reactivity already is: a `live()` channel bakes its per-item
thunk at lower time and `paintSVG` calls it regardless of any runtime, so a plain
`gofish(container, opts, node)` over a raw node patches `live()` fills with **no
runtime at all** (no `data-gf-id`, no listeners — Solid tracks the thunk's reads
directly at paint). The **pipeline** tier and **event inputs** are what need the
runtime, and both are unlocked by the _thunk_: a raw node is built once and cannot
re-evaluate its spec, so a `signal()`/`wheel()` read outside `live()` needs a
thunk the scheduler can re-invoke, and a `pointer()` read inside `live()` needs
the runtime installed for `data-gf-id` hit-testing (its resolve-time evaluation
registers the input with the thunk's registrar, flipping `hasWork()` true). The
thunk plays exactly the role the chart builder's immutable rebuild plays.

`renderTerminal.ts` lives in the interaction layer (not `marks/chartBuilder.ts`)
so `gofish.tsx` can reach it without importing the chart-builder module — the
dependency runs one-way (`gofish.tsx` → `interaction/`), never into `marks/`. The
only node coupling is the `.render(container, options)` call, kept as a type-only
import.

## The paint mechanism: thunks in a display-item side table

A `live()` value is a plain callback tagged with a brand symbol
(`live.ts`). It is evaluated **once at resolve** — untracked, under `inLiveEval`
— to produce the value the pipeline measures and lays out with (a live text's
box is sized from this snapshot; a live color's scale/legend inference sees it).
The channel loop (`withGoFish.ts`, and `chart.ts`'s `circle`) carries the raw
`live()` callback forward on the node as `__gfLive`, keyed by channel name.

At **lower** time (`_node.ts`, `INTERNAL_lower`) each live channel is bound to
its node's datum and baked into a per-item thunk record stored in a
module-level `WeakMap` keyed by the display item (`liveSlots.ts`):

```ts
slots[channel] = () => accessor(datum); // datum-bound, evaluated later
setLiveSlots(item, slots);
```

The thunks live in a side table, **not on the item**, on purpose: display items
flow into serialization and normalized-DOM captures, and the `gofish-ir`
display-list types must stay pure serializable data — no function values.

`paintSVG` (`paintSVG.ts`) looks each item up in the side table. If a slot
exists, it finds the item's element and _calls the thunk in a render effect_:

```ts
createRenderEffect(() => el.setAttribute("fill", live.fill())); // Solid tracks the signal read here
```

Because the call happens inside a Solid effect, Solid tracks whatever
signals the thunk reads and, on change, patches **only that attribute** — no
re-lower, no re-layout. A `"text"` slot is special-cased to override text
_content_ (the box keeps its resolve-time measure). Which attribute a channel sets,
and how its value is written, is the SVG writer's own table (`attributes.ts` in
`gofish-ir`), so the first paint and a patch cannot disagree. A headless
`displayListToSVG` writes the resolve-time value.

A slot named after one of the item's own **geometry** fields (`x`, `y`, `w`,
`h`, `cx`, `cy`, `rx`, `ry`, `d`) overrides that field instead of a style key,
through the same path. Geometry is live for the same
reason paint is — the value is a paint-time fact while the box it sits in is a
layout-time one — and it carries the same obligation that live text does: the
mark claims at layout the room it will use over every value the signal can take,
because nothing above it is laid out again. The two known limits are also the
paint channels': a serialized display list and the frame the runtime publishes
for hit-testing both carry the resolve-time value, so a moving item's recorded
box is where it started.

The runtime keeps **no** paint role at all. Paint reactivity is entirely between
the side table, `paintSVG`, and Solid.

## The runtime: scheduler, dispatch, hit-test

`InteractionRuntime` (`runtime.ts`) has exactly three jobs and never touches the
layout pipeline:

1. **rAF-coalesced scheduler.** `invalidate()` marks the whole chart out of
   date, because its spec read something that changed, and
   `invalidate(part)` marks one part of the frame on screen (a `FramePart`,
   today only a tooltip's box, see [below](#a-tooltip-s-focus-is-an-input)).
   One run per animation frame does what is out of date again. If the whole
   chart is, the run is a full re-render, which covers every part. Otherwise
   each part redoes itself over the kept frame. What goes out of date during
   a run waits for a single follow-up run, so the latest state wins.
   In a hidden tab (where browsers throttle rAF to zero) it falls back to a
   timeout so headless drivers and backgrounded views don't freeze. The
   re-render thunk (`setRerender`, wired by the render terminal) rebuilds the
   whole tree — through the immutable builder for a chart, or by re-invoking the
   component thunk for a low-level `gofish(container, opts, () => node)` — and
   renders into the _same_ container, where the picture that is there shows
   the new items ([Rendering](/internals/core/rendering#the-interaction-hooks-in-paint)).
   `dispose()` clears the thunk, so a run scheduled before the chart unmounted
   does nothing when it fires.
2. **Delegated event dispatch.** `attachHost` puts one listener per event type
   (`pointermove/down/up/leave`, `wheel`) on the chart's container and fans
   each event whose target is in what the last full render painted (`attachFrame`: the
   `<svg>`, or the element that holds its layers) out to every
   registered input, with a hit-test resolving the display item
   (and thus datum) under the pointer. The listeners are on the container
   because it is there before the chart is painted, and stays when a re-run
   puts layers in place of the svg. A move into the container off
   the svg, or the container's own `pointerleave`, is a leave, and inputs
   that take `pointerleave` get one. A `drag()` captures its
   pointer on the container (`capturePointer`), since a re-run may take any
   element of the picture out of the page, and that ends the capture of an
   element. The browser then
   sends that pointer's events to the container wherever it is, so until the
   release they all count as over the chart, and the hit is the element under
   the pointer.
3. **Hit-testing + frame publication.** `publishFrame` rebuilds an id→item map
   (uids are minted fresh each resolve, but for a mark whose rows are kept) and the data↔px
   conversions, then notifies inputs. An element of the svg carries its item's id
   as `data-gf-id`. A canvas is one element, so what is drawn on it is found by
   position (`canvasHits.ts`): a grid of cells (`grid.ts`), made at the first event over the
   canvas, lists the boxes and the line segments that reach into each, and the
   topmost whose fill or stroke is under the pointer is the hit, as the browser has
   it for the same items in SVG. A label is hit anywhere in the box of its line,
   turned with it, and not by its glyphs or its halo, as a `<text>` is in Chromium.
   Browsers do not agree on the edges of that box. Firefox centers the pixel of the
   pointer on it, and counts a halo and the ink of a slanted font. WebKit rounds the
   pointer down to a whole pixel. So in those two the edges of a label on a canvas are
   up to 1.5 pixels from its SVG's. In Firefox they are further off under a wide halo, and
   past the end of a slanted font (7.5 pixels for a bold italic serif at 14.5 pixels).
   A chart with [layers](/internals/core/rendering#layers-svg-and-canvas)
   is searched from the top (`elementsFromPoint`), through the blank part of an
   svg to the canvas under it. An item's id is the uid of its node, and
   the row after it for a mark that [holds
   rows](/internals/frontend/mark-factory#one-node-for-many-rows), so a hit is
   a row's item, with that row's datum. The rows of a mark are one item in the
   map, and the row's own is made from it. `drawerOf` reads the node's uid and
   the row back off an id, which is how a tooltip on a chart finds the marks inside it.

There is **no** partial layout: any pipeline-dependency change makes the whole
tree anew and lays it out. Domains, colors, axes and positions are worked out
each time, so a chart whose histogram grows moves the scatter over it. The frame on
screen is kept between runs (`KeptFrame`, see
[Rendering](/internals/core/rendering#the-kept-frame)), for the parts that are
drawn over it, and so are the results of the steps below.

## What a re-run keeps

Most of a run takes little time. What takes long visits every row of the
data: copying and typing the rows, splitting them, reading a mark's channels,
working out where each row goes, and drawing it. When a chart has 100,000 dots
and a histogram under them that reads the pointer, only the histogram's part of
that work has something new to work from.

So the expensive steps are asked for through the runtime's `Steps`
(`steps.ts`), a memo table for the chart's last run:

```ts
steps.run(of, name, given, work);
```

`of` is what the step is a step of, an object that is the same in every run:
an operator or a mark of the spec, or a result that was itself kept. `given` is
everything the step reads. When the last run did this step and was given the same,
its result is the result, the same object, and `work` is not called. The steps in
pipeline order are the typed copy of the data, each operator's split and its
channels, where a [mark over rows](/internals/frontend/mark-factory#one-node-for-many-rows)
puts them, the mark's columns, their boxes, the texts of its labels and the spots the
label chooser gave them, and the display item. The item is the
last of them, so a scatter that was given what it had before is the same item in
the display list, and `Painted.show` leaves its canvas alone. When the shared
axis grew, the boxes step was given another map, and the dots are drawn again.
A tooltip's keys are kept in the same way.

Five rules make it safe.

- **A step that read an input is done in every run.** `registerInput` counts
  the reads, so `run` sees whether `work` made one. This is why the histogram's
  `filter` is called again and a `derive()` that reads no input is not, as with a
  Solid memo.
- **An equal result is the last result.** When a step that was done again gives
  what it gave last time, the last object is handed on, so the steps after it
  stop there. Numbers are compared exactly. A list is equal only to itself,
  since a list of rows has its column types beside it.
- **A step that measures texts is given which fonts have loaded** (`loadedFonts` in
  `shapes/text.tsx`), so the next run after a font loads measures them in it.
- **Nothing kept is changed.** Rows are read-only in a spec's functions, and
  every list of rows GoFish makes is frozen. A node is never kept, since layout
  writes on it.
- **Only the last run is kept.** A result this run did not use goes at its end,
  and all of them go at unmount. A mark that is met twice in a run has a result for
  each time. A static render has no runtime and keeps nothing.

A mark's node is new in each run, but its rows' ids are not. The rows it holds
(`HeldRows`) take the uid of the first node that held them, and a later node with the
same rows takes that uid, so the ids in a kept item name the node in the new tree.

Two charts of one spec have a runtime each, so they share nothing. In a component
thunk every operator and mark is made anew in each run, so no step is the same
step as before, and all of them are done.

## Recorded scales → frame conversions

Inputs that speak in data coordinates (`pointer().dataPos()`,
`drag().currentData()`) need to invert the chart's positional mapping. They do
**not** re-derive scales. `render()` (`gofish.tsx`) records the root position
scales (data → layout pixels, read off the placed root in its axis direction)
and `toPixel` (layout pixels → screen px) onto the
published `InteractionFrame`. `frameScales.ts` composes those _recorded_ forward
maps into `dataToPx` per axis, and — because every leg is affine — obtains
`pxToData` by **sampling two points** (`invertAffine`), never by re-running scale
inference. This is the recorded-scale invariant: the interaction layer only ever
_reads off_ what layout already computed.

The same principle covers geometry. `nodeBox(uid)` answers "where did
layout put that node?" by reading the box the frame already carries for it: the
box of its item in the hit-test map (`itemBox`), under the transform the walk
that builds the map records with it, which folds in any enclosing `group` transform (display items are
absolute pixels except inside a group, whose children are in its local space).
The walk records a region composite (#1267) itself, and goes into its
operands' paint, which is what shows: a hidden part has none, and neither has
any operand of a painted composite, which is one mark and carries the result's
datum. The composite is what a pointer hits: the SVG backend puts its
`data-gf-id` on the composite's group, as on every item, since a pointer over
a `<use>` targets the `<use>`, and paints the defs the `<use>`s draw with no
ids.
Primitives that carry no box of their own — a `path` (an SVG `d` string) and a
`text` (an anchor plus a string) — are left out rather than guessed at. The
alternative was reading a rendered element's screen CTM back out of the DOM,
which would let paint inform layout; this reads off the same recorded frame the
conversions do, which does not.

A consequence worth stating: an input's data-space reads only work once the input
is **attached** to a chart, which happens when the input is `registerInput`-ed —
i.e. when it is read during that chart's resolve. An input read only from outside
code (a bare `createEffect`) never attaches, so `dataPos()`/`currentData()` return
`undefined`.

## A tooltip's focus is an input

A mark's `.tooltip()` (#1395) needs to know which of its marks the pointer is
on. That is an input like the others, `TooltipFocus` (`tooltipFocus.ts`), with
one difference: no spec reads it. What a change of focus makes out of date is
the box, which is a part of the frame (`FramePart`), so the chart is not run
again. A mark with `.tooltip()` registers
its chart's focus as it resolves (`recordTooltip`), and the frame that is
published carries a function that lists the marks with a tooltip in it
(`InteractionFrame.tooltips`), by the node that holds them. The
focus calls it at the first pointer event on a frame, so a chart nobody points
at makes no keys and no candidates. A resolve can lay its chart out more than once (a spec
with choices is laid out once per straightline spec tried). Only the layout
that is painted publishes a frame, so only its marks are listed. One focus lives per chart
(`focusOf`), for every `.tooltip()` in it, so one pointer opens one box, and
the focus outlives the resolves that make every node anew. It is not one per
`.tooltip()` call because a call is not stable across resolves: a call
written in a mark function, a component thunk or a Python lambda mark is made
anew on each resolve, once per group the function is called for.

The focus reads geometry the way `nodeBox` does. A frame's marks with one key are one
candidate (`candidates.ts`): the
union of the boxes the mark's subtree drew, an outline (boxes, circles, the
segments of a stroked path's `d`, `pathSegments`, and regions), and the mark's
placed position. A path that is filled (its fill is not `none`,
`transparent` or of zero opacity; SVG fills it closed or not, and a wedge in
a coordinate space ends on its start with no `Z`) is a region, read from the display item
alone: a pointer inside it, by the nonzero rule, is on the mark, so a wedge
or an area is hit anywhere inside, not only near its edge. A position counts
only on an axis the layout placed the mark along: an ancestor up to the
chart's box is a chain along that axis (`chainOn`), or the mark is a point
that data places in an ancestor's frame (`placedByOwnData`, a dot in a
scatter). A bar's length axis does not count, so the row decides which bar a
pointer right of a short bar describes. Inside a coordinate space
(`inCoordinateSpace`), a mark's drawn box is not its data box, so its drawn
center counts on both screen axes. The candidates are in paint order, by the
last item each drew in the frame, which the bake has already sorted by
`zOrder`: where marks overlap, `Focus.hit` takes the last one the pointer is
inside, the one on top.
An item holds what was first painted, so an item with a live geometry channel (a
bar a build-in grows) is read as its slots say it is now (`itemNow`). The
candidates are kept until a signal they were read from changes
(`createReaction`), and the next pointer event makes them again.

A scatter of a million dots is a million candidates, and a choice needs the few near the
pointer. So a behavior does not get the candidates. It asks for the ones within a
distance (`Frame.near(reach)`), and only those are made. The rows of an item that holds
many are found in a grid of their boxes (`grid.ts`), which is kept beside the item, so it
stays over the re-runs that keep the item. A row near the pointer can share its key with a
row that is far away, and comparing keys would take a key per row. A mark also has a hash
of the first few values in its rows (`rowsHash`), which is the same for equal keys, and
only marks with one hash have their keys compared. A behavior with no reach asks for
`near(Infinity)`, which makes all of them.

On each pointer event it runs the focus behavior (`focus.ts`, by default
`Focus.first([Focus.hit(), Focus.closest({stickiness: 4})]).within(16).snap(4)`),
and it has the box drawn again only when
the focused key, or the focused point, changes. Thirty moves across
three bars draw it twice. A key is the JSON of the mark's
`.tooltip()` call (the wire of the mark it is chained on and its field list)
and of the mark's rows (a ref or node by its rows, a date by its instant), so
two marks of one call drawn from equal rows are one candidate, and the marks
of two calls are not.

The rule is reach first, then position. `within(reach)` narrows the
frame's candidates before the behavior it is chained on runs: only the marks
whose drawn outline is within `reach` px of the pointer (0 inside it) are
considered, and the current focus out to `reach + 4`. With none, there is no
focus. Then `first([hit, closest])` chooses among them: the one the pointer
is inside, else the nearest by placed position. So the hole of a donut and a
wide gap between bars, which are near no mark, show no box, and a pointer
6 px below a bar's end, in the row of a much shorter bar, gets the box of
the bar above it, not none. Dragology's `closest(...).whenFar(...)` limits the gap to the
target it chose; here the reach narrows the targets first, because a mark's
size is not part of its position: the mark nearest by position can be far
from the pointer while another is near it. A behavior's result is the mark it
chose, or none. `snap` is chained after `within`, so on each frame it maps
the current row to its line before `within` takes the reach: the current
focus is the line, not its row, and the line keeps the 20 px hysteresis.
The reach to a line is to its path, so sliding along a line between rows
far apart keeps the box. The reach,
`TOOLTIP_REACH`, is 16 px: more than half an ordinary gap between bars, so
crossing a gap never closes the box, and less than the hole of a donut.
Observable Plot's pointer uses 40 px to a point's center, Plotly's
`hoverdistance` 20 px.

The open box is
no pointer target: the behavior runs on the frame's geometry as if the box
were not there, so a mark or a row under it is reached, and the box is open
exactly when the behavior chooses a mark. A pointer over the box with no
mark within reach closes it, and it stays closed: the box's paint does not
change what the behavior sees, so closing it cannot reopen it. The head
start and the 4 px of `within` keep a pointer at rest on a boundary from
flipping. A touch tap holds its point through the `pointerleave` that ends it,
until the next tap or a mouse move. A tap outside the chart does not close
it: the runtime hears only events in the chart's container. When the chart is
disposed, the runtime calls each input's `detach`, and the focus drops its
marks and its candidates.

A line is one candidate for its whole path: it has no placed position, so it
is as near as its path. A line drawn through rows also has a point per row
(`Candidate.points`). The shape form of `line` (`Band`, `shapes/band.tsx`)
keeps each row's parameter from `bandOfRows`, and its layout puts each row on
its drawn edge. Its lowering records how to find where each row is drawn,
through the coordinate transform, on a side table keyed by the path's display
item (`displayList/drawnRowPoints.ts`), and the focus reads the points there as
it reads the item's path. They are worked out only when the focus reads them, so
a long line that nobody points at makes none. `.snap(stickiness)` runs the inner behavior to pick a line,
then picks that line's nearest point, with the current point's head start.
The focus on a line is the line's key and the row's index, so moving along a line draws the box again once per row
crossed, and not while the nearest row stays the same. The focus keeps the
row's index, not the row: a box that is open when the chart re-renders is
drawn over the new tree, and a flow that makes its rows anew (a `derive` that
copies them, any Python `derive`) gives it new row objects, so the row is read
at that index in the new mark's rows (`rowAt`). The box shows that
row (`tooltipContent(mark, row)`), and `seatBeside` seats it beside
the row's point, read from the line's geometry (`rowPoints`), with a marker
on the point, a white circle in the line's stroke (each drawn point keeps
the stroke of the item that drew it). In a future API this would read
`pointer().snap(selectAll("lines"), { by: ... })`.

A ribbon or area is a region and gives no points, and a line drawn from a
function (no rows) or a connector between marks gives none either: its box
describes the whole line, beside its end. TODO(#1395): the right behavior
there is a continuous focus that shows the function's value at the pointer
(Dragology's `between`, where snapping to rows is its `closest`), which needs
content that changes per pointer move without a re-run.

## The timer is a scale, not a tick counter

`timer()` is the odd input: nothing outside it writes it, so it is the one input
that drives itself. Its model is a **scale from a data domain onto wall-clock
time, used in the inverse direction**:

```
t() = scale(domain → [0, duration]).invert(elapsed)
```

Three consequences fall out of that, all of them in `inputs.ts`:

- **Elapsed is measured, not counted.** `base` holds elapsed as of the last
  pause or seek and `since` the `performance.now()` reading when the clock last
  started, so pause, resume and `.set(v)` are exact and a slow frame loses
  nothing. The `setInterval` period is a module constant (`SAMPLE_MS`, 16 ms) and
  deliberately not an option: it only decides how often the clock is SAMPLED, and
  a caller who wants coarser updates says so with a coarser `step`. "Is the clock
  running" is one signal (`playing`), read through `untrack` internally so the
  lazy start on first read does not make a spec depend on the play state.
- **The signal holds the emitted domain value, not elapsed.** A sample that
  lands on the same value writes nothing, so a quantized clock invalidates once
  per step rather than once per frame. A 365-day year over ten seconds costs 365
  pipeline re-runs, not 600.
- **`.set(v)` is the same scale forward.** Seeking is `elapsed := scale(v)`, and
  it deliberately leaves the playing state alone: whether a scrub pauses the
  clock is the widget's decision, not the clock's.
- **Play state is a readable, so it invalidates like one.** `isPlaying()` is
  tracked at its read location like every other accessor, so `play()`, `pause()`
  and the self-pause that ends a non-looping sweep all write it through one
  helper that invalidates the specs reading it — and only on an actual
  transition. It is its own dependency, separate from the value's, so a tick
  does not re-run a spec that reads only the play state. A spec whose caption
  says "pause" therefore refreshes on a `play()` from anywhere, not only on the click that happened to invalidate it
  for another reason.

### A timer ticks only while something reads it

The sampling interval is reference-counted on the clock's readers, the way MobX
suspends an unobserved computed (`onBecomeUnobserved`), TC39 Signals report
`watched`/`unwatched`, and RxJS's `refCount` unsubscribes from its source. The
readers are the two tiers a read can land in:

- **spec readers**: the runtimes in either of the clock's two reader sets
  (`specReaders`, one for the value and one for the play state), each a chart
  that read that readable outside `live()`. A runtime leaves every set when its
  chart unmounts (`InteractionRuntime.dispose`), and for the length of a
  re-resolve (`beginResolve`) until its read recurs;
- **paint readers**: the reactive computations that read the clock, such as a
  `live()` channel's attribute effect or a `sharedDecision`. A read under a
  Solid listener counts once (`getListener()`), and the listener's cleanup
  uncounts it (`onCleanup`), which runs when the computation re-runs or when
  its chart's root is disposed. This is the only place a live-tier read is
  visible: a `live()` channel on a plain node has no runtime at all, yet its
  paint effect still counts.

Three functions in `timer()` own this, and nothing outside it knows:
`isWatched()` says whether any reader of either kind remains (a paint reader,
or a non-empty reader set for either readable); `watch()`, called
on every read of `t()` or `isPlaying()`, counts the current reader and starts
the interval if the clock is playing; and the tick (`sample`) stops the
interval when it finds no reader left. The stop is lazy, one tick after the last
reader leaves, so a re-render that drops its read and makes it again in the
same pass does not restart the interval. `play()` starts ticking only if the
clock is watched.

Stopping is invisible because of the first consequence above: the value is
derived from elapsed wall time, never accumulated per tick. A clock that is
playing but not ticking has no reader except the one reading it now (a watched,
playing clock always ticks), so every read first catches the value up
(`catchUp`, the same `sample` the tick runs, including the self-pause at the end
of a non-looping sweep). A restarted clock therefore reads exactly what a clock
that never stopped would, and `day()` typed into a console with no chart on the
page still returns the current day.

A **quantized** domain — the band form (`domain: values[]`), or `[lo, hi]` with a
`step` — is the same equation with a band scale, and one number decides it: the
count of slots the loop covers (`values.length`, or `⌊(hi − lo)/step⌋ + 1`). Slot
`k` owns `[k·duration/N, (k+1)·duration/N)` of the period, so `invert` is
`⌊frac · N⌋` and `scale(v)` is the START of `v`'s slot. Two properties follow, and
both are the reason the mapping is written this way: the N slots tile the loop
evenly, so the LAST value is emitted like any other; and `set(v)` then a read
gives back exactly `v`. Spreading the slots over `[lo, hi]` instead — the
arithmetic this used to do — gives the last slot zero width, because `elapsed` is
folded into `[0, duration)` by the loop: `hi` was never reached, and `set(hi)`
read back as `lo`.

A **continuous** domain with no `step` keeps that fold as its meaning: `lo` and
`hi` are the same instant of a looping sweep, as 0° and 360° are the same angle,
so `hi` is approached at the instant before the wrap and not emitted. An author
who needs the high end as a value of its own gives the domain a `step`.

With no domain the scale is the identity onto `[0, duration]`, which is the plain
elapsed-milliseconds clock every other library exposes — the degenerate case, not
a separate mode.

Because it is a scale, a timer also exposes its range, `duration`, beside its
`domain`. A reader that needs to turn a stretch of the domain into time reads
them together: a staggered update inside a `time.sequence` gives its lag in
milliseconds, and fits it to the milliseconds between two keyframes
(`TimeTier.msPerUnit`, `src/animation/updateStagger.ts`).

## Controls are marks, not nodes

`widgets.ts` builds `slider` and `button` out of the same three pieces every
other spec uses: shapes, operators, and inputs. Three constraints decide their
shape, and all three are consequences of the architecture above rather than
widget-specific choices.

**What a control shows is painted; what sizes it is resolved.** A control's box
never depends on the state it displays: the slider's handle travels inside the
track and its readout is right-aligned in a reserved slot (both below). So the
slider reads `value()` and the drag state only at **paint**. The readout's text
and the handle's pressed shading are `live()` channels, and the handle's
position is a paint rule on the handle node (`INTERNAL_animate`, the hook the
build-in uses): lowered items are in pixels, so the rule moves the `cx` it was
lowered at by the change in the value's fraction times the travel mapped
through `toPixel`. The one resolve-time read is `readLive(value)`, the value
the handle is laid out at, which registers the input without making it a
pipeline dependency. The result is that a clock driving a slider patches three
attributes per tick and never re-lays-out the chart around it. The button's
caption is the opposite case: a different caption measures differently, so it
is read at resolve and re-measures, while its pressed shading is `live()`. The
known limit is the one every live geometry slot has: the frame the runtime
publishes records the handle where it was laid out, so its recorded box is
stale while the value moves. Nothing reads that box (the drag maps against the
track's box, and hit-testing goes through the DOM element, which moves).

**A control is a mark.** The layout pipeline is tree-consuming: lay a node out
twice and the second pass finds every operand already placed, so it keeps the
first placement. Whenever the spec around a control resolves again (a caption
changes, or the chart reads some other input), the control must build fresh
nodes — and a mark _is_ a deferred node constructor, re-invoked by whatever
operator holds it. So `slider(...)` returns a mark. Its `drag()`/`click()` input
and its write effect, by contrast, are created **once**, when the widget is made:
recreating them per resolve would grow the runtime's input list without bound and
drop a drag that is in flight. This is exactly the split every interactive story
already follows by hand — inputs outside the spec, reads inside it — packaged so
a caller cannot get it wrong. It also means the widget must be constructed
outside the render thunk, and that the thunk form of the terminal is mandatory
for a composition whose root is not a `chart()`.

**Hit-testing is by uid, not by geometry.** `DragOptions.hitTest` takes the hit
as well as the point, so a widget can accept exactly the drags that start on the
nodes it drew: it records the uids of its own two nodes on each build and matches
`hit.id` against them. The widget still computes no layout of its own — it asks by
identity, and the surrounding operators stay in charge of placement. Both controls
are the same three-part scaffold (`control` in `widgets.ts`): an input that only
accepts its own hits, ONE write effect created once, and a mark that builds the
picture on each resolve, so each widget contributes only geometry and a write.

**The pixel→domain map is absolute, through the frame.** The slider maps
`current.x` onto the fraction of the handle's travel it fell at, so a press on the
bare track lands the handle under the pointer and the handle then follows it. It
gets the track's on-screen box from `nodeBox(track.uid)` — the frame's own
record of where layout put that node, read off exactly as the conversions are.
The earlier design mapped `delta.x` from the press instead, because that box was
not reachable without a screen-CTM read back out of the DOM; recording boxes at
publish time removed the reason for the indirection, and with it the "clicking the
bare track does nothing" caveat. The handle's travel is still inset by the handle
radius (`w - 2r`), which keeps the handle on the track and the control's bbox
independent of the value, and the mapping uses that same travel so the handle's
center coincides with the pointer.

**Wrap is a cycle length, not a flag on the clamp.** With `wrap`, the raw
(unclamped) fraction is mapped and the quantized value folded modulo the cycle.
The cycle is `span` for a continuous domain — `hi` and `lo` are one point, as for
an angle — and `span + step` for a quantized one, because a quantized domain has
`span/step + 1` distinct slots and a cycle over them is that many steps long. Get
this wrong (fold a quantized domain modulo `span`) and the top value becomes
unreachable, identified with the bottom one.

**The readout's stability comes from its anchor, not from measurement.** The
value is a `text` node one gap right of the track, `textAnchor: "end"` at a fixed
x — and for text, `x` is the _anchor_, so the node's box runs leftward from it.
The widget is therefore the same width whatever the label says, and a value change
never jostles its siblings. The reserved slot width is a crude glyph-width
estimate over the two end labels; it decides only how close a long readout comes
to the track, and real measurement still happens where it belongs, inside the text
node at layout.

`click()` is the third pointer-shaped input, and it exists because a click is
neither a pointer state nor a drag: it is the pair press-then-release on one
target. It arms on pointerdown and commits on pointerup, accepting the release by
the same test the press passed (`hitTest` when given, otherwise "the same node"),
which is what lets a two-node control — a box plus its caption — read as one
target. It keeps a COUNT, not a table of click rows, so a button is "fire when the
count grows" rather than a callback registration. Treating an input as a dataset
(so a click history could itself be charted) is the real design for that, tracked
as #830.

The one thing not yet expressible declaratively is the **write**: the scaffold
runs each widget's Solid `createEffect` inside one `createRoot`, the same wiring
`DraggableThreshold` does by hand, and hands the disposer back on the mark as
`dispose()` rather than dropping it. Keeping it inside the widget means no spec
ever sees it; the principled replacement is a single declarative write primitive,
designed under #830.

## Animation: containment, twice

The `time` namespace is where the paint regime earns its keep, and both of its
constructs are worth reading as small cases of the incremental engine below
rather than as special rules. Neither reads the clock during resolve. Each reads
it once through `readLive` — to build the clock (a sequence's is lazy, because
its domain comes from the data) and to register it for events — and then per
frame, in paint position.

**`time.transition()`** (`tween.tsx`) consumes a run of already-placed keyframes
and paints the one mark the run passes through at the playhead. Two facts, two
tiers: which keyframes there are and where layout put them is decided at
resolve; which point of that run is showing is read at paint, inside live
geometry slots, so a tick patches four attributes of one item. The slots come
from one helper in `liveSlots.ts`, `setLiveItems`, which the build-in's paint
rule (`src/animation/paint.ts`) shares: it rebuilds the moving items at most
once per distinct playhead value, and each slot reads its own field off them.
What licenses the split is subtree containment. The node makes no size claim of
its own and contributes no domain values, so no value it produces can be seen
above it; and
it has no children to place, so "lay this subtree out again" IS "recompute this
one display item" — which is exactly what a paint-time thunk does. Containment
asks for one thing in exchange, and the node pays it: its layout box is the
whole trajectory, the union of the keyframes' placed boxes, not the box it
occupies at the current playhead. That is the same box a `line` through the same
keyframes claims.

**`time.sequence()`** is the same argument one step up. Its hold looks like a
change of structure — a different keyframe group draws — but every group is laid
out either way, and has to be: that is what makes the axes hold still. So the
clock decides nothing but which already-placed group is PAINTED, and the hold is
a live opacity installed on each group's subtree
(`GoFishNode.INTERNAL_visibleWhile`), with the band rule (`[t_i, t_{i+1})`,
unchanged) evaluated inside the thunk. The chart is laid out once however long
it plays.

The rule is read by every item under its keyframe, so paint asks it once per
tick and shares the answer: each rule becomes one decision for the paint
(`sharedDecision` in `live.ts`), a computation that re-reads the clock and
writes a signal only when its answer changes, and the items' opacity slots read
that signal. A tick then costs one evaluation per rule plus a patch for each
item whose keyframe changed its answer, however many rows the chart has. The
decision writes a signal rather than being a `createMemo` because Solid marks
everything downstream of a memo as pending on every input change, before it
knows the value held; that visit alone was one step per item per tick.

The two compose with nothing to coordinate. The keyframe marks a transition
moves emit nothing at all, since the moving mark is their drawing, and the
sequence's visibility thunks find nothing to act on. A trail behind the moving
mark is a separate layer of the same mark, a `time.history({ last })`: the
sequence gives each `time.history` inside a keyframe a visibility rule of its
own, set under the same sequence as the rule on the keyframe group, so for the
marks under it it stands in for the group's rule and widens the band to the
window `[T − last, T]`. Each rule reads what its window shows through one value
worked out once per playhead value and `last` (`sequenceWindow`).

The price is the live channels' standing one: what the display list carries, and
therefore what serialization and the runtime's hit-test frame see, is the value
lowered at resolve. A keyframe hidden at paint is still in the frame, so it
still answers to a pointer, and a headless `toDisplayList` shows every keyframe
with the shown ones at their own opacity and the rest at 0. And every keyframe
is still in the DOM: a sequence over tens of thousands of rows keeps that many
elements, hidden ones at opacity 0, so the browser's own paint of them is what a
tick costs once the script work is gone.

## Incremental outlook

This design is a step toward incremental layout, not a dead end. What survives a
future incremental engine: the **read-location dependency registration** (the key
refines from "input → chart" to "input → σ-scope", the affine-carrier-per-axis
scope being the natural measure/arrange invalidation unit), the
invalidate/coalesce scheduler shell, the recorded scales, and paint-level
reactivity (the leaf tier of any incremental engine). The kept steps are the first
part of such an engine: they stop the work per row, and the work per node is still
done in every run. What gets **replaced**: the
body of the re-render thunk — "rebuild everything through the builder" — which
becomes "re-run only the dirty scopes". The registrar scope, the `inLiveEval` flag and the
thunk-in-side-table paint path are stable regardless of which direction the
pipeline's incrementality takes (Solid-izing nodes as memos vs. salsa-style scope
memoization over the functional pipeline).

## This layer is JS-only

The reactive layer does not cross the Python↔JS IR bridge: `live()` callbacks and
input signals are JavaScript closures that cannot be serialized through the
`derive` RPC. The interaction stories are marked
[parity-exempt](/internals/python/parity). Everything here is available only from
the JavaScript API.
