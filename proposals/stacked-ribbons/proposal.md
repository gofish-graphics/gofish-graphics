# Stacked ribbons and anchors

An anchor is a hidden row of slots along one edge of a mark. The slots are made by ordinary operators over the mark's own rows, and ribbons, lines and labels attach to them by name.
This round defines the anchor by a rewrite into code that already runs on main today, and that code draws the full energy sankey.
Recommendation: keep the October design (the node brings its rows), spell the slots as a list of operators with the existing `join`, and name the edge with `at`.

Status: proposal, not implemented and not signed off. Issue #47 (stacked and divided ribbons: sankey, chord, parallel sets). The earlier rounds of this proposal are in git at commit `6a74f52c6` (`proposal.md`, `page.html`, `design-space.html`, `NOTES-*.md`).

## Terms

- **Anchor.** A named place on a mark that other marks attach to. GoFish already uses the word for the handles of a box (min, center, max, baseline). An anchor here is a place the user declares.
- **Slot.** One place inside an anchor. A slot is a hidden mark. It is an interval when it has a size and a point when it has none.
- **Edge.** A side of a mark named by axis: `x-min`, `x-max`, `y-min`, `y-max`, or the coordinate's own names such as `r-min`. These are the names `Placement.along({ at })` already takes.
- **End.** The part of a ribbon that touches a node. In a sankey each link has two ends.
- **Connector.** A mark drawn between other marks: `ribbon`, `line`, `arrow`.

## The proposal in five rules

1. `mark.anchor({ name, at, slots })` adds a hidden chart to the mark. The chart is laid along the edge `at`.
2. `slots` is a list of flow operators. They run over the mark's own rows. `join(table, { on })` brings in the rows of another table, as it does in any nested chart today.
3. Each slot is a hidden mark named `name`. Its size along the edge is the operator's `size`, measured on the mark's own scale. With no size the slot is a point.
4. Connectors reach slots the way they reach any named mark: `chart(selectAll(name))` with `group`, or `resolve` onto them.
5. A ribbon's width at each end is the size of its slot. The ribbon has no size option.

```js
rect({ w: 12, h: "value" }).anchor({
  name: "out",
  at: "x-max",
  slots: [join(links, { on: { name: "source" } }), stack({ size: "value" })],
});
```

```python
rect(w=12, h="value").anchor(
    name="out",
    at="x-max",
    slots=[join(links, on={"name": "source"}), stack(size="value")],
)
```

The anchor means this. Example 1 has the exact version that runs today, with its workarounds:

```js
layer([
  rect({ w: 12, h: "value" }),
  chart() // no data: the mark's own rows
    .flow(join(outs, { on: "name" }), stack({ by: "id", dir: "y" }))
    .mark(blank({ w: 12, h: "value" }).name("out")),
]);
```

## Examples

### 1. Energy sankey

Picture: `img/r2-real-today-energy-centered.png`. Rendered on current main with today's API. No emulation.

Proposed:

```js
layer([
  chart(nodes) // { name, depth, value }
    .flow(
      spread({ by: "depth", dir: "x", spacing: 150 }),
      spread({ by: "name", dir: "y", spacing: 10 })
    )
    .mark(
      rect({ w: 12, h: "value" })
        .anchor({
          name: "in",
          at: "x-min",
          slots: [
            join(links, { on: { name: "target" } }),
            stack({ by: field("id").sort("sourceOrder"), size: "value" }),
          ],
        })
        .anchor({
          name: "out",
          at: "x-max",
          slots: [
            join(links, { on: { name: "source" } }),
            stack({ by: field("id").sort("targetOrder"), size: "value" }),
          ],
        })
    ),
  chart(selectAll(["out", "in"]))
    .flow(group({ by: "id" }))
    .mark(ribbon({ fill: "source", opacity: 0.45 })),
]);
```

Today (runs on main, story `RealToday.stories.tsx` on branch `stacked-ribbons-real-today`):

```js
// Two copies of the links, keyed by the node each end sits on.
// `far` is the row of the node at the other end, computed by hand.
const outs = links.map((l) => ({ ...l, name: l.source, far: rank[l.target] }));
const ins = links.map((l) => ({ ...l, name: l.target, far: rank[l.source] }));
const by = field("id").sort("far", "desc");
const mid = { baseline: Baseline.middle() };

layer([
  chart(nodes) // value = max(sum in, sum out), computed by hand
    .flow(
      spread({ by: "depth", dir: "x", spacing: 150 }),
      spread({ by: field("name").sort(order), dir: "y", spacing: 10 })
    )
    .mark(
      layer([
        chart()
          .flow(stack({ by: "name", dir: "y", ...mid }))
          .mark(rect({ w: 12, h: "value", fill: gray })),
        chart()
          .flow(join(outs, { on: "name" }), stack({ by, dir: "y", ...mid }))
          .mark(blank({ w: 12, h: "value" }).name("end")),
        chart()
          .flow(join(ins, { on: "name" }), stack({ by, dir: "y", ...mid }))
          .mark(blank({ w: 12, h: "value" }).name("end")),
      ])
    ),
  chart(selectAll("end"))
    .flow(group({ by: "id" }))
    .mark(ribbon({ fill: "source", opacity: 0.45 })),
]);
```

What the anchor removes: the `layer` around the node, the two copies of the links table, the `blank` and its width, and the centered baseline on every stack.

### 2. Where the slack goes

A node can be longer than the ends on one side. D takes in 10 and sends out 8. The three spellings below leave out the `join` shown in example 1.

Pictures: `img/r2-slack-start.png`, `img/r2-slack-middle.png`, `img/r2-slack-end.png` (emulated).

```js
.anchor({ name: "out", at: "x-max", slots: stack({ size: "value" }) })                              // start
.anchor({ name: "out", at: "x-max", slots: stack({ size: "value", baseline: Baseline.middle() }) }) // middle
.anchor({ name: "out", at: "x-max", slots: stack({ size: "value", baseline: Baseline.end() }) })    // end
```

The word is the stack's own `baseline`. The stack's baseline sits on the same point of the edge: the start, the middle or the end. The default is the start, which is d3-sankey's rule.

Today only the middle can be written, and only by centering every stack in the node (picture `img/r2-real-today-centered-slack.png`, real). A `layer` has no alignment, and a baseline on one stack alone moves it off the node.

### 3. A node sized by its ends

Picture: `img/r2-node-from-anchors.png` (emulated; the node value is precomputed).

```js
chart(nodes) // { name, depth }: no value column
  .flow(/* as above */)
  .mark(
    rect({ w: 12 })
      .anchor({
        name: "in",
        at: "x-min",
        slots: [
          join(links, { on: { name: "target" } }),
          stack({ size: "value" }),
        ],
      })
      .anchor({
        name: "out",
        at: "x-max",
        slots: [
          join(links, { on: { name: "source" } }),
          stack({ size: "value" }),
        ],
      })
  );
```

Rule: a mark with no size along an anchored edge is as long as its longest anchor there. This is d3-sankey's node value, the larger of the two sides. It is possible because the slots are the node's own children, so their sizes are known before the node is placed.

Today this does not work. A `rect` with no `h` fills the room its parent gives it, not the extent of the stacks beside it (picture `img/r2-real-today-no-node-height.png`, real: every node gets the same height and they overlap). This is the open rule in #1292 (what a rect with no height does).

Shortcut for a first version: keep the node value in the node table.

### 4. School days: the nodes are drawn from the link rows

Picture: `img/anchors-school-days.png` (emulated in October).

```js
layer([
  spread({ dir: "y", spacing: 200 }, [
    chart(links) // { id, day, emotion, count }
      .flow(spread({ by: field("day").sort(DAYS), dir: "x", spacing: 60 }))
      .mark(
        rect({ w: "count", h: 4 }).anchor({
          name: "out",
          at: "y-min",
          slots: stack({ by: "emotion", size: "count" }),
        })
      ),
    chart(links)
      .flow(
        spread({ by: field("emotion").sort(EMOTIONS), dir: "x", spacing: 50 })
      )
      .mark(
        rect({ w: "count", h: 90, fill: "emotion" }).anchor({
          name: "in",
          at: "y-max",
          slots: stack({ by: "day", size: "count" }),
        })
      ),
  ]),
  chart(selectAll(["out", "in"]))
    .flow(group({ by: "id" }))
    .mark(ribbon({ fill: "emotion", opacity: 0.6 })),
]);
```

Each node is a group of link rows, so the slots need no `join`. There is one rule for the rows of an anchor: they are the mark's rows.

### 5. FrankenSankey: the cells of a stacked area carry the anchors

Picture: `img/anchors-frankensankey-nobar.png` (emulated in October, estimated data).

```js
// years: { year, decision, value }   links: { id, year, country, decision, value }
layer([
  spread({ dir: "x", spacing: 150, alignment: "end" }, [
    chart(years)
      .flow(
        spread({ by: "year", dir: "x", spacing: 22 }),
        stack({ by: "decision", dir: "y" })
      )
      .mark(
        rect({ w: 0, h: "value", fill: "decision" })
          .anchor({
            name: "out",
            at: "x-max",
            slots: [
              join(links, { on: ["year", "decision"] }),
              stack({ size: "value" }),
            ],
          })
          .name("area")
      ),
    chart(links)
      .flow(spread({ by: "country", dir: "y", spacing: 6 }))
      .mark(
        rect({ w: 14, h: "value" }).anchor({
          name: "in",
          at: "x-min",
          slots: stack({ by: "decision", size: "value" }),
        })
      ),
  ]),
  chart(selectAll("area"))
    .flow(group({ by: "decision" }))
    .mark(ribbon({ fill: "decision" })),
  chart(selectAll(["out", "in"]))
    .flow(group({ by: "id" }))
    .mark(ribbon({ fill: "decision", opacity: 0.55 })),
]);
```

Only the 2017 cells match link rows, so only they get slots. An anchor with no rows is empty and draws nothing, which is what a nested chart with an empty join does today.

### 6. Chord: gaps between the ends

Pictures: `img/r2-chord-grow.png` and `img/r2-chord-inset.png` (emulated).

```js
const chordPair = (d) => [d.from, d.to].sort().join("-");

layer([
  chart(cells, { coord: Coord.clock() }) // { from, to, value, lead }: the matrix; lead is the group with the larger value of the pair
    .flow(spread({ by: "from", dir: "theta", spacing: 0.04 }))
    .mark(
      rect({ w: "value", h: 16, fill: "from" }).anchor({
        name: "ends",
        at: "r-min",
        slots: stack({ by: "to", size: "value" }),
      })
    ),
  chart(selectAll("ends"))
    .flow(group({ by: chordPair }))
    .mark(ribbon({ inset: 2, fill: "lead", opacity: 0.67 })),
]);
```

Two rules for the gap between neighboring ends were drawn.

- **Inset (recommended).** The slots tile the group's arc with no gap. Each ribbon end is drawn in by `inset` pixels on each side. The ring is exactly the sum of its values. This is d3-chord's `padAngle` on ribbons, and `inset` already means this on `rect` and on the shape form of `ribbon`: paint only, the layout is unchanged.
- **Grow.** The slots are a `spread` with spacing, and the gaps make the group's arc longer than its values.

The ribbons are in the outer layer, which has no coord, and read the slots by `selectAll`. This is the rule from 2026-12-09 for lines under a coord.

### 7. Named ports

Picture: `img/r2-ports.png` (emulated).

```js
// boxes: { id, col }   inPorts, outPorts: { id, port, key }   edges: { from, to } hold port keys such as "mix.a"
layer([
  chart(boxes)
    .flow(
      spread({ by: "col", dir: "x", spacing: 130 }),
      spread({ by: "id", dir: "y", spacing: 40 })
    )
    .mark(
      rect({ w: 100, h: 90 })
        .anchor({
          name: "in",
          at: "x-min",
          slots: [join(inPorts, { on: "id" }), spread({ by: "port" })],
        })
        .anchor({
          name: "out",
          at: "x-max",
          slots: [join(outPorts, { on: "id" }), spread({ by: "port" })],
        })
    ),
  chart(edges)
    .flow(
      resolve(["from"], { from: selectAll("out"), key: "key" }),
      resolve(["to"], { from: selectAll("in"), key: "key" })
    )
    .mark(line({ from: "from", to: "to", curve: Curve.bezier() })),
  chart(selectAll(["in", "out"])).mark(circle({ r: 3.5, fill: "#d9534f" })),
]);
```

The slots have no size, so they are points. A `spread` with no spacing places them evenly along the edge. The node declares its ports, so a port with no edge still exists (`scale.k`, `sum.out`), and two edges to one port meet at one point (`sum.b`). The edges reach the ports with the existing `resolve`, because a slot is a named mark.

## What the hand-written version shows

The experiment on main (branch `stacked-ribbons-real-today`) answers what the anchor must add. Each row is a workaround in the code that runs today.

| Today's workaround                                                                                                                     | Evidence                                                             | What the anchor does                                                                                                      |
| -------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Every stack needs `Baseline.middle()`, and the node rect must be a one-part stack. Otherwise each column gets its own pixels per unit. | `img/r2-real-today-energy-pinned.png`                                | Slots are on the mark's own scale. An anchor never starts a scale scope.                                                  |
| The node value is computed by hand. A rect with no `h` fills its room.                                                                 | `img/r2-real-today-no-node-height.png`                               | A mark with no size along an anchored edge takes its longest anchor (later; a first version keeps the value in the data). |
| Slack can only be centered.                                                                                                            | `img/r2-real-today-centered-slack.png`                               | The stack's `baseline` places the block on the edge.                                                                      |
| The order of the ends is a column computed by hand, sorted `desc` because a stack counts up and a spread counts down.                  | `img/r2-real-today-pull.png` against `img/r2-real-today-ordered.png` | Still a column. See below.                                                                                                |
| Two copies of the links table, each with a `name` column, because `join` needs one shared key name.                                    | story code                                                           | `join(links, { on: { name: "source" } })`.                                                                                |
| Both ends share one name, because `selectAll` takes one name.                                                                          | story code                                                           | `selectAll(["out", "in"])`.                                                                                               |
| The `blank` is given the node's width so the ribbon can find the facing edges.                                                         | story code                                                           | `at` puts the slots on the edge.                                                                                          |

The first row is a finding about scale scopes and not about ribbons. In a spread along y, a `rect({ h: "value" })` in each slot shares one scale, and a `stack` of one `rect({ h: "value" })` in each slot does not: each slot becomes its own scope (`_node.ts`, `isScope`: pinned data in a slot). That differs from the rule of #1445 (only the root and a chart with `scales` start a scope) and from "marks lay out alike". It may be intended for small multiples.

### The order of the ends

d3-sankey orders the ends at a node by where the far node is. In this design the order is the stack's own sort over a column, such as `field("id").sort("targetOrder")`. The column has to be in the links data. This is a declared shortcut. The October page promised this order with no option, but that needs the slots to know which connector will pair them, which is the kind of rule a user has to guess at. The helpers in the sankey node layout proposal (`derive(order(links, ...))`) already compute a node's order from the links and are the natural place for this column.

## Additions to existing API

- `mark.anchor({ name, at, slots })`: new.
- `join(table, { on: { left: "right" } })`: a key with a different name on each side. Today `on` is one shared name.
- `selectAll([a, b])`: a list of names. Today it takes one.
- `ribbon({ inset })` in the connector form. Today `inset` is on the shape form.
- `stack({ size })` and `spread({ by })` with no child mark: inside `slots` the child is the hidden slot.
- A `spread` of point slots with no spacing places them evenly along the edge. Today a spread with no spacing does not do this.

Changed from October: `position` is now `at`, because `Placement.along({ at: "x-max" })` and `Spacing.pitch(distance, { at })` both use `at` for a named place on a box, and the label position strings turned out to be screen directions (`"outset-top"`). `data(table, { on }).flow(ops)` is now `[join(table, { on }), ...ops]`, because `join` is that operator and already works inside a nested chart. `ribbon({ from: "nodes.out", to: "nodes.in" })` is gone: the connector is today's bag form, and the pairing key is written (`group({ by: "id" })`).

## How it composes

- **Overlap check.** `anchor` is exactly a composition of existing operators (a `layer` of the mark and a nested chart), plus placement along an edge. `cut` divides a mark's interior into visible pieces with relative sizes. An anchor's slots are hidden, sit on an edge, and have data sizes on the mark's scale. The shared part is small: a 1D flow over the mark's rows.
- **Coordinates.** Slots are laid out in the mark's own space, so under `Coord.clock()` the `r-min` edge runs along theta. Connectors are written in an outer layer with no coord.
- **Labels.** A slot is a named mark, so `.label()` and `Placement.along` work on it as on any mark.
- **Curved outlines.** A slot row along the top of an ellipse needs layout along a path, which is the `Coord.along` work in draft PR #1455. Not in a first version.

## Runner-up: the connector brings the rows

```js
rect({ w: 12, h: "value" })
  .anchor({ name: "in", at: "x-min", slots: stack({ size: "value" }) })
  .anchor({ name: "out", at: "x-max", slots: stack({ size: "value" }) })
  .name("nodes");

chart(links)
  .flow(resolve(["source", "target"], { from: selectAll("nodes") }))
  .mark(ribbon({ from: ["source", "out"], to: ["target", "in"] }));
```

The anchor declares only where it is and how the ends that attach share it. The join is stated once, by `resolve`. This is how node-link tools do ports: the node declares them and the edge names them.

| System     | The node declares                                                                                      | The edge names                                                          |
| ---------- | ------------------------------------------------------------------------------------------------------ | ----------------------------------------------------------------------- | --------------- |
| Graphviz   | `a [shape=record, label="<in> in                                                                       | <out> out"]`                                                            | `a:out -> b:in` |
| React Flow | `<Handle id="out" type="source" position={Position.Right} />`                                          | `{ source: "a", sourceHandle: "out", target: "b", targetHandle: "in" }` |
| ELK        | `ports: [{ id: "a.out", layoutOptions: { "port.side": "EAST" } }]`, `portConstraints`, `portAlignment` | `{ sources: ["a.out"], targets: ["b.in"] }`                             |
| JointJS    | `ports: { groups: { in: { position: "left" } }, items: [{ id: "a", group: "in" }] }`                   | `source: { id, port: "a" }`                                             |
| TikZ       | built-in and shape-defined anchors                                                                     | `(a.east) -- (b.west)`                                                  |
| d3-sankey  | nothing; `linkSort` orders the ends                                                                    | `{ source, target, value }`                                             |
| PiCCL      | nothing; `link(collection, { linkByData, linkWidth })` packs the ends itself                           | a links table                                                           |

Why it is the runner-up: it does not reduce to code that runs today, a node cannot size itself from ends that arrive later, a port with no edge cannot exist, and the chord needs slots that hold the mark's own rows anyway. What would change the pick: if the default order of the ends (by the far node, with no column) matters more than these, since only this version can give it. Underneath, this version would mean "a flow over the links, grouped by a resolved ref and laid out in that node's box", which needs engine work: today a group's cell is stated in data, not taken from a placed mark.

## Not in this proposal

- Sankey node layout (layers, order, relaxation): the sankey node layout proposal.
- Arrows that pick a side of a box and clip to its outline: the October page (`design-space.html` at `6a74f52c6`, section "Arrows between boxes").
- The half violin, where bars are drawn in the slots: it is a nested chart placed on an edge, and would use `at` without `slots` being hidden. Left for a later round.

## Record of choices made in this round

- The node brings its rows (October's choice), now because it is the version that reduces to today's core.
- `slots` is a list of operators, or one operator. Not a builder with `.flow`, not a nested `chart()`.
- `at`, not `position`.
- Slack: the stack's `baseline`, default start.
- Chord gaps: `inset` on the ribbon.
- Order of ends: a column, sorted by the stack.
- Connectors: the bag form with a written key. No `"nodes.out"` path syntax.
