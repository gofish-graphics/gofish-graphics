# Stacked ribbons and anchors

An anchor is a hidden mark that connectors attach to. The anchors of a node are an ordinary chart inside the node's mark, written like any other chart.
Almost all of this runs on main today. The pictures below marked "real" are drawn by today's library, with `blank` standing in for `anchor`.
The proposal adds two things: the `anchor` mark, and a step in a flow that goes from a mark to the named marks inside it.

Status: proposal, not implemented and not signed off. Issue #47 (stacked and divided ribbons: sankey, chord, parallel sets). Earlier rounds are in git: October at `6a74f52c6`, the `.anchor({ name, at, slots })` round at `ef2d6353a`.

## The proposal

1. **An anchor is a mark.** `anchor({ size })` draws nothing. A ribbon, line or arrow can end on it. Its `size` is its length along the direction of the operator that lays it out, on the same scale as its neighbors. With no size it is a point.
2. **A node's anchors are a chart in the node's mark.** The chart has no data, so it takes the node's own rows, as a nested `chart()` does today. `join` brings in the links. `stack` or `spread` lays the anchors out. Nothing here is new.
3. **The node's mark is an ordinary composition.** The anchors sit beside the node's rect in a `spread`. Where the slack goes and how tall the node is are whatever that composition already does.
4. **Anchors are reached through their node.** A connector tier takes the nodes from the tier before it, as `.layer(...)` already passes them, and `selectAll("ends")` in its flow steps from each node to the anchors named `ends` inside it.
5. **A ribbon's width at each end is the size of its anchor.** The ribbon has no size option.

## Examples

### 1. Energy sankey

Picture: `img/r3-energy.png`. Real: rendered on main today.

Proposed:

```js
const ends = (side, far) =>
  chart() // no data: this node's row
    .flow(
      join(links, { on: { name: side } }),
      stack({ by: field("id").sort(far, "desc"), dir: "y" })
    )
    .mark(anchor({ size: "value" }).name("ends"));

chart(nodes) // { name, depth, value }
  .flow(
    spread({ by: "depth", dir: "x", spacing: 150 }),
    spread({ by: "name", dir: "y", spacing: 10 })
  )
  .mark(
    spread({ dir: "x", spacing: 0, alignment: "middle" }, [
      ends("target", "sourceOrder"),
      rect({ w: 12, h: "value" }),
      ends("source", "targetOrder"),
    ])
  )
  .layer(
    chart() // no data: the nodes from the tier before
      .flow(selectAll("ends"), group({ by: "id" }))
      .mark(ribbon({ fill: "source", opacity: 0.45 }))
  );
```

Today (runs on main, story `RealToday2.stories.tsx` on branch `stacked-ribbons-real-today`):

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

| Today                                                          | Proposed                                                                      | Why                                                                                                                                            |
| -------------------------------------------------------------- | ----------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `blank({ w: 0, h: "value" })`                                  | `anchor({ size: "value" })`                                                   | A word for what it is. `size` follows the operator's direction, so moving the anchors to the top of a node does not mean swapping `h` for `w`. |
| `chart(selectAll("end"))`, a name looked up in the whole layer | `.layer(chart().flow(selectAll("ends"), ...))`, a step from each node into it | Namespacing. Today two sankeys in one layer connect to each other's ends (tested).                                                             |
| Two copies of the links with a renamed key                     | `join(links, { on: { name: "source" } })`                                     | `join` takes one shared key name today.                                                                                                        |

Two spellings for the anchor were asked for. Both would draw this picture.

```js
// anchor as a mark (recommended)
chart()
  .flow(join(links, { on: { name: "source" } }), stack({ by: "id", dir: "y" }))
  .mark(anchor({ size: "value" }).name("ends"));
```

```js
// anchor as the sink, in place of mark
chart()
  .flow(join(links, { on: { name: "source" } }), stack({ by: "id", dir: "y" }))
  .anchor({ name: "ends", size: "value" });
```

The mark form is recommended. It adds no second sink, it takes `.name()` like every mark, and it can sit in a `layer` with something visible, which the ports example uses to draw a dot on each port.

### 2. Where the slack goes

D takes in 7 and sends out 5, so its out side has slack. Nothing is proposed here. These are what the node's `spread` does today.

Pictures: `img/r3-slack-start.png` (default alignment) and `img/r3-slack-middle.png` (`alignment: "middle"`). Both real.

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
- `alignment: "middle"` centers the ends on the node.
- `alignment: "start"` and `"end"` draw the same picture as the default. A stack keeps its zero on the shared baseline whatever the alignment says (`alignment.ts`: "a pinned child sits at its own data position either way"). So there is no way today to put the ends at the top of the node. That is a property of stacks and alignment in general, not of anchors.

### 3. A node sized by its ends

Nothing is proposed here either. A node with no value of its own is the box around its ends, and `enclose` already draws that.

Picture: `img/r3-node-enclose.png`. Real. The nodes table has no `value` column.

```js
chart(nodes) // { name, depth }
  .flow(
    spread({ by: "depth", dir: "x", spacing: 100 }),
    spread({ by: "name", dir: "y", spacing: 10 })
  )
  .mark(
    layer([
      spread({ dir: "x", spacing: 12, alignment: "middle" }, [
        ends("target", "sourceOrder"),
        ends("source", "targetOrder"),
      ]).name("sides"),
    ]).relate(({ sides }) => [enclose({ padding: 0, fill: gray }, [sides])])
  );
```

Each node comes out as tall as its longer side, which is d3-sankey's rule. A `rect` with no `h` does not do this: it fills the room its parent gives it (picture `img/r3-node-no-height.png`, real). That is the open rule in #1292.

### 4. School days: the nodes are drawn from the link rows

Picture: `img/r3-school-days.png`. Real.

```js
const ends = (by) =>
  chart() // this bar's rows
    .flow(stack({ by, dir: "x" }))
    .mark(anchor({ size: "count" }).name("ends"));
const bar = rect({ w: "count", h: 6 });

layer([
  spread({ dir: "y", spacing: 140 }, [
    chart(feelings) // { id, day, emotion, count }
      .flow(spread({ by: "day", dir: "x", spacing: 16 }))
      .mark(
        spread({ dir: "y", spacing: 0, alignment: "middle" }, [
          bar,
          ends("emotion"),
        ])
      ),
    chart(feelings)
      .flow(spread({ by: "emotion", dir: "x", spacing: 16 }))
      .mark(
        spread({ dir: "y", spacing: 0, alignment: "middle" }, [
          ends("day"),
          bar,
        ])
      ),
  ]).name("rows"),
  chart(selectAll("rows")) // the two rows of bars, then into them
    .flow(selectAll("ends"), group({ by: "id" }))
    .mark(ribbon({ dir: "y", fill: "emotion", opacity: 0.6 })),
]);
```

Each bar is a group of link rows, so its anchors need no `join`. The two charts have no tier before them to pass on, so the connector starts from a named selection and steps into it. The anchors run along x here, and `anchor({ size })` is the same call as in the sankey.

### 5. Named ports

Pictures: `img/r3-ports.png` (real, rough) and `img/r2-ports.png` (emulated, with labels).

```js
// boxes: { id, col }   inPorts, outPorts: { id, port, key }   edges: { from, to } hold port keys such as "mix.a"
const ports = (table, name) =>
  chart() // this box's row
    .flow(
      join(table, { on: "id" }),
      spread({ by: "port", dir: "y", h: 90, spacing: 0 })
    )
    .mark(layer([anchor({ size: fr(1) }).name(name), circle({ r: 3 })]));

chart(boxes)
  .flow(
    spread({ by: "col", dir: "x", spacing: 130 }),
    spread({ by: "id", dir: "y", spacing: 40 })
  )
  .mark(
    spread({ dir: "x", spacing: 0, alignment: "middle" }, [
      ports(inPorts, "in"),
      rect({ w: 100, h: 90 }),
      ports(outPorts, "out"),
    ])
  )
  .layer(
    chart(edges)
      .flow(
        resolve(["from"], { from: selectAll("out"), key: "key" }),
        resolve(["to"], { from: selectAll("in"), key: "key" })
      )
      .mark(line({ from: "from", to: "to", curve: Curve.bezier() }))
  );
```

The node declares its ports, so a port with no edge still exists (`scale.k`, `sum.out`), and two edges to one port meet at one point (`sum.b`). The edges reach the ports with the existing `resolve`, because an anchor is a named mark. Each port takes an equal share of the box's height and the line ends at the middle of its share. Today this runs with `blank` in place of `anchor`. The real picture has no labels, and its nested charts needed `chart({ axes: false })` to keep axis titles from pushing the ports off the box.

### 6. Chord

Pictures: `img/r2-chord-inset.png` and `img/r2-chord-grow.png` (emulated). `img/r3-chord-fails.png` (real).

```js
const chordPair = (d) => [d.from, d.to].sort().join("-");

chart(cells, { coord: Coord.clock() }) // { from, to, value, lead }, lead = the larger end of the pair
  .flow(spread({ by: "from", dir: "theta", spacing: 0.04 }))
  .mark(
    spread({ dir: "r", spacing: 0 }, [
      chart()
        .flow(stack({ by: "to", dir: "theta" }))
        .mark(anchor({ size: "value" }).name("ends")),
      rect({ w: "value", h: 16, fill: "from" }),
    ])
  )
  .layer(
    chart()
      .flow(selectAll("ends"), group({ by: chordPair }))
      .mark(ribbon({ inset: 2, fill: "lead", opacity: 0.67 }))
  );
```

This is the one example that does not run today. The arcs and their stacks of ends build. The ribbons do not cross the circle: they follow the ring along theta, inside the coord layer or outside it (real picture). A ribbon between marks under a coord, drawn in the space of the page, is the missing piece. It is the same piece the 2026-12-09 rule for lines under a coord needs (#605).

The gap between neighboring ends is still an open choice, shown in the two emulated pictures: `inset` on the ribbon (paint only, d3's rule) or a `spread` with spacing (the group's arc grows).

## What is new, and what is a fix to a general rule

New in this proposal:

- `anchor({ size })`, a mark.
- `selectAll(name)` as a step in a flow: from each incoming mark, the marks named `name` inside it. `selectAll(name)` as chart data stays as it is. The pair is `document.querySelectorAll` and `element.querySelectorAll`, and it is the plural of the path `ref(token).tag` that Bluefish-style diagrams already use.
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

- Anchors are written as ordinary charts in the node's mark. The `.anchor({ name, at, slots })` modifier is dropped.
- The word is `anchor`, not `blank`.
- The anchor is a mark, with the sink form shown as the alternative.
- Which side of the node an anchor chart is on is its place in the node's `spread`. There is no `at`.
- Slack and node size are not decided here. They are what `spread`, `alignment` and `enclose` do.
- Anchors are reached through their node with `selectAll(name)` in a flow. `selectAll([a, b])` is dropped.
