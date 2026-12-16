# Stacked ribbons and anchors

An anchor is a hidden mark that connectors attach to. A mark's anchors hang off it: `mark.anchors({ in: ..., out: ... })` gives each set of anchors a name, a flow over the mark's own rows, and an edge.
Almost all of this runs on main today. The pictures below marked "real" are drawn by today's library, with `blank` standing in for `anchor`.
The proposal adds three things: `.anchors({ ... })` on a mark, `flow(...).anchor({ at, size })` to write one set, and `anchors()`, a step in a flow from marks to their anchors.

Status: proposal, not implemented. The anchor syntax was decided 2026-12-16; how connectors reach anchors, and the chord, are open. Issue #47 (stacked and divided ribbons: sankey, chord, parallel sets). Earlier rounds are in git: October at `6a74f52c6`, the `.anchor({ name, at, slots })` round at `ef2d6353a`, the round with anchors as charts inside the node's mark at `f725da3a5`, the five spellings at `32210738e`.

## The proposal

1. **An anchor is a hidden mark.** It draws nothing. A ribbon, line or arrow can end on it. Its `size` is its length along the direction of the operator that lays it out, on the same scale as its neighbors. With no size it is a point.
2. **A mark's anchors hang off it.** `.anchors({ ... })` takes an object whose keys are the anchor names. Each value is a flow over the mark's own rows that ends in `.anchor({ at, size })`. `join` brings in other rows, `stack` or `spread` lays them out. `at` names the edge: `"x-start"`, `"x-end"`, `"y-start"`, `"y-end"`. Start, center and end are the words for places on a box, and y counts up, so `"y-start"` is the bottom. Under a coord the same words name the coord's axes.
3. **The form means a `spread`.** An anchor at `"x-end"` is `spread({ dir: "x", spacing: 0 }, [mark, chart().flow(...).mark(anchor({ size }))])`, and `"x-start"` puts the chart first. The y edges work the same way along y. Each anchor wraps the result of the one before. `alignment` in the sink is that spread's `alignment`. That runs on main today. Where the slack goes and how tall the node is are whatever that spread already does.
4. **Anchors belong to their mark.** Nothing outside sees `in` or `out` except through a node. In a flow, `anchors()` goes from each mark to all of its anchors and `anchors("out")` to one set. As the source of a `resolve`, `anchors("out")` reads the same marks the tier was given. One node's anchors are the path `ref(node).out`, the same paths Bluefish-style diagrams use.
5. **A ribbon's width at each end is the size of its anchor.** The ribbon has no size option.

## Short for

The form is short for code that can be written out today, apart from the word `anchor`.

Written:

```js
rect({ w: 12, h: "value" }).anchors({
  in: flow(
    join(links, { on: { name: "target" } }),
    stack({ by: "id", dir: "y" })
  ).anchor({ at: "x-start", size: "value" }),
  out: flow(
    join(links, { on: { name: "source" } }),
    stack({ by: "id", dir: "y" })
  ).anchor({ at: "x-end", size: "value" }),
});
```

Means:

```js
spread({ dir: "x", spacing: 0 }, [
  chart()
    .flow(
      join(links, { on: { name: "target" } }),
      stack({ by: "id", dir: "y" })
    )
    .mark(anchor({ size: "value" })),
  rect({ w: 12, h: "value" }),
  chart()
    .flow(
      join(links, { on: { name: "source" } }),
      stack({ by: "id", dir: "y" })
    )
    .mark(anchor({ size: "value" })),
]);
```

`flow(a, b)` is `chart().flow(a, b)`, and could be used anywhere a nested `chart()` is used today.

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
    rect({ w: 12, h: "value" }).anchors({
      in: flow(
        join(links, { on: { name: "target" } }),
        stack({ by: field("id").sort("sourceOrder", "desc"), dir: "y" })
      ).anchor({ at: "x-start", size: "value" }),
      out: flow(
        join(links, { on: { name: "source" } }),
        stack({ by: field("id").sort("targetOrder", "desc"), dir: "y" })
      ).anchor({ at: "x-end", size: "value" }),
    })
  )
  .layer(
    chart() // no data: the nodes from the tier before
      .flow(anchors(), group({ by: "id" }))
      .mark(ribbon({ fill: "source", opacity: 0.45 }))
  );
```

The real picture is drawn with `alignment: "middle"` on the node, because today the default alignment gives each column its own scale (see the table below). With that fixed, this code draws it with any slack at the top of the node.

Today (runs on main, story `RealToday2.stories.tsx` on branch `stacked-ribbons-real-today`). The anchors are written out by hand as their `spread`.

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
| a `spread` glyph of `[ends(ins), rect, ends(outs)]` written by hand | `rect(...).anchors({ in, out })`          | The anchors hang off the mark they belong to, and `at` says which edge.                                                                        |
| `blank({ w: 0, h: "value" })`                                       | `.anchor({ at, size })`, the sink         | A word for what it is. `size` follows the operator's direction, so moving the anchors to the top of a node does not mean swapping `h` for `w`. |
| `chart(selectAll("end"))`, a name looked up in the whole layer      | `.layer(chart().flow(anchors(), ...))`    | Namespacing. Anchors are seen only through their node. Today two sankeys in one layer connect to each other's ends (tested).                   |
| Two copies of the links with a renamed key                          | `join(links, { on: { name: "source" } })` | `join` takes one shared key name today.                                                                                                        |

### 2. Where the slack goes

D takes in 7 and sends out 5, so its out side has slack. Nothing is proposed here. These are what the node's `spread` does today.

Pictures: `img/r3-slack-start.png` (default alignment) and `img/r3-slack-middle.png` (`alignment: "middle"`). Both real.

`inFlow` and `outFlow` are the two flows from example 1.

```js
rect({ w: 12, h: "value" }).anchors({
  in: inFlow.anchor({ at: "x-start", size: "value" }),
  out: outFlow.anchor({ at: "x-end", size: "value" }),
});
```

```js
rect({ w: 12, h: "value" }).anchors({
  in: inFlow.anchor({ at: "x-start", size: "value", alignment: "middle" }),
  out: outFlow.anchor({ at: "x-end", size: "value", alignment: "middle" }),
});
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
    rect({ w: 12 }).anchors({
      in: inFlow.anchor({ at: "x-start", size: "value" }),
      out: outFlow.anchor({ at: "x-end", size: "value" }),
    })
  );
```

The real pictures are drawn with `alignment: "middle"` for the same reason as in example 1.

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
  .anchors({
    down: flow(stack({ by: "emotion", dir: "x" })).anchor({
      at: "y-start",
      size: "count",
      alignment: "middle",
    }),
  })
  .name("bars");
const emotion = rect({ w: "count", h: 6 })
  .anchors({
    up: flow(stack({ by: "day", dir: "x" })).anchor({
      at: "y-end",
      size: "count",
      alignment: "middle",
    }),
  })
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

Each bar is a group of link rows, so its anchors need no `join`. The anchors run along x here, and the sink is the same `.anchor({ at, size })` as in the sankey. The connector starts from the bars by name, because there are two charts and no single tier before it.

### 5. Named ports

Pictures: `img/r3-ports.png` (real, rough) and `img/r2-ports.png` (emulated, with labels).

```js
// boxes: { id, col }   inPorts, outPorts: { id, port, key }   edges: { from, to } hold port keys such as "mix.a"
chart(boxes)
  .flow(
    spread({ by: "col", dir: "x", spacing: 130 }),
    spread({ by: "id", dir: "y", spacing: 40 })
  )
  .mark(
    rect({ w: 100, h: 90 }).anchors({
      in: flow(
        join(inPorts, { on: "id" }),
        spread({ by: "port", dir: "y", spacing: 0 })
      ).anchor({ at: "x-start", size: fr(1) }),
      out: flow(
        join(outPorts, { on: "id" }),
        spread({ by: "port", dir: "y", spacing: 0 })
      ).anchor({ at: "x-end", size: fr(1) }),
    })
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

The dots are one more `.layer(...)` on the boxes, over the same anchors: `chart().flow(anchors()).mark(circle({ r: 3 }))`.

The node declares its ports, so a port with no edge still exists (`scale.k`, `sum.out`), and two edges to one port meet at one point (`sum.b`). The edges reach the ports with the existing `resolve`, over `anchors("out")` and `anchors("in")` of the boxes from the tier before. Each port takes an equal share of the box's height and the line ends at the middle of its share. Today this runs as the hand-written spread, with `blank` and `selectAll`. The real picture has no labels, and its nested charts needed `chart({ axes: false })` to keep axis titles from pushing the ports off the box.

### 6. Chord

Pictures: `img/r2-chord-inset.png` and `img/r2-chord-grow.png` (emulated). `img/r3-chord-fails.png` (real).

```js
const chordPair = (d) => [d.from, d.to].sort().join("-");

chart(cells, { coord: Coord.clock() }) // { from, to, value, lead }, lead = the larger end of the pair
  .flow(spread({ by: "from", dir: "theta", spacing: 0.04 }))
  .mark(
    rect({ w: "value", h: 16, fill: "from" }).anchors({
      ends: flow(stack({ by: "to", dir: "theta" })).anchor({
        at: "y-start",
        size: "value",
      }),
    })
  )
  .layer(
    chart()
      .flow(anchors(), group({ by: chordPair }))
      .mark(ribbon({ inset: 2, fill: "lead", opacity: 0.67 }))
  );
```

`"y-start"` is the inner edge of the arc.

This is the one example that does not run today. The arcs and their stacks of ends build. The ribbons do not cross the circle: they follow the ring along theta, inside the coord layer or outside it (real picture). A ribbon between marks under a coord, drawn in the space of the page, is the missing piece. It is the same piece the 2026-12-09 rule for lines under a coord needs (#605).

The gap between neighboring ends is still an open choice, shown in the two emulated pictures: `inset` on the ribbon (paint only, d3's rule) or a `spread` with spacing (the group's arc grows).

## What is new, and what is a fix to a general rule

New in this proposal:

- `.anchors({ name: flow(...).anchor({ at, size, alignment? }) })` on any mark, defined as the `spread` in rule 3: one spread per anchor, so each anchor's `alignment` is its own.
- `flow(...)`, short for `chart().flow(...)`.
- `anchor({ size })`, the hidden mark the sink is short for.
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

- Anchors hang off the mark with `.anchors({ ... })`, and the names are the object's keys. Decided 2026-12-16.
- Each set is `flow(...).anchor({ at, size })`, and the edge goes in the sink. Decided 2026-12-16.
- The chain starts with a bare `flow(...)`. Decided 2026-12-16.
- The word is `anchor`, not `blank`.
- The form is short for a `spread` of the mark and its anchor charts, so slack and node size are not decided here.
- Anchors are reached through their mark with `anchors()`. Not yet decided.
