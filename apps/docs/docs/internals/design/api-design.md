---
title: API Design
section: Overview
order: 26
group: Design Philosophy
status: stable
---

# API Design

This page lists the rules GoFish uses to decide what its API looks like: how
operators are factored, where meaning lives, how things are named, and how a
design gets settled. Each rule names the case that settled it. The broader
reasons sit in the other pages of this group, and this page links to them
instead of repeating them. In particular, read
[What follows from it](/internals/design/principles#what-follows-from-it) for
the small core, polymorphic operators, clean breaks and loud errors, and
[Composition, Not Enumeration](/internals/design/composition-not-enumeration)
for why GoFish composes arrangements instead of listing them.

## Operators and marks

**One concept is one operator.** When two proposed operators are one idea to
the person using them, expose one operator and put the variation in an option
or a strategy. The label design first proposed both `.label()` and a separate
`annotate()`. It kept one `label` operator, and the other placement styles
became options of it rather than a second name. Reach for a second operator
only when the two ideas do not share a mental model.

**Overlap is fine at the edges, not in the middle.** Two operators may agree on
a small, degenerate set of specs. `spread` with zero spacing, `stack`, and a
one-dimensional bin all lay cells end to end, and each still covers far more
that the others do not (#48). An operator may also be exactly a composition of
others: a two-dimensional product bin is nested one-dimensional bins, and is
defined by that rewrite. What to avoid is a large but partial overlap, where
two operators cover much of the same ground by different routes. When a
degenerate overlap exists, build it through one shared mechanism so the
operators cannot drift apart.

**Stacks are in data space.** A `stack` glues its children's spaces into one
space, and a `spread` keeps them separate. So a stack adds data amounts, and
every part needs a continuous data space on the stack axis. It does not make
sense to stack pixels, nor to count a boundary's stroke width, since neither
is data. A part sized in pixels or by its content (a `rect({ h: 20 })`, a
`text`, an `image`, a nested `spread`) is an error at the stack that points
to `spread({ spacing: 0 })`: parts that only touch are a spread with no
spacing. A stack has no `spacing` either, since its parts touch by
construction.

**Prefer the simple general rule to a case split.** If a fix special-cases a
shape or a count (`length === 1`, the first element, a fallback value), ask
what the general operation is. Usually it has a known name in math or
programming languages. Reading one field off a group of rows used to unwrap a
one-element array. It became relational projection with a collapse when every
row agrees, the same rule SQL uses for a functional dependency, and that fixed
a nearby broken case too (see `pluck` and `project` in
[Three Surfaces](/internals/design-evolution/three-surfaces)). A unified rule
that breaks one or two old examples is better than a dispatch tree that keeps
them all; check what moved by rendering it, since an old render can be wrong.

**A default is sugar, not a branch.** When an option is left out, the engine
should act as if the user had written some ordinary value, and that value
should be one the user can write. An internal conditional ("if a rect has no
height, fill") is behavior users still have to reason about, but they cannot
read it, write it, or change it, because it has no spelling in their code. A
rect with no height takes its room: all of it in an overlay, and along a
chain what it needs plus a share of the slack. That rule has no spelling a
user can write yet, which is this smell, still open (#1292). The same rule is why chrome elaborates into nodes and constraints a
user could write (#1257). If no writable value matches a default, treat that
as a design smell to fix, not a feature.

**An operator reads its operands and never draws them as themselves.** A
region-compositing operator (`union`, `intersect`, `subtract`, `exclude`,
`atop`) reads each child's paint and region and draws one result. It has no
mode in which a child is drawn whole, untouched, beside the result, so
`paint` and `mask`, which drew one child as a surface or used it as a
stencil, are not operators: `atop` and an `intersect` with a hidden child say
the same (#1267).

**Alpha is shape.** A child's region is its alpha as drawn, with its fill, its
stroke and its opacity. There is no separate shape channel. `.hidden()` drops
a node's paint and keeps its shape, so a hidden child of a compositing
operator is a mask, and a filter that writes alpha
(`Effect.luminanceToAlpha`) makes a luminance mask (#1267).

**A node's box is as tight as the visible result allows, while staying cheap
to compute.** An intersect's box is the overlap (#1267).

**Data always flows as lists.** Every step takes a list and gives back a list.
A split turns a list into a list of groups and never looks inside an item, so
an item may itself be an array. With no `by`, a split puts each item in its own
group (#998). Do not add checks or errors on the shape of an item. Grouping by
position is a key helper on `by`, not a nested array.

**Marks lay out alike.** Swapping a mark for a rect of the same width and height
gives the same layout, in either axis direction. Text follows this too: its `y`
is the top or bottom edge of its box, like a rect, and its baseline is only an
explicit anchor that alignment can ask for (#681).

**Channels are chosen by how they aggregate.** A mark option's channel kind
follows what the option means when a group has more than one row: sizes sum,
positions average, colors and raw content read the first row. Pick the kind by
meaning even when two kinds agree on the example at hand, and add a kind when
none fits. See [Mark Channel Types](/internals/frontend/channels).

## Data types

**Meaning lives on the data type.** Where a bar starts, whether an axis is
centered, and whether a value can be stacked are properties of the data, so the
data type carries them. The axis then shows that type. This follows Mackinlay's
expressiveness principle: the picture should say exactly what the data says. A
signed bar grows both ways from its measure's zero, not from an axis default of
zero with an override knob (#773). Data types declare what they can do, marks
and operators declare what they need, and a mismatch is a loud error that
names the missing trait (#984). See
[Column types](/internals/core/underlying-space#column-types-typed-data).

**Units are types.** A unit of measure on a value is a type, not a preference.
When an explicit annotation and an inferred one disagree, such as a field
tagged in millimeters meeting a bin that produced counts, that is a type error,
not an override (#452). A bare field name with no annotation is a weak default
and yields to either real source. See
[Measures: units are types](/internals/core/underlying-space#measures-units-are-types).

**Traits get plain names.** A trait is named `Has<Thing>` for a
property and `Can<Verb>` for an operation: `HasZero`, `HasOrder`, `HasCycle`,
`CanSum`, `CanNegate`. These read at a glance for someone who is not a
mathematician. Math names like monoid or torsor appear only in the docs, as
analogies. The builder word that declares a trait names what the user gets,
not the trait itself: `Trait.summable()` declares `CanSum`, as `Trait.diverging()`
declares `HasMidpoint`. A trait of amounts sits on the unit, which is
declared once and shared by its columns, so one unit cannot both add up and
not.

**A unit is a domain plus traits.** A unit definition,
`Unit(name?, { domain?, traits? })`, keeps which values exist apart from
everything else about them. The `domain` says only which values exist:
`Domain.discrete(levels)` lists them, and `Domain.continuous({ min, max })`
gives the ends of the numbers, either of which may be left out. Ends can also
belong to one column of a unit (revenue stops at 0 and profit does not, both
in USD), so a column's record takes a `domain` too. The `traits` say everything else, as a
list: an order (`Trait.ordered()`), a midpoint the values diverge from
(`Trait.diverging(midpoint?)`), summing (`Trait.summable()`), having no real zero (`Trait.point()`), joined ends (`Trait.cyclic()`). So levels in
order (ordinal) are `Domain.discrete(levels)` with `Trait.ordered()`, and
without it they are nominal. The word follows Rust, where a type declares
the traits it implements. A trait may imply another, as a Swift protocol or
a Lean class implies its parents: `Trait.diverging()` implies
`Trait.ordered()`, since a midpoint is a point along an order, so it can be
written alone. Listing both means the same unit. A trait may need a domain (an order here is an order of
listed levels, so `Trait.ordered` needs `Domain.discrete`) or a name
(`Trait.summable` belongs to a unit, and a unit is known by its name); a
definition that breaks that is an error when it is made, not when it is
drawn. `Trait.point()` excludes `Trait.summable()`, since two points (two
dates, two temperatures) do not add up. It fills in one key, the unit of the
points' differences, and a unit has a zero exactly when it lacks that key,
so nothing else records the zero. `Trait.cyclic()` joins the two ends of the
domain, so it needs a domain of levels or of numbers with both ends. The
period is the length of the domain, and no one writes it. It is one trait for
a compass of eight points and for degrees. It excludes `Trait.ordered()`,
since a loop has neighbors but no first or last, `Trait.diverging()` and
`Trait.summable()`, and over numbers it implies `Trait.point()`. An operator
reads the loop from the column's type and has no option that says it again:
`time.sequence` repeats because its field is a cycle. The ends of a domain are the default of the domain a chart's `scales` states, so a fact about the data sets the axis
and a chart can still choose another one. An axis of a coordinate space
declares its own ends (a ternary share is at least 0) and its own turn (an angle) in the same records (`HasEnds`, `HasCycle`). A size must fit the ends of its column and of its axis, and a line closes when the key it runs along and its axis are both a loop.
`Domain` and `Trait` are families, but never
reach the wire: the wire carries the traits they expand into. Named types such as `Price` or `Revenue` are sugar over the
traits, like chart templates over operators, so design the traits
first.

**GoFish draws data, it does not transform it.** GoFish is a visualization
library, not a data transformation library. It builds in only simple
summaries of one column per group: sum, mean, median, min, max, count and
the like. Computing those beforehand would add columns to the table that
exist only for the picture. `map` and `reduce` take the user's own callback
over one column for the same reason. Anything more, such as a fit or a
computation that combines columns, is a data transform. The user writes it
in `derive` or before the visualization, and returns rows that keep the
original column names, so the axes and units join. A least-squares trend
line over a scatter is a `derive` that returns two rows, the line's ends,
named like the scatter's columns, drawn with `line({ x, y })`. GoFish has
no built-in regression, smoothing or other fit in a channel. A helper that
does one is a function of rows for `derive`.

**A smoothing belongs in `derive`: `kde` is the worked example.** A kernel
density was once a field method, `field(x).density()`, while `median()` of the
same field read the data. One field then gave two different distributions,
and its median did not sit at the middle of its density's area. Now
`derive(kde("x"))` smooths the rows into one row whose column `x` holds a
distribution, a value like any other. After it, every member of `field("x")`
reads that one distribution, so its density, cdf, quantiles, median and mean
agree. Before it, the field reads the data. A visualization that wants the
data's median on a kernel density, as ggplot2's `geom_violin` and seaborn's
`violinplot` draw it, reads the median before the `kde` and keeps it as a
column. On a column of numbers, `density()` is an error that names
`derive(kde(...))`. See [`kde`](/js/api/dist#kde).

**Add a type only where a real example forces it.** A type earns its place by
removing a special case that a real example runs into. For time and binning,
only "a key is a cell" was needed at first; region types and schema
declarations wait until an example needs them (#48).

## Naming

**Survey precedent first, and prefer a name that already exists.** Before
proposing any name, look at what other systems call the same thing, and show
that survey with the proposal.

- For data transformations, start with polars, then dplyr and tidyr, SQL and
  Vega-Lite. pandas is corroboration, not the tiebreaker. A no-argument
  `filter()` that drops nulls was rejected because `filter` takes a predicate
  everywhere; the polars name `dropNulls()` was used instead (#742).
- For layout and placement, look at Typst, SwiftUI, CSS, Apple Auto Layout,
  TikZ and design tools such as Figma. `spread`'s `mode` became `anchor` because
  Auto Layout anchors, TikZ anchors and CSS anchor positioning all use that word
  for a named point on a box (#762). That option then moved into the value of
  `spacing`, since it changes what the spacing measures: `Spacing.box(gap)`
  between facing edges, and `Spacing.pitch(distance, { at })` between the same
  point on each child, the typographic word for a fixed distance between
  repeated items.
- For data types, typed precedent wins: Lean mathlib, the JS Temporal API,
  java.time, polars dtypes, and [Flint](/internals/design/flint-chart-notes).
  When a visualization library solves the same problem with a workaround, such
  as an axis "zero" toggle or a hand-computed offset, name it as a workaround
  and do not copy it.

**Use existing words, and define terms on first use.** Prefer a word with an
established outside meaning to a new coinage: "scale factor" over a symbol,
"size request" over an invented noun. Define every term of art the first time
it appears. Drop a term that is not doing work.

**Do not reuse a word that already means something in visualization.** "Facet"
already means small multiples, so the handles of a box are anchors (min,
center, max, baseline) and its extent is its size. Two-sided extent around a
baseline is `ascent` and `descent`, the font-metrics names, not height and
depth, which read as the y and z axes (#773).

**Designers' names over specialist names.** The region-compositing operators use
Figma's boolean-operation names, not the Porter-Duff names: `union`,
`intersect`, `subtract` and `exclude`, never `over`, `in`, `out` or `xor`
(#196, #404). `atop` keeps its Porter-Duff name, which Figma has no word for
(#1267). The frontend IR and the display list use the same names. See [Region compositing](/js/api/operators/region-compositing).

**A name says the shape of its value.** A singular noun gives one thing and a
plural verb gives a collection: `ref` and `selectAll`, never `refAll` (#510).
See [Singular and plural](/js/concepts/refs-and-selection#singular-and-plural).
Name lookup follows one scoping rule; see
[Name Resolution & Scoping](/internals/core/names-and-scoping).

**One key across a family, and roles above the axis split.** Operators that
split data all use one `by` key. It takes a string for one axis and an object
for two; there is no `xBy` or `yBy`. In the same way, an option names its
semantic role first and carries its direction inside, as in a tree layout's
`parentChild: { type: "spread", dir: "y" }`, rather than splitting into `x.*`
and `y.*` options. When GoFish embeds another system's grammar, it renames that
grammar's options to GoFish's words and moves per-node styling into a mark
function (the GoTree port, #461).

**Nest a role instead of prefixing its name.** When several options share a
prefix, such as `labelAngle` and `labelAlign`, the prefix is a hierarchy
written into the names. Write it as structure instead: one option named for
the role, with its details inside, as in `label: { angle, align }`. The
grouping is then visible, the role can be passed as a whole, and a new detail
is a new key, not a new name. CSS shorthands and ggplot2's `element_text`
group settings the same way. Vega-Lite's flat `labelAngle` and `labelAlign`
are the pattern to avoid (#1133).

**Calls, methods and options say how much the parts know about each other.**
A function call joins parts that are independent, or that pass very little
between them: `chart(data)`, `field("x")`, `layer([a, b])`, and the operators
handed to `.flow(spread(...), stack(...))`. A method chain is a universal
interface that can read the caller's internal state, and even branch on it,
or turn it into a new object: `.bin(...)` reads the field's type (a time
column takes `Calendar`, a number takes `Binning`), `.format(fn)` sees fields that
depend on the partition it is called on, `.sort()` uses the type's order, and
`chart(...).flow(...).mark(...)` builds a spec step by step. An option is a
local adjective of one thing, usually specific to its kind, such as
`Calendar.month({ every: 3 })`, `Calendar.week({ start })` or
`Binning.hex({ radius })`; a few, such as `w`, `h` and `fill`, apply almost
everywhere. So `every` is an option, because it describes the month
partition and reads nothing from a parent, while `.format(fn)` is a method
(#1133).

**A method has a function twin only for a one-child operator.** When an
operator takes one child, a method on the child may spell the same call, and
both build the same node: `image(...).cut(opts)` is `cut(image(...), opts)`.
A method that sets a field of the node (`.name`, `.zOrder`, `.hidden`) or
reaches outward from it (`.label`, `.relate`) has no function twin (#1267).

**Strategy families are uppercase namespaces.** When an option's value is one of
several named strategies, the family is a capitalized namespace such as
`Overlap.separate` or `Curve.monotone` (#1013). A kind with no required option
is a value as it is, and calling it sets options: `Curve.monotone` is
`Curve.monotone()`, and `Calendar.month({ every: 3 })` sets the step. A kind
with a required option is a call only, as in `Binning.step(0.5)` (#1133). A
family is a capitalized noun for what one member is. When the members are the
ways an operator does its work, the noun is what the operator makes
(`Tiling`, `Packing`, `Binning`, `Placement`), and it is never the operator's
own name. The option key is always the same word in lowercase:
`curve: Curve.monotone`, `tiling: Tiling.voronoi`,
`placement: Placement.around`, `effect: Effect.grayscale`. The rule does not
apply where there is no single keyed slot. Several slots are named by their
roles, as in `.transition({ enter, exit })` and an axis's `levels`, a list of
`Calendar` units with one per level. A family whose members stand beside the
values of a channel keeps the channel's name, as `Pattern` does in `fill` and
`stroke`, where a pattern is a paint beside a color. A method whose only argument
is the strategy takes it bare, as in `.bin(Binning.step(0.5))`. `pack` will
follow the rule with `pack({ packing: Packing.circles })` when it gets a
second strategy (#1355). An option may also take a bare value as shorthand
for one member: a bare `spacing` amount is `Spacing.box(amount)`. The
details, and why an option with one strategy has no option at all, are in
[Three Surfaces](/internals/design-evolution/three-surfaces).

**Say "visualization" unless it is a chart.** GoFish draws charts, diagrams,
simulations and teaching figures on one substrate. Prose and examples say
"visualization" unless the subject really is a statistical chart.

## The Python surface

Python is Pythonic. Children or data are the first positional argument, and
every option is a keyword argument, in both the pipeline form and the
combinator form: `spread([a, b], dir="x", spacing=0)`, never a dict of options.
Functions, methods and keyword arguments are snake_case (`select_all`,
`stroke_width`) and classes stay PascalCase. The wire format stays camelCase,
and the generated wrapper translates (#1008). See
[Generating the Python factory layer](/internals/frontend/serialization#generating-the-python-factory-layer).

## Change and dependencies

**Break cleanly.** See
[What follows from it](/internals/design/principles#what-follows-from-it). In
practice: no shims, no deprecated aliases, no options that are accepted and
ignored, and every call site in the repo migrated in the same change.

**A dependency must be the best at its job.** Compare against the platform
standard first, then small focused libraries, then large ones, and say why the
pick wins. Time handling uses the Temporal API and `Intl.DateTimeFormat`, not
d3-time, which cannot handle IANA time zones (#1057). A library is not chosen
because other visualization libraries use it.

## How a design gets decided

**Hard examples are central.** Test a design on the hardest real examples, not
just the easy ones: calendars and time, H3 hexagon grids, map regions,
published data that is already aggregated. Simple examples fit many designs.
Hard ones narrow the choice, and they often reveal the data type that makes the
special cases go away (#48).

**Show the candidates for real.** Present each candidate spelling on the real
motivating examples, rendered, not as hypothetical snippets.

**Sign off on syntax before implementing.** Agreement in a discussion is not a
decision. The exact spelling is approved first, because that is often when a
better factoring appears: a proposed `.connect(mark, { by })` became a `by` on
the relational mark plus `.layer()` scope (#748).

**Exploration gets a design-space document.** An open question ("how could we
add X?") gets a document that lays out the independent choices, several API
shapes with their trade-offs, and open questions. It does not get a single plan
or an early recommendation.
