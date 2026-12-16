# Stacked ribbons and anchors

An anchor is a hidden mark that connectors attach to. A mark's anchors hang off it: `.anchor({ name, at }, chart)` puts an ordinary chart on one edge of the mark, and that chart's marks are the anchors.
Almost all of this runs on main today. The pictures below marked "real" are drawn by today's library, with `blank` standing in for `anchor`.
The proposal adds three things: the `anchor` mark, the `.anchor(...)` modifier that hangs a chart off a mark, and `anchors()`, a step in a flow from marks to their anchors.

Status: proposal, not implemented and not signed off. Issue #47 (stacked and divided ribbons: sankey, chord, parallel sets). Earlier rounds are in git: October at `6a74f52c6`, the `.anchor({ name, at, slots })` round at `ef2d6353a`, the round with anchors as charts inside the node's mark at `f725da3a5`.

## The proposal

1. **An anchor is a mark.** `anchor({ size })` draws nothing. A ribbon, line or arrow can end on it. Its `size` is its length along the direction of the operator that lays it out, on the same scale as its neighbors. With no size it is a point.
2. **A mark's anchors hang off it.** `.anchor({ name, at }, chart)` puts a chart on one edge of the mark (`at`: `"left"`, `"right"`, `"top"`, `"bottom"`). The chart has no data, so it takes the mark's own rows, as a nested `chart()` does today. `join` brings in the links, `stack` or `spread` lays the anchors out.
3. **The modifier means a `spread`.** `m.anchor({ at: "right" }, c)` is `spread({ dir: "x", spacing: 0 }, [m, c])`, and a second anchor wraps the first the same way. That runs on main today. Where the slack goes and how tall the node is are whatever that spread already does. `alignment` on the modifier is that spread's `alignment`.
4. **Anchors belong to their mark.** Nothing outside sees `in` or `out` except through a node. In a flow, `anchors()` goes from each mark to all of its anchors and `anchors("out")` to one set. As the source of a `resolve`, `anchors("out")` reads the same marks the tier was given. One node's anchors are the path `ref(node).out`, the same paths Bluefish-style diagrams use.
5. **A ribbon's width at each end is the size of its anchor.** The ribbon has no size option.

## How to write it

Every form below hangs the anchors off the mark, means the same `spread`, and draws the same pictures. They differ only in how much is written and what it reads like. The node is the energy sankey's; the port and the school-days bar are shown where a form changes them.

What has to be said for one set of anchors: its name, its edge, which rows it gets, how they are divided, and how long each one is. Everything past that is overhead.

### A. A whole chart inside the modifier

```js
rect({ w: 12, h: "value" })
  .anchor(
    { name: "in", at: "left" },
    chart()
      .flow(
        join(links, { on: { name: "target" } }),
        stack({ by: "id", dir: "y" })
      )
      .mark(anchor({ size: "value" }))
  )
  .anchor(
    { name: "out", at: "right" },
    chart()
      .flow(
        join(links, { on: { name: "source" } }),
        stack({ by: "id", dir: "y" })
      )
      .mark(anchor({ size: "value" }))
  );
```

The meaning written out in full. Nothing is new inside the modifier. It is long, and `chart()` says nothing: the reader has to work out that this chart is a row of anchors.

### B. The mark flows on, and the anchor is the sink (recommended)

```js
rect({ w: 12, h: "value" })
  .flow(join(links, { on: { name: "target" } }), stack({ by: "id", dir: "y" }))
  .anchor({ name: "in", at: "left", size: "value" })
  .flow(join(links, { on: { name: "source" } }), stack({ by: "id", dir: "y" }))
  .anchor({ name: "out", at: "right", size: "value" });
```

```js
// a box with ports
rect({ w: 100, h: 90 })
  .flow(join(inPorts, { on: "id" }), spread({ by: "port", dir: "y" }))
  .anchor({ name: "in", at: "left" })
  .flow(join(outPorts, { on: "id" }), spread({ by: "port", dir: "y" }))
  .anchor({ name: "out", at: "right" });
```

```js
// a school-days bar: its own rows, no join
rect({ w: "count", h: 6 })
  .flow(stack({ by: "emotion", dir: "x" }))
  .anchor({ name: "down", at: "bottom", size: "count" });
```

A chart is `chart(data).flow(...).mark(...)`. A mark with anchors is `mark.flow(...).anchor(...)`: the mark's rows flow on through the same operators, and the sink is an anchor in place of a mark. There is no `chart()` and no `anchor` mark to nest, and it reads in the order things happen.
`m.flow(ops).anchor({ name, at, size })` is short for form A, so the meaning stays writable.
What it costs: a mark gets a `.flow` method, and a `.flow` on a mark must be followed by `.anchor`. Each `.flow` starts again from the mark's rows.

### C. The operators are arguments of the modifier

```js
rect({ w: 12, h: "value" })
  .anchor(
    { name: "in", at: "left", size: "value" },
    join(links, { on: { name: "target" } }),
    stack({ by: "id", dir: "y" })
  )
  .anchor(
    { name: "out", at: "right", size: "value" },
    join(links, { on: { name: "source" } }),
    stack({ by: "id", dir: "y" })
  );
```

One call per set of anchors and no new method on a mark. The same content as B, but the sink is written before the flow that feeds it, so it reads backwards, and the operators sit in an argument list that is a flow in all but name. This is the `slots` list again without its brackets.

### D. One bag of options, no operators

```js
rect({ w: 12, h: "value" })
  .anchor({
    name: "in",
    at: "left",
    rows: links,
    on: { name: "target" },
    by: "id",
    size: "value",
  })
  .anchor({
    name: "out",
    at: "right",
    rows: links,
    on: { name: "source" },
    by: "id",
    size: "value",
  });
```

```js
// a box with ports
rect({ w: 100, h: 90 })
  .anchor({ name: "in", at: "left", rows: inPorts, on: "id", by: "port" })
  .anchor({ name: "out", at: "right", rows: outPorts, on: "id", by: "port" });
```

The shortest form that still hangs off the mark. The rule would be: a set of anchors divides its edge, one anchor per value of `by`, each as long as its `size`, or an equal share with no `size`. It reads like a mark with channels.
What it costs: the bag has to grow its own `sort`, `spacing`, `alignment` and join options, which are `stack`, `spread` and `join` again under other names. Anything those operators can do that the bag has no option for cannot be written.

### E. The connector brings the rows

```js
chart(nodes)
  .flow(
    spread({ by: "depth", dir: "x", spacing: 150 }),
    spread({ by: "name", dir: "y", spacing: 10 })
  )
  .mark(rect({ w: 12, h: "value" }))
  .layer(
    chart(links).mark(
      ribbon({
        from: { node: "source", at: "right" },
        to: { node: "target", at: "left" },
        size: "value",
      })
    )
  );
```

No anchors at all: the ribbons name the edge they leave from and stack there. This is the Graphviz and d3-sankey model and the shortest of all. It is here as the floor to measure the others against. It was the runner-up in October and lost because a port with no edge cannot exist, the order and spacing of the ends have nowhere to be said, and the stacking is a rule inside `ribbon`.

### Side by side

|                                              | A. whole chart                        | B. mark flows on                  | C. operator arguments   | D. one bag                                    | E. connector brings rows                |
| -------------------------------------------- | ------------------------------------- | --------------------------------- | ----------------------- | --------------------------------------------- | --------------------------------------- |
| Hangs off the mark                           | yes                                   | yes                               | yes                     | yes                                           | no anchors                              |
| Reads like the rest of the language          | yes, but generic                      | yes: `flow` then a sink           | partly: sink first      | like a mark's options                         | yes                                     |
| New things to learn                          | `.anchor(opts, chart)`, `anchor` mark | `.flow` on a mark, `.anchor` sink | `.anchor(opts, ...ops)` | `.anchor` bag with its own layout options     | `from`/`to` with `at`, `size` on ribbon |
| Reuses `join`, `stack`, `spread` as they are | yes                                   | yes                               | yes                     | no, copies them                               | no, hides them                          |
| A port with no edge                          | yes                                   | yes                               | yes                     | yes                                           | no                                      |
| Short for something writable                 | is the long form                      | short for A                       | short for A             | short for A only where the bag has the option | no                                      |

Recommendation: B. It is the only form that is both short and made of the language's own parts, and it is the form of "anchor is the sink". A stays as its meaning. D is the pick if the bag's short list of options is enough and the copy of `stack` is acceptable.

The examples below are written in form A, the long form, because every other form is short for it.

## Examples

### 1. Energy sankey

Picture: `img/r3-energy.png`. Real: rendered on main today.

Proposed:

```js
chart(nodes) // { name, depth, value }
  .flow(
    spread({ by: "depth", dir: "x", spacing: 150 }),
    spread({ by: "name", dir: "y", spacing: 10 })
  )
  .mark(
    rect({ w: 12, h: "value" })
      .anchor(
        { name: "in", at: "left" },
        chart() // no data: this node's row
          .flow(
            join(links, { on: { name: "target" } }),
            stack({ by: field("id").sort("sourceOrder", "desc"), dir: "y" })
          )
          .mark(anchor({ size: "value" }))
      )
      .anchor(
        { name: "out", at: "right" },
        chart()
          .flow(
            join(links, { on: { name: "source" } }),
            stack({ by: field("id").sort("targetOrder", "desc"), dir: "y" })
          )
          .mark(anchor({ size: "value" }))
      )
  )
  .layer(
    chart() // no data: the nodes from the tier before
      .flow(anchors(), group({ by: "id" }))
      .mark(ribbon({ fill: "source", opacity: 0.45 }))
  );
```

The real picture is drawn with `alignment: "middle"` on the node, because today the default alignment gives each column its own scale (see the table below). With that fixed, this code draws it with any slack at the top of the node.

Today (runs on main, story `RealToday2.stories.tsx` on branch `stacked-ribbons-real-today`). The modifier is written out by hand as its `spread`.

```js
// Two copies of the links, keyed by the node each end sits on.
// `far` is the row of the node at the other end, computed by hand.
const outs = links.map((l) => ({ ...l, name: l.source, far: rank[l.target] }));
const ins = links.map((l) => ({ ...l, name: l.target, far: rank[l.source] }));

const ends = (table) =>
  chart()
    .flow(
      join(table, { on: "name" }),
      stack({ by: field("id").sort("far", "desc"), dir: "y" })
    )
    .mark(blank({ w: 0, h: "value" }).name("end"));

layer([
  chart(nodes)
    .flow(
      spread({ by: "depth", dir: "x", spacing: 150 }),
      spread({ by: field("name").sort(order), dir: "y", spacing: 10 })
    )
    .mark(
      spread({ dir: "x", spacing: 0, alignment: "middle" }, [
        ends(ins),
        rect({ w: 12, h: "value", fill: gray }),
        ends(outs),
      ])
    ),
  chart(selectAll("end"))
    .flow(group({ by: "id" }))
    .mark(ribbon({ fill: "source", opacity: 0.45 })),
]);
```

The differences, which are the whole proposal:

| Today                                                               | Proposed                                  | Why                                                                                                                                            |
| ------------------------------------------------------------------- | ----------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| a `spread` glyph of `[ends(ins), rect, ends(outs)]` written by hand | `rect(...).anchor({ name, at }, chart)`   | The anchors hang off the mark they belong to, and `at` says which edge.                                                                        |
| `blank({ w: 0, h: "value" })`                                       | `anchor({ size: "value" })`               | A word for what it is. `size` follows the operator's direction, so moving the anchors to the top of a node does not mean swapping `h` for `w`. |
| `chart(selectAll("end"))`, a name looked up in the whole layer      | `.layer(chart().flow(anchors(), ...))`    | Namespacing. Anchors are seen only through their node. Today two sankeys in one layer connect to each other's ends (tested).                   |
| Two copies of the links with a renamed key                          | `join(links, { on: { name: "source" } })` | `join` takes one shared key name today.                                                                                                        |

### 2. Where the slack goes

D takes in 7 and sends out 5, so its out side has slack. Nothing is proposed here. These are what the node's `spread` does today.

Pictures: `img/r3-slack-start.png` (default alignment) and `img/r3-slack-middle.png` (`alignment: "middle"`). Both real.

`inChart` and `outChart` are the anchor charts from example 1.

```js
rect({ w: 12, h: "value" })
  .anchor({ name: "in", at: "left" }, inChart)
  .anchor({ name: "out", at: "right" }, outChart);
```

```js
rect({ w: 12, h: "value" })
  .anchor({ name: "in", at: "left", alignment: "middle" }, inChart)
  .anchor({ name: "out", at: "right", alignment: "middle" }, outChart);
```

Runs today as:

```js
spread({ dir: "x", spacing: 0 }, [
  ends(ins),
  rect({ w: 12, h: "value" }),
  ends(outs),
]);
```

```js
spread({ dir: "x", spacing: 0, alignment: "middle" }, [
  ends(ins),
  rect({ w: 12, h: "value" }),
  ends(outs),
]);
```

- By default each stack of ends starts at the node's zero, like a stack beside a bar. Stacks grow up, so the slack is at the top.
- `alignment: "middle"` on the node's `spread` centers the ends on the node.
- `alignment: "start"` and `"end"` draw the same picture as the default. A stack keeps its zero on the shared baseline whatever the alignment says (`alignment.ts`: "a pinned child sits at its own data position either way"). So there is no way today to put the ends at the top of the node. That is a property of stacks and alignment in general, not of anchors.
- With the default alignment the energy data gets a different scale in each column today (see the table below), so example 1's real picture uses `"middle"`.

### 3. A node sized by its ends

Nothing is proposed here either. How big a mark with no size is, is the rule for every mark with no size (#1292).

Pictures: `img/r3-node-enclose.png` and `img/r3-node-no-height.png`. Both real. The nodes table has no `value` column.

```js
chart(nodes) // { name, depth }
  .flow(
    spread({ by: "depth", dir: "x", spacing: 100 }),
    spread({ by: "name", dir: "y", spacing: 10 })
  )
  .mark(
    rect({ w: 12 })
      .anchor({ name: "in", at: "left" }, inChart)
      .anchor({ name: "out", at: "right" }, outChart)
  );
```

The real pictures are drawn with `alignment: "middle"` for the same reason.

Today a `rect` with no `h` fills the room its parent gives it (right picture). The picture on the left is drawn today with `enclose` around the two anchor charts:

```js
chart(nodes) // { name, depth }
  .flow(
    spread({ by: "depth", dir: "x", spacing: 100 }),
    spread({ by: "name", dir: "y", spacing: 10 })
  )
  .mark(
    layer([
      spread({ dir: "x", spacing: 12, alignment: "middle" }, [
        ends(ins),
        ends(outs),
      ]).name("sides"),
    ]).relate(({ sides }) => [enclose({ padding: 0, fill: gray }, [sides])])
  );
```

Each node comes out as tall as its longer side, which is d3-sankey's rule. If #1292 decides that a mark with no size takes the size of what hangs off it, the proposed line draws the left picture.

### 4. School days: the nodes are drawn from the link rows

Picture: `img/r3-school-days.png`. Real.

```js
const day = rect({ w: "count", h: 6 })
  .anchor(
    { name: "down", at: "bottom", alignment: "middle" },
    chart()
      .flow(stack({ by: "emotion", dir: "x" }))
      .mark(anchor({ size: "count" }))
  )
  .name("bars");
const emotion = rect({ w: "count", h: 6 })
  .anchor(
    { name: "up", at: "top", alignment: "middle" },
    chart()
      .flow(stack({ by: "day", dir: "x" }))
      .mark(anchor({ size: "count" }))
  )
  .name("bars");

layer([
  spread({ dir: "y", spacing: 140 }, [
    chart(feelings) // { id, day, emotion, count }
      .flow(spread({ by: "day", dir: "x", spacing: 16 }))
      .mark(day),
    chart(feelings)
      .flow(spread({ by: "emotion", dir: "x", spacing: 16 }))
      .mark(emotion),
  ]),
  chart(selectAll("bars"))
    .flow(anchors(), group({ by: "id" }))
    .mark(ribbon({ dir: "y", fill: "emotion", opacity: 0.6 })),
]);
```

Each bar is a group of link rows, so its anchors need no `join`. The anchors run along x here, and `anchor({ size })` is the same call as in the sankey. The connector starts from the bars by name, because there are two charts and no single tier before it.

### 5. Named ports

Pictures: `img/r3-ports.png` (real, rough) and `img/r2-ports.png` (emulated, with labels).

```js
// boxes: { id, col }   inPorts, outPorts: { id, port, key }   edges: { from, to } hold port keys such as "mix.a"
const ports = (table) =>
  chart() // this box's row
    .flow(
      join(table, { on: "id" }),
      spread({ by: "port", dir: "y", spacing: 0 })
    )
    .mark(layer([anchor({ size: fr(1) }), circle({ r: 3 })]));

chart(boxes)
  .flow(
    spread({ by: "col", dir: "x", spacing: 130 }),
    spread({ by: "id", dir: "y", spacing: 40 })
  )
  .mark(
    rect({ w: 100, h: 90 })
      .anchor({ name: "in", at: "left" }, ports(inPorts))
      .anchor({ name: "out", at: "right" }, ports(outPorts))
  )
  .layer(
    chart(edges)
      .flow(
        resolve(["from"], { from: anchors("out"), key: "key" }),
        resolve(["to"], { from: anchors("in"), key: "key" })
      )
      .mark(line({ from: "from", to: "to", curve: Curve.bezier() }))
  );
```

The node declares its ports, so a port with no edge still exists (`scale.k`, `sum.out`), and two edges to one port meet at one point (`sum.b`). The edges reach the ports with the existing `resolve`, over `anchors("out")` and `anchors("in")` of the boxes from the tier before. Each port takes an equal share of the box's height and the line ends at the middle of its share. Today this runs as the hand-written spread, with `blank` and `selectAll`. The real picture has no labels, and its nested charts needed `chart({ axes: false })` to keep axis titles from pushing the ports off the box.

### 6. Chord

Pictures: `img/r2-chord-inset.png` and `img/r2-chord-grow.png` (emulated). `img/r3-chord-fails.png` (real).

```js
const chordPair = (d) => [d.from, d.to].sort().join("-");

chart(cells, { coord: Coord.clock() }) // { from, to, value, lead }, lead = the larger end of the pair
  .flow(spread({ by: "from", dir: "theta", spacing: 0.04 }))
  .mark(
    rect({ w: "value", h: 16, fill: "from" }).anchor(
      { name: "ends", at: "bottom" },
      chart()
        .flow(stack({ by: "to", dir: "theta" }))
        .mark(anchor({ size: "value" }))
    )
  )
  .layer(
    chart()
      .flow(anchors(), group({ by: chordPair }))
      .mark(ribbon({ inset: 2, fill: "lead", opacity: 0.67 }))
  );
```

`at: "bottom"` is the inner edge of the arc.

This is the one example that does not run today. The arcs and their stacks of ends build. The ribbons do not cross the circle: they follow the ring along theta, inside the coord layer or outside it (real picture). A ribbon between marks under a coord, drawn in the space of the page, is the missing piece. It is the same piece the 2026-12-09 rule for lines under a coord needs (#605).

The gap between neighboring ends is still an open choice, shown in the two emulated pictures: `inset` on the ribbon (paint only, d3's rule) or a `spread` with spacing (the group's arc grows).

## What is new, and what is a fix to a general rule

New in this proposal:

- `anchor({ size })`, a mark.
- `.anchor({ name, at, alignment? }, chart)`, a modifier on any mark, defined as the `spread` in rule 3: one spread per anchor, so each anchor's `alignment` is its own.
- `anchors(name?)`, a step in a flow (and a source for `resolve`) from marks to their anchors. It is the plural of the path `ref(node).out`.
- `join(table, { on: { left: "right" } })`, a key with a different name on each side.
- `ribbon({ inset })` in the connector form, if the chord uses it.

General rules the experiments ran into. None is about anchors, and each has a small failing spec in the story files:

| What happens today                                                                                                                                                                  | Where it shows                                        |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| A `stack` in a slot of a `spread` gets its own scale when the spread runs along the stack's axis. A `rect` in the same slot does not. `alignment: "middle"` on the glyph avoids it. | `img/r3-energy-start.png` against `img/r3-energy.png` |
| `alignment: "start"` and `"end"` do not move a stack.                                                                                                                               | example 2                                             |
| A `rect` with no height fills its room and ignores its siblings (#1292).                                                                                                            | `img/r3-node-no-height.png`                           |
| A name used by `selectAll` in a `.layer(...)` tier is looked up in the whole enclosing layer, so two charts in one layer see each other's marks.                                    | two sankeys in one layer                              |
| A nested chart draws its axis titles inside the glyph unless the chart itself says `axes: false`.                                                                                   | ports                                                 |
| A stack counts up and a spread along y counts down, so an order column has to be sorted `desc`.                                                                                     | example 1, today's code                               |
| A `createMark` body does not get the rows of its group, so a nested `chart()` inside it has no rows.                                                                                | reaching anchors by `ref` paths                       |
| A ribbon between marks under a coord follows the coord.                                                                                                                             | chord                                                 |

The order of the ends is a column the stack sorts by (`sourceOrder`, `targetOrder`). d3-sankey sorts by where the far node is. The helpers in the sankey node layout proposal compute a node's order from the links and are the place for that column.

## Not redone in this round

FrankenSankey, the sankey tree and the Beatles diagram were drawn in October by emulation and have not been redrawn this way. Their pictures and specs are in git at `ef2d6353a`.

## Record of choices made in this round

- Anchors hang off the mark they belong to, with `.anchor({ name, at }, chart)`. The inside is an ordinary chart; `slots` is dropped.
- The word is `anchor`, not `blank`.
- The modifier is defined as a `spread` of the mark and its anchor charts, so slack and node size are not decided here.
- Anchors are reached through their mark with `anchors()`. `selectAll([a, b])` is dropped.
