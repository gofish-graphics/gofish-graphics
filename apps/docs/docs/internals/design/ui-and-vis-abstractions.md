---
title: "One Mechanism for a UI Feature and a Visualization Feature"
section: Speculative Notes
order: 36
status: speculative
---

# One Mechanism for a UI Feature and a Visualization Feature

A pattern keeps coming up in GoFish. User interface layout has a feature, and
data visualization has a feature, and other systems build them as two. In
GoFish they turn out to be one mechanism. This note records two cases. The
first is built. The second is a proposal.

## Relative lengths and data-driven sizes

User interface layout has relative lengths. A CSS grid track of `1fr` takes one
share of the space left after the fixed tracks. Visualization has sizes driven
by data. A bar of value 40 is 40 data units long, and a scale decides how many
pixels one data unit is.

In GoFish both are a claim on the same unknown. A **scope** is a subtree that
is laid out against one room. On each axis it has one unknown, **σ**, the
number of pixels in one unit. A bar of value 40 claims 40σ. An `fr(2)` length
claims 2σ (`lengthIn` in `src/ast/length.ts`), and a category band is
`fr(1)`. A pixel size claims a constant. The scope solves one equation for σ:
its claims plus its spacing equal its room
([Underlying Space](/internals/core/underlying-space#the-one-equation-and-three-roles-for-one-unknown)).
CSS's rule that fixed tracks come out first is not a separate rule here. A
constant has no σ in it, so the solve gives the shares exactly the room that
is left ([Size Claims](/internals/design/size-claims)).

```js
chart(north, { w: 400, h: 200 })
  .flow(spread({ by: "quarter", dir: "x", spacing: fr(0.25) }))
  .mark(rect({ h: "sales" }));
```

On x, each bar is one share and each gap is a quarter share. On y, each bar is
its sales in data units. Both axes are solved the same way.

The unit of σ depends on what sizes the axis. Where data sizes nothing in the
scope, σ is pixels per share. Where data sizes something, σ is pixels per data
unit, and a share on that axis is one data unit. The layout draws it that way
and warns that the axis mixes data-driven and flexible sizes
([percent / fr](/js/api/core/lengths)). Keeping the two apart would need one σ
per unit on an axis, which is not built
([Measure-Keyed Domains](/internals/design/measure-keyed-domains)).
`percent(n)` is not part of this mechanism. It is a fraction of a room that is
already known, not a claim on σ.

## Roles and scales (proposed)

None of this section is built. It is the scale ranges and themes proposal for
[#1324](https://github.com/gofish-graphics/gofish-graphics/issues/1324) and
[#1396](https://github.com/gofish-graphics/gofish-graphics/issues/1396).

Design systems have **roles**: values that name a job instead of a look, which
the context resolves. CSS has `var(--accent)` and `font-size: large`. SwiftUI
has `.headline` and `.secondary`. Material, Tailwind, Radix and the W3C design
tokens format have semantic tokens. matplotlib names its color cycle `"C0"` to
`"C9"`, and Vega has named ranges such as `range: "category"`. Visualization
tools have **scales**, which map data values to colors, sizes and fonts.

In the proposal a role is a value of an ordinary declared unit, written by
hand: `Tone("muted")`. A **unit** is what a column's values are measured in,
or the list of values they take. A theme is a record of scale definitions for
those units, spread into a chart's `scales`. The default options of marks and
guides refer to roles, so a nested chart restyles its whole subtree by
restating one definition. And because a role is just a value, data can be
mapped onto roles. Here the palette for the field `top` holds two `Tone`
values, and the `tone` scale from the theme resolves them:

```js
// proposed, not built
chart(totals, {
  scales: {
    ...Theme.dark,
    top: { color: Color.palette({ yes: Tone("accent"), no: Tone("muted") }) },
  },
})
  .flow(spread({ by: "lake", dir: "x" }))
  .mark(rect({ h: "count", fill: "top" }));
```

Semantic text sizes are the same case. `TextStyle` is a unit whose five values
are declared in order, from `caption` to `title`. A theme's range for it is a
table of fonts, and a text mark writes `font: TextStyle("title")`. Because it
is a scale, a column such as nesting depth can map onto fonts too.

The proposal surveyed about eighteen systems and did not find one that does
both with one mechanism. Vega's named ranges come closest: a named range is a
role that the configuration resolves. But no surveyed system lets data map
onto its roles. This is "not found", not "does not exist".

## What the pattern suggests

When a feature has precedent on both the UI side and the visualization side,
look for the one mechanism before adding a second feature.

Each side brings something. The UI side brings resolution by context: a value
is inherited down a tree, and a subtree can restate it. The visualization side
brings a mapping with a domain and a range, which a scope shares or owns. In
the first case, the scope's σ is both: every node in the scope reads it from
the scope, and it maps a value to pixels. In the second, a role is resolved by
context, and the thing that resolves it is a scale.

This is two cases, and one of them is a proposal. It is a question to ask in a
design round, not a law. For the broader argument that a visualization is a
kind of user interface, see
[Charts Are User Interfaces](/internals/design/ui-as-charts).
